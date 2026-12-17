/**
 * Company career pages hosted on applicant tracking systems (ATS) that publish
 * open, documented job-board APIs: Greenhouse, Lever, Ashby, Workable.
 *
 * A "company ref" is `<ats>:<board-slug>`, e.g. `greenhouse:stripe`, `lever:netflix`.
 * The slug is the part of the company's careers URL on that ATS
 * (boards.greenhouse.io/<slug>, jobs.lever.co/<slug>, jobs.ashbyhq.com/<slug>, apply.workable.com/<slug>).
 */
import { fetchJson } from "../http";
import { htmlToText } from "../text";
import type { Job } from "../types";

export const ATS_KINDS = ["greenhouse", "lever", "ashby", "workable"] as const;
export type AtsKind = (typeof ATS_KINDS)[number];

export interface CompanyRef {
  ats: AtsKind;
  slug: string;
}

const SLUG = /^[a-z0-9][a-z0-9._-]{0,99}$/i;

export function parseCompanyRef(raw: string): CompanyRef | null {
  const [ats, slug] = raw.trim().split(":");
  if (!slug || !(ATS_KINDS as readonly string[]).includes(ats?.toLowerCase())) return null;
  if (!SLUG.test(slug)) return null;
  return { ats: ats.toLowerCase() as AtsKind, slug };
}

const REMOTE_RE = /remote|anywhere|work from home/i;
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Greenhouse ----------
interface GhJob {
  id: number;
  title: string;
  absolute_url: string;
  location?: { name?: string };
  updated_at?: string;
  first_published?: string;
  content?: string;
  company_name?: string;
}
function fromGreenhouse(slug: string, j: GhJob): Job {
  const location = j.location?.name ?? "";
  return {
    id: `greenhouse:${slug}:${j.id}`,
    source: "Greenhouse",
    title: j.title,
    company: j.company_name || title(slug),
    location,
    remote: REMOTE_RE.test(location),
    url: j.absolute_url,
    description: htmlToText(j.content ?? ""),
    tags: [],
    postedAt: j.first_published ?? j.updated_at,
  };
}
async function greenhouse(slug: string): Promise<Job[]> {
  const data = await fetchJson<{ jobs: GhJob[] }>(
    `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
  );
  return data.jobs.map((j) => fromGreenhouse(slug, j));
}
export async function greenhouseJob(slug: string, id: string): Promise<Job> {
  const j = await fetchJson<GhJob>(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${id}`);
  return fromGreenhouse(slug, j);
}

