/**
 * Optional LinkedIn source, OFF by default.
 *
 * JobFit doesn't scrape LinkedIn itself. If you already have a LinkedIn job-search
 * CLI on your machine (for example the `linkedin-search` skill from the
 * ai-job-search framework), point LINKEDIN_CLI_DIR at it and JobFit will call it:
 *
 *   <bun> run src/cli.ts search -q <keywords> -l <location> [--remote remote] -n <limit> --format json
 *   <bun> run src/cli.ts detail <id> --format json
 *
 * Automated access is against LinkedIn's Terms of Service. Use it only for your own
 * job search, at low volume, at your own risk.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import type { Job } from "../types";
import type { BoardSource } from "./boards";

const DIR = process.env.LINKEDIN_CLI_DIR;
const BUN = process.env.BUN_BIN || "bun";
const DEFAULT_LOCATION = process.env.LINKEDIN_DEFAULT_LOCATION || "India";
/** Results per search. The CLI returns 10 per page, so 30 = up to 3 requests to LinkedIn. */
const LIMIT = Math.min(Number(process.env.LINKEDIN_LIMIT) || 30, 50);

interface CliListing {
  id: string;
  title: string;
  company: string;
  location: string;
  date: string | null;
  url: string;
}
interface CliDetail extends CliListing {
  description: string | null;
  seniority: string | null;
  employmentType: string | null;
  industries: string | null;
}

export const linkedinEnabled = () => Boolean(DIR);

function run<T>(args: string[], timeoutMs = 45_000): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!DIR) return reject(new Error("LinkedIn source is not configured (LINKEDIN_CLI_DIR)."));
    const child = spawn(BUN, ["run", path.join("src", "cli.ts"), ...args], { cwd: DIR });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(new Error(e.code === "ENOENT" ? `Couldn't run "${BUN}". Set BUN_BIN to the bun executable.` : e.message));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        let msg = err.trim() || `exit code ${code}`;
        try {
          msg = (JSON.parse(err) as { error?: string }).error ?? msg;
        } catch {
          /* not JSON */
        }
        return reject(new Error(`LinkedIn: ${msg.slice(0, 300)}`));
      }
      try {
        resolve(JSON.parse(out) as T);
      } catch {
        reject(new Error("LinkedIn: unexpected output from the CLI."));
      }
    });
  });
}

function toJob(l: CliListing, remote: boolean, d?: CliDetail): Job {
  return {
    id: `linkedin:${l.id}`,
    source: "LinkedIn",
    title: l.title,
    company: l.company,
    location: l.location,
    remote: remote || /remote/i.test(l.location),
    url: l.url,
    description: d?.description ?? "",
    tags: [d?.seniority, d?.employmentType].filter(Boolean) as string[],
    postedAt: l.date ?? undefined,
  };
}

export const linkedin: BoardSource = {
  id: "linkedin",
  name: "LinkedIn",
  homepage: "https://www.linkedin.com/jobs",
  enabled: linkedinEnabled,
  // LinkedIn already matched keywords and location, and listings have no description
  // until opened, so skip JobFit's own text filters.
  prefiltered: true,
  async search({ q, location, remoteOnly }) {
    const remote = Boolean(remoteOnly) || /^remote$/i.test(location ?? "");
    const loc = location && !/^remote$/i.test(location) ? location : remote ? "Remote" : DEFAULT_LOCATION;
    const results: CliListing[] = [];
    // One page (10 listings) at a time, in sequence, to keep request volume low.
    for (let page = 1; results.length < LIMIT; page++) {
      const args = ["search", "-q", q, "-l", loc, "--page", String(page), "--format", "json"];
      if (remote) args.push("--remote", "remote");
      const data = await run<{ results: CliListing[] }>(args);
      results.push(...data.results);
      if (data.results.length < 10) break;
    }
    const seen = new Set<string>();
    return results
      .filter((l) => !seen.has(l.id) && seen.add(l.id))
      .slice(0, LIMIT)
      .map((l) => toJob(l, remote));
  },
};

/** Full posting for one LinkedIn job, fetched when the user opens it. */
export async function linkedinJob(id: string): Promise<Job> {
  if (!/^\d{6,15}$/.test(id)) throw new Error("Invalid LinkedIn job id.");
  const d = await run<CliDetail>(["detail", id, "--format", "json"]);
  return toJob(d, false, d);
}
