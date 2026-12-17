/**
 * Public job boards with free, keyless (or free-key) APIs.
 * Each adapter returns normalized Jobs; filtering by keyword happens in ../search.ts.
 */
import { fetchJson } from "../http";
import { htmlToText } from "../text";
import type { Job } from "../types";
import { linkedin } from "./linkedin";

export interface SearchQuery {
  q: string;
  location?: string;
  remoteOnly?: boolean;
}

export interface BoardSource {
  id: string;
  name: string;
  homepage: string;
  enabled: () => boolean;
  /** Source already filtered by keyword/location: skip JobFit's own text filters. */
  prefiltered?: boolean;
  search: (query: SearchQuery) => Promise<Job[]>;
}

const money = (min?: number | null, max?: number | null, cur = "") => {
  if (!min && !max) return undefined;
  const f = (n: number) => `${cur}${Math.round(n).toLocaleString("en-US")}`;
  if (min && max && min !== max) return `${f(min)} – ${f(max)}`;
  return f((min || max)!);
};

// ---------- Remotive (remote jobs) ----------
interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  tags: string[];
  publication_date: string;
  candidate_required_location: string;
  salary: string;
  description: string;
}
const remotive: BoardSource = {
  id: "remotive",
  name: "Remotive",
  homepage: "https://remotive.com",
  enabled: () => true,
  async search({ q }) {
    const data = await fetchJson<{ jobs: RemotiveJob[] }>(
      `https://remotive.com/api/remote-jobs?limit=100&search=${encodeURIComponent(q)}`,
    );
    return data.jobs.map((j) => ({
      id: `remotive:${j.id}`,
      source: "Remotive",
      title: j.title,
      company: j.company_name,
      location: j.candidate_required_location || "Remote",
      remote: true,
      url: j.url,
      description: htmlToText(j.description),
      tags: j.tags ?? [],
      postedAt: j.publication_date,
      salary: j.salary || undefined,
    }));
  },
};

// ---------- RemoteOK ----------
interface RemoteOkJob {
  id?: string;
  position?: string;
  company?: string;
  location?: string;
  tags?: string[];
  description?: string;
  url?: string;
  date?: string;
  salary_min?: number;
  salary_max?: number;
}
const remoteok: BoardSource = {
  id: "remoteok",
  name: "RemoteOK",
  homepage: "https://remoteok.com",
  enabled: () => true,
  async search() {
    // The first array element is a legal notice; the API has no keyword filter.
    const data = await fetchJson<RemoteOkJob[]>("https://remoteok.com/api");
    return data
      .filter((j) => j.id && j.position)
      .map((j) => ({
        id: `remoteok:${j.id}`,
        source: "RemoteOK",
        title: j.position!,
        company: j.company ?? "",
        location: j.location || "Remote",
        remote: true,
        url: j.url ?? `https://remoteok.com/remote-jobs/${j.id}`,
        description: htmlToText(j.description ?? ""),
        tags: j.tags ?? [],
        postedAt: j.date,
        salary: money(j.salary_min, j.salary_max, "$"),
      }));
  },
};

// ---------- Arbeitnow (Europe-heavy, many remote) ----------
interface ArbeitnowJob {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote: boolean;
  url: string;
  tags: string[];
  location: string;
  created_at: number;
}
const arbeitnow: BoardSource = {
  id: "arbeitnow",
  name: "Arbeitnow",
  homepage: "https://www.arbeitnow.com",
  enabled: () => true,
  async search() {
    const pages = await Promise.allSettled(
      [1, 2, 3].map((p) =>
        fetchJson<{ data: ArbeitnowJob[] }>(`https://www.arbeitnow.com/api/job-board-api?page=${p}`),
      ),
    );
    return pages
      .flatMap((p) => (p.status === "fulfilled" ? p.value.data : []))
      .map((j) => ({
        id: `arbeitnow:${j.slug}`,
        source: "Arbeitnow",
        title: j.title,
        company: j.company_name,
        location: j.location || (j.remote ? "Remote" : ""),
        remote: j.remote,
        url: j.url,
        description: htmlToText(j.description),
        tags: j.tags ?? [],
        postedAt: new Date(j.created_at * 1000).toISOString(),
      }));
  },
};

// ---------- Jobicy (remote) ----------
interface JobicyJob {
  id: number;
  url: string;
  jobTitle: string;
  companyName: string;
  jobIndustry?: string[];
  jobGeo: string;
  jobDescription: string;
  pubDate: string;
  annualSalaryMin?: number;
  annualSalaryMax?: number;
  salaryCurrency?: string;
}
const jobicy: BoardSource = {
  id: "jobicy",
  name: "Jobicy",
  homepage: "https://jobicy.com",
  enabled: () => true,
  async search({ q }) {
    // Jobicy's tag filter is a single keyword; use the first word and filter the rest locally.
    const tag = q.trim().split(/\s+/)[0] ?? "";
    const data = await fetchJson<{ jobs?: JobicyJob[] }>(
      `https://jobicy.com/api/v2/remote-jobs?count=100${tag ? `&tag=${encodeURIComponent(tag)}` : ""}`,
    );
    return (data.jobs ?? []).map((j) => ({
      id: `jobicy:${j.id}`,
      source: "Jobicy",
      title: decode(j.jobTitle),
      company: decode(j.companyName),
      location: j.jobGeo || "Remote",
      remote: true,
      url: j.url,
      description: htmlToText(j.jobDescription),
      tags: j.jobIndustry?.map(decode) ?? [],
      postedAt: j.pubDate,
      salary: money(j.annualSalaryMin, j.annualSalaryMax, j.salaryCurrency ? `${j.salaryCurrency} ` : ""),
    }));
  },
};
const decode = (s: string) => htmlToText(s);

// ---------- Adzuna (on-site + remote, many countries; needs a free key) ----------
interface AdzunaJob {
  id: string;
  title: string;
  description: string;
  redirect_url: string;
  created: string;
  company?: { display_name?: string };
  location?: { display_name?: string };
  salary_min?: number;
  salary_max?: number;
}
const adzuna: BoardSource = {
  id: "adzuna",
  name: "Adzuna",
  homepage: "https://www.adzuna.com",
  enabled: () => Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
  async search({ q, location }) {
    const country = (process.env.ADZUNA_COUNTRY || "in").toLowerCase();
    const params = new URLSearchParams({
      app_id: process.env.ADZUNA_APP_ID!,
      app_key: process.env.ADZUNA_APP_KEY!,
      what: q,
      results_per_page: "50",
      "content-type": "application/json",
    });
    if (location && !/^remote$/i.test(location)) params.set("where", location);
    const data = await fetchJson<{ results: AdzunaJob[] }>(
      `https://api.adzuna.com/v1/api/jobs/${country}/search/1?${params}`,
    );
    return data.results.map((j) => {
      const text = htmlToText(j.description);
      return {
        id: `adzuna:${j.id}`,
        source: "Adzuna",
        title: htmlToText(j.title),
        company: j.company?.display_name ?? "",
        location: j.location?.display_name ?? "",
        remote: /remote|work from home|wfh/i.test(`${j.title} ${text}`),
        url: j.redirect_url,
        // Adzuna only returns a snippet; the full posting is behind redirect_url.
        description: text,
        tags: [],
        postedAt: j.created,
        salary: money(j.salary_min, j.salary_max),
      };
    });
  },
};

export const BOARD_SOURCES: BoardSource[] = [linkedin, remotive, remoteok, arbeitnow, jobicy, adzuna];