// ---------- Lever ----------
interface LeverJob {
  id: string;
  text: string;
  hostedUrl: string;
  createdAt?: number;
  workplaceType?: string;
  categories?: { location?: string; team?: string; commitment?: string };
  description?: string;
  lists?: { text: string; content: string }[];
  additional?: string;
  salaryRange?: { min?: number; max?: number; currency?: string };
}
function fromLever(slug: string, j: LeverJob): Job {
  const location = j.categories?.location ?? "";
  const body = [
    htmlToText(j.description ?? ""),
    ...(j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`),
    htmlToText(j.additional ?? ""),
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    id: `lever:${slug}:${j.id}`,
    source: "Lever",
    title: j.text,
    company: title(slug),
    location,
    remote: j.workplaceType === "remote" || REMOTE_RE.test(location),
    url: j.hostedUrl,
    description: body,
    tags: [j.categories?.team, j.categories?.commitment].filter(Boolean) as string[],
    postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : undefined,
    salary:
      j.salaryRange?.min && j.salaryRange?.max
        ? `${j.salaryRange.currency ?? ""} ${j.salaryRange.min.toLocaleString()} – ${j.salaryRange.max.toLocaleString()}`.trim()
        : undefined,
  };
}
async function lever(slug: string): Promise<Job[]> {
  const data = await fetchJson<LeverJob[]>(`https://api.lever.co/v0/postings/${slug}?mode=json`);
  return data.map((j) => fromLever(slug, j));
}
export async function leverJob(slug: string, id: string): Promise<Job> {
  return fromLever(slug, await fetchJson<LeverJob>(`https://api.lever.co/v0/postings/${slug}/${id}?mode=json`));
}

// ---------- Ashby ----------
interface AshbyJob {
  id: string;
  title: string;
  location?: string;
  isRemote?: boolean;
  workplaceType?: string;
  descriptionHtml?: string;
  descriptionPlain?: string;
  jobUrl: string;
  publishedAt?: string;
  department?: string;
  employmentType?: string;
  compensation?: { compensationTierSummary?: string };
}
function fromAshby(slug: string, j: AshbyJob): Job {
  return {
    id: `ashby:${slug}:${j.id}`,
    source: "Ashby",
    title: j.title,
    company: title(slug),
    location: j.location ?? "",
    remote: Boolean(j.isRemote) || j.workplaceType === "Remote",
    url: j.jobUrl,
    description: j.descriptionPlain || htmlToText(j.descriptionHtml ?? ""),
    tags: [j.department, j.employmentType].filter(Boolean) as string[],
    postedAt: j.publishedAt,
    salary: j.compensation?.compensationTierSummary,
  };
}
async function ashbyAll(slug: string): Promise<AshbyJob[]> {
  const data = await fetchJson<{ jobs: AshbyJob[] }>(
    `https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`,
  );
  return data.jobs;
}
async function ashby(slug: string): Promise<Job[]> {
  return (await ashbyAll(slug)).map((j) => fromAshby(slug, j));
}
export async function ashbyJob(slug: string, id: string): Promise<Job> {
  const j = (await ashbyAll(slug)).find((x) => x.id === id);
  if (!j) throw new Error("That Ashby posting is no longer listed.");
  return fromAshby(slug, j);
}

// ---------- Workable ----------
interface WorkableJob {
  title: string;
  shortcode: string;
  url: string;
  city?: string;
  country?: string;
  telecommuting?: boolean;
  description?: string;
  published_on?: string;
  department?: string;
}
async function workable(slug: string): Promise<Job[]> {
  const data = await fetchJson<{ name?: string; jobs: WorkableJob[] }>(
    `https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`,
  );
  return data.jobs.map((j) => ({
    id: `workable:${slug}:${j.shortcode}`,
    source: "Workable",
    title: j.title,
    company: data.name || title(slug),
    location: [j.city, j.country].filter(Boolean).join(", "),
    remote: Boolean(j.telecommuting),
    url: j.url,
    description: htmlToText(j.description ?? ""),
    tags: j.department ? [j.department] : [],
    postedAt: j.published_on,
  }));
}

const LISTERS: Record<AtsKind, (slug: string) => Promise<Job[]>> = {
  greenhouse,
  lever,
  ashby,
  workable,
};

export function listCompanyJobs(ref: CompanyRef): Promise<Job[]> {
  return LISTERS[ref.ats](ref.slug);
}

/** Recognize a single-posting URL on a known ATS and fetch it through the ATS API. */
export async function jobFromAtsUrl(raw: string): Promise<Job | null> {
  const u = new URL(raw);
  const parts = u.pathname.split("/").filter(Boolean);
  const host = u.hostname.toLowerCase();

  if (host.endsWith("greenhouse.io")) {
    // boards.greenhouse.io/<slug>/jobs/<id>  or job-boards.greenhouse.io/<slug>/jobs/<id>
    const i = parts.indexOf("jobs");
    const id = parts[i + 1] ?? u.searchParams.get("gh_jid");
    const slug = parts[0] === "embed" ? u.searchParams.get("for") : parts[0];
    if (slug && id && SLUG.test(slug) && /^\d+$/.test(id)) return greenhouseJob(slug, id);
  }
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    const [slug, id] = parts;
    if (slug && id && SLUG.test(slug) && /^[0-9a-f-]{36}$/i.test(id)) return leverJob(slug, id);
  }
  if (host === "jobs.ashbyhq.com") {
    const [slug, id] = parts;
    if (slug && id && SLUG.test(slug) && /^[0-9a-f-]{36}$/i.test(id)) return ashbyJob(slug, id);
  }
  return null;
}
