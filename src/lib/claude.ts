import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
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

export const MODEL = "claude-opus-5-5";

export class MissingKeyError extends Error {
  constructor() {
    super("No Anthropic API key. Add yours on the Profile page, or set ANTHROPIC_API_KEY on the server.");
  }
}

/** Visitor's own key (from the x-anthropic-key header) wins; otherwise the server's key. */
export function clientFor(req: Request): Anthropic {
  const userKey = req.headers.get("x-anthropic-key")?.trim();
  const apiKey = userKey || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new MissingKeyError();
  return new Anthropic({ apiKey, maxRetries: 2, timeout: 5 * 60_000 });
}

type Effort = "low" | "medium" | "high";
type UserContent = Anthropic.Beta.BetaContentBlockParam[];

async function structured<S extends z.ZodType>(
  client: Anthropic,
  schema: S,
  opts: { system: string; content: UserContent; effort: Effort; maxTokens?: number },
): Promise<z.infer<S>> {
  const res = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16_000,
    // If the model declines a request for policy reasons, the API retries it on its default fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: opts.effort, format: betaZodOutputFormat(schema) },
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
  });

  if (res.stop_reason === "refusal") {
    throw new Error("Claude declined this request. Try editing the job text or resume and run it again.");
  }
  if (res.stop_reason === "max_tokens") {
    throw new Error("The response was cut off because it was too long. Try a shorter resume or job description.");
  }
  if (!res.parsed_output) throw new Error("Claude returned an unexpected format. Please try again.");
  return res.parsed_output as z.infer<S>;
}

const text = (t: string): Anthropic.Beta.BetaTextBlockParam => ({ type: "text", text: t });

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
Put every distinct skill, tool, language and framework in "skills" as short items (e.g. "Flutter", "Dart", "CI/CD").`;

export async function parseResume(
  client: Anthropic,
  input: { text?: string; pdfBase64?: string },
): Promise<Resume> {
  const content: UserContent = [];
  if (input.pdfBase64) {
    content.push({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: input.pdfBase64 },
    });
    content.push(text("Convert this resume to the JSON schema."));
  } else {
    content.push(text(`Convert this resume to the JSON schema.\n\n<resume_text>\n${truncate(input.text ?? "", 60_000)}\n</resume_text>`));
  }
  return structured(client, ResumeSchema, { system: PARSE_SYSTEM, content, effort: "low" });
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

export async function extractJobFromPage(
  client: Anthropic,
  page: { url: string; title: string; text: string },
): Promise<Job> {
  const out = await structured(client, ExtractedSchema, {
    system: EXTRACT_SYSTEM,
    effort: "low",
    content: [
      text(`URL: ${page.url}\nPage title: ${page.title}\n\n<page_text>\n${truncate(page.text, 60_000)}\n</page_text>`),
    ],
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

export async function analyzeFit(client: Anthropic, resume: Resume, job: Job): Promise<Analysis> {
  return structured(client, AnalysisSchema, {
    system: ANALYZE_SYSTEM,
    effort: "medium",
    content: [text(`${resumeBlock(resume)}\n\n${jobBlock(job)}\n\nAnalyze the candidate's fit for this job.`)],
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

export async function generateApplication(
  client: Anthropic,
  resume: Resume,
  job: Job,
  extraInstructions?: string,
): Promise<Generated> {
  const extra = extraInstructions?.trim()
    ? `\n\nAdditional instructions from the candidate (follow them unless they conflict with the hard rules):\n<instructions>\n${truncate(extraInstructions, 2_000)}\n</instructions>`
    : "";
  return structured(client, GeneratedSchema, {
    system: GENERATE_SYSTEM,
    effort: "high",
    maxTokens: 32_000,
    content: [text(`${resumeBlock(resume)}\n\n${jobBlock(job)}${extra}\n\nTailor the resume and write the cover letter for this job.`)],
  });
}
