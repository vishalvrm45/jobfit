import "server-only";
/**
 * All AI work runs through the locally installed Claude Code CLI (`claude -p`),
 * using the signed-in user's Claude subscription. No API key is needed.
 *
 * Each call runs headless with no tools, no MCP servers, no user/project settings
 * and no saved session, and asks for structured output matching a JSON schema.
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { truncate } from "./text";
import {
  AnalysisSchema,
  GeneratedSchema,
  ResumeSchema,
  type Analysis,
  type Generated,
  type Job,
  type Resume,
} from "./types";

/** Model alias passed to `claude --model`. "opus" = latest Opus. Override with CLAUDE_MODEL. */
export const MODEL = process.env.CLAUDE_MODEL || "opus";
const CLAUDE_BIN = process.env.CLAUDE_BIN || "claude";
const TIMEOUT_MS = 10 * 60_000;

export class ClaudeError extends Error {
  constructor(
    message: string,
    public code: "not_installed" | "not_logged_in" | "limit" | "failed" | "timeout",
  ) {
    super(message);
  }
}

type Effort = "low" | "medium" | "high";

interface CliResult {
  is_error?: boolean;
  subtype?: string;
  result?: string;
  structured_output?: unknown;
  api_error_status?: number | null;
}

function classify(text: string): ClaudeError {
  const t = text.toLowerCase();
  if (/not logged in|please run \/login|invalid api key|authentication|oauth token has expired|401/.test(t)) {
    return new ClaudeError(
      "Claude Code isn't signed in. Run `claude` in a terminal and sign in with your Claude account, then try again.",
      "not_logged_in",
    );
  }
  if (/usage limit|rate limit|limit reached|429|overloaded/.test(t)) {
    return new ClaudeError(
      `Your Claude plan's usage limit was reached. Wait for it to reset and try again. (${text.trim().slice(0, 200)})`,
      "limit",
    );
  }
  return new ClaudeError(`Claude Code failed: ${text.trim().slice(0, 400) || "no output"}`, "failed");
}

/** zod's JSON Schema without the `$schema` header, which the CLI's validator can't resolve. */
function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

