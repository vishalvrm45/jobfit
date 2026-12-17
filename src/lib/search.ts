import { BOARD_SOURCES, type SearchQuery } from "./sources/boards";
import { listCompanyJobs, parseCompanyRef } from "./sources/ats";
import { tokenize } from "./text";
import type { Job } from "./types";

export interface SourceReport {
  source: string;
  count: number;
  error?: string;
}

export interface SearchResult {
  jobs: Job[];
  sources: SourceReport[];
}

/** Every query word must appear in the title, company, tags or description. */
export function matchesQuery(job: Job, q: string): boolean {
  const words = tokenize(q);
  if (words.length === 0) return true;
  const hay = `${job.title} ${job.company} ${job.tags.join(" ")} ${job.description}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function matchesLocation(job: Job, location?: string): boolean {
  if (!location) return true;
  const loc = location.toLowerCase().trim();
  if (loc === "remote") return job.remote;
  return job.location.toLowerCase().includes(loc) || (job.remote && /anywhere|worldwide|global/i.test(job.location));
}

/** Same title at the same company is treated as the same job, even if listed on two boards. */
export function dedupe(jobs: Job[]): Job[] {
  const seen = new Map<string, Job>();
  for (const job of jobs) {
    const key = `${job.company}|${job.title}`.toLowerCase().replace(/[^a-z0-9|]/g, "");
    const prev = seen.get(key);
    // Prefer the copy with the longer (fuller) description.
    if (!prev || job.description.length > prev.description.length) seen.set(key, job);
  }
  return [...seen.values()];
}

function titleRank(job: Job, q: string): number {
  const words = tokenize(q);
  const t = job.title.toLowerCase();
  return words.filter((w) => t.includes(w)).length;
}

export async function searchJobs(
  query: SearchQuery & { companies?: string[]; sources?: string[] },
): Promise<SearchResult> {
  // With no keywords, only list the named companies' openings: a board-wide dump isn't useful.
  const boards = query.q.trim()
    ? BOARD_SOURCES.filter((s) => s.enabled() && (!query.sources?.length || query.sources.includes(s.id)))
    : [];
  const companyRefs = (query.companies ?? []).map(parseCompanyRef).filter((r) => r !== null);

  const tasks: { label: string; run: () => Promise<Job[]> }[] = [
    ...boards.map((b) => ({ label: b.name, run: () => b.search(query) })),
    ...companyRefs.map((r) => ({ label: `${r.ats}:${r.slug}`, run: () => listCompanyJobs(r) })),
  ];

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));
  const sources: SourceReport[] = [];
  const all: Job[] = [];

  settled.forEach((res, i) => {
    const label = tasks[i].label;
    if (res.status === "rejected") {
      sources.push({ source: label, count: 0, error: String(res.reason?.message ?? res.reason) });
      return;
    }
    const isCompany = i >= boards.length;
    const prefiltered = !isCompany && boards[i].prefiltered;
    const kept = res.value.filter(
      (j) =>
        prefiltered ||
        // For a named company, list all its jobs when there's no keyword.
        (isCompany && !query.q.trim() ? true : matchesQuery(j, query.q)) &&
        matchesLocation(j, query.location) &&
        (!query.remoteOnly || j.remote),
    );
    sources.push({ source: label, count: kept.length });
    all.push(...kept);
  });

  const jobs = dedupe(all).sort((a, b) => {
    const r = titleRank(b, query.q) - titleRank(a, query.q);
    if (r !== 0) return r;
    return (Date.parse(b.postedAt ?? "") || 0) - (Date.parse(a.postedAt ?? "") || 0);
  });

  return { jobs: jobs.slice(0, 300), sources };
}