async function structured<S extends z.ZodType>(
  schema: S,
  opts: { system: string; prompt: string; effort: Effort },
): Promise<z.infer<S>> {
  // Run in an empty temp dir so no project CLAUDE.md or files are picked up.
  const cwd = await mkdtemp(path.join(os.tmpdir(), "jobfit-"));
  const args = [
    "-p",
    "--output-format", "json",
    "--json-schema", JSON.stringify(jsonSchema(schema)),
    "--model", MODEL,
    "--effort", opts.effort,
    "--system-prompt", opts.system,
    "--tools", "",
    "--setting-sources", "",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--no-session-persistence",
  ];

  // Drop API credentials from the environment so the CLI uses the subscription login.
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;

  try {
    const { stdout, stderr, code } = await new Promise<{ stdout: string; stderr: string; code: number | null }>(
      (resolve, reject) => {
        const child = spawn(CLAUDE_BIN, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        const timer = setTimeout(() => {
          child.kill("SIGTERM");
          reject(new ClaudeError("Claude took too long to respond (10 min). Try again.", "timeout"));
        }, TIMEOUT_MS);
        child.stdout.on("data", (d) => (stdout += d));
        child.stderr.on("data", (d) => (stderr += d));
        child.on("error", (err: NodeJS.ErrnoException) => {
          clearTimeout(timer);
          reject(
            err.code === "ENOENT"
              ? new ClaudeError(
                  "Claude Code isn't installed (the `claude` command wasn't found). Install it from https://claude.com/claude-code and sign in, or set CLAUDE_BIN to its path.",
                  "not_installed",
                )
              : err,
          );
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          resolve({ stdout, stderr, code });
        });
        child.stdin.end(opts.prompt);
      },
    );

    let out: CliResult;
    try {
      out = JSON.parse(stdout) as CliResult;
    } catch {
      throw classify(stderr || stdout || `exit code ${code}`);
    }
    if (out.is_error || out.subtype !== "success") throw classify(out.result ?? stderr ?? "");

    const parsed = schema.safeParse(out.structured_output);
    if (!parsed.success) throw new ClaudeError("Claude returned an unexpected format. Please try again.", "failed");
    return parsed.data;
  } finally {
    rm(cwd, { recursive: true, force: true }).catch(() => {});
  }
}

function jobBlock(job: Job): string {
  return [
    `<job>`,
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    `Location: ${job.location}${job.remote ? " (remote)" : ""}`,
    job.salary ? `Salary: ${job.salary}` : "",
    ``,
    truncate(job.description, 40_000),
    `</job>`,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

const resumeBlock = (r: Resume) => `<resume>\n${JSON.stringify(r, null, 2)}\n</resume>`;

// ---------------------------------------------------------------------------

const PARSE_SYSTEM = `You convert resumes into structured JSON.
Copy facts exactly as written: names, titles, companies, dates, numbers, and bullet text.
Do not add, infer, or embellish anything. Use an empty string or empty list when a field is not present.
Put every distinct skill, tool, language and framework in "skills" as short items (e.g. "Flutter", "Dart", "CI/CD").
The text may come from a PDF, so columns can be interleaved: reassemble each section sensibly.
PDF extraction can also garble ligatures and special characters (e.g. "Applica5on" for "Application", "Flu=er" for "Flutter", "eﬀort" for "effort"): repair these obvious artifacts, and nothing else.`;

export async function parseResume(resumeText: string): Promise<Resume> {
  return structured(ResumeSchema, {
    system: PARSE_SYSTEM,
    effort: "low",
    prompt: `Convert this resume to the JSON schema.\n\n<resume_text>\n${truncate(resumeText, 60_000)}\n</resume_text>`,
  });
}

// ---------------------------------------------------------------------------

const EXTRACT_SYSTEM = `You extract a single job posting from the visible text of a web page.
Return the posting's own title, company, location, and the full description (responsibilities, requirements, benefits) as plain text.
Leave out navigation, cookie notices, similar-job lists and other page chrome. Do not invent details.
If the page does not contain a job posting, set "found" to false.`;

const ExtractedSchema = z.object({
  found: z.boolean(),
  title: z.string(),
  company: z.string(),
  location: z.string(),
  remote: z.boolean(),
  salary: z.string().describe("Salary as written, or empty string"),
  description: z.string(),
});

export async function extractJobFromPage(page: { url: string; title: string; text: string }): Promise<Job> {
  const out = await structured(ExtractedSchema, {
    system: EXTRACT_SYSTEM,
    effort: "low",
    prompt: `URL: ${page.url}\nPage title: ${page.title}\n\n<page_text>\n${truncate(page.text, 60_000)}\n</page_text>`,
  });
  if (!out.found || !out.description.trim()) {
    throw new Error("Couldn't find a job posting on that page. Paste the description text instead.");
  }
  return {
    id: `link:${page.url}`,
    source: new URL(page.url).hostname.replace(/^www\./, ""),
    title: out.title,
    company: out.company,
    location: out.location,
    remote: out.remote,
    url: page.url,
    description: out.description,
    tags: [],
    salary: out.salary || undefined,
  };
}

// ---------------------------------------------------------------------------

const ANALYZE_SYSTEM = `You are an experienced technical recruiter screening a candidate for one job.
Judge fit honestly from the resume as written: don't credit skills the resume doesn't show, and don't penalize wording differences for the same skill (e.g. "Postgres" vs "PostgreSQL").
Score: 85-100 strong match on required skills and seniority; 65-84 good with minor gaps; 40-64 partial; below 40 weak.
For missingKeywords, list concrete skills, tools, certifications or domain terms from the job description that are absent from the resume, most important first. For each, say how to address it honestly: if related experience in the resume could be reworded to show it, say which; otherwise suggest what to learn.`;

export async function analyzeFit(resume: Resume, job: Job): Promise<Analysis> {
  return structured(AnalysisSchema, {
    system: ANALYZE_SYSTEM,
    effort: "medium",
    prompt: `${resumeBlock(resume)}\n\n${jobBlock(job)}\n\nAnalyze the candidate's fit for this job.`,
  });
}

// ---------------------------------------------------------------------------

const GENERATE_SYSTEM = `You tailor a candidate's resume and write a cover letter for one specific job.

Hard rules — the output is sent to real employers, so accuracy matters more than polish:
- Use only facts in the base resume. Never invent employers, titles, dates, degrees, certifications, metrics, tools, or responsibilities.
- You may reword, reorder, merge, shorten, or drop bullets and skills, and rewrite the summary and headline.
- Keep every employer, title and date range exactly as given. Keep contact details unchanged.
- If the job asks for something the candidate doesn't have, leave it out rather than implying it.

How to tailor:
- Mirror the job description's terminology where the candidate genuinely has the skill (ATS keyword matching).
- Order skills and bullets so the most relevant come first; lead bullets with impact and keep existing numbers.
- Aim for one page for under ~8 years of experience, two pages at most otherwise: trim old or irrelevant bullets.
- Summary: 2-3 sentences targeted at this role.

Cover letter: 3-4 short paragraphs, specific to the company and role, grounded in the candidate's real experience, confident and plain (no clichés like "I am writing to express my interest"). Do not include placeholders, a greeting line, or a sign-off; the app adds those.`;

export async function generateApplication(resume: Resume, job: Job, extraInstructions?: string): Promise<Generated> {
  const extra = extraInstructions?.trim()
    ? `\n\nAdditional instructions from the candidate (follow them unless they conflict with the hard rules):\n<instructions>\n${truncate(extraInstructions, 2_000)}\n</instructions>`
    : "";
  return structured(GeneratedSchema, {
    system: GENERATE_SYSTEM,
    effort: "high",
    prompt: `${resumeBlock(resume)}\n\n${jobBlock(job)}${extra}\n\nTailor the resume and write the cover letter for this job.`,
  });
}
