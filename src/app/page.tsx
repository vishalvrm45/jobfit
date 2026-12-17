"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Bookmarklet } from "@/components/Bookmarklet";
import { ScoreBadge } from "@/components/ScoreBadge";
import { externalSearchLinks } from "@/lib/external";
import { getJson, postJson } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { quickMatch } from "@/lib/match";
import { KEYS, openJob, read, useResume, useTracker, write } from "@/lib/storage";
import type { Job } from "@/lib/types";

interface SourceReport {
  source: string;
  count: number;
  error?: string;
}

interface SavedSearch {
  q: string;
  location: string;
  remote: boolean;
  companies: string;
  jobs: Job[];
  sources: SourceReport[];
}

export default function SearchPage() {
  const router = useRouter();
  const [resume] = useResume();
  const [tracker] = useTracker();

  const [q, setQ] = useState("");
  const [location, setLocation] = useState("");
  const [remote, setRemote] = useState(false);
  const [companies, setCompanies] = useState("");
  const [showCompanies, setShowCompanies] = useState(false);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [sources, setSources] = useState<SourceReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<"relevance" | "match" | "date">("relevance");
  const [filter, setFilter] = useState("");

  // Restore the last search when coming back from a job page.
  useEffect(() => {
    const last = read<SavedSearch | null>(KEYS.lastSearch, null);
    if (last) {
      setQ(last.q);
      setLocation(last.location);
      setRemote(last.remote);
      setCompanies(last.companies);
      setShowCompanies(Boolean(last.companies));
      setJobs(last.jobs);
      setSources(last.sources);
    }
  }, []);

  async function search(e?: React.FormEvent) {
    e?.preventDefault();
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ q, location, remote: remote ? "1" : "", companies });
      const res = await getJson<{ jobs: Job[]; sources: SourceReport[] }>(`/api/search?${params}`);
      setJobs(res.jobs);
      setSources(res.sources);
      write<SavedSearch>(KEYS.lastSearch, { q, location, remote, companies, ...res });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  const scored = useMemo(() => {
    if (!jobs) return null;
    const f = filter.toLowerCase();
    const list = jobs
      .filter((j) => !f || `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(f))
      .map((job) => ({ job, match: quickMatch(job, resume) }));
    if (sort === "match") list.sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0));
    if (sort === "date") list.sort((a, b) => (Date.parse(b.job.postedAt ?? "") || 0) - (Date.parse(a.job.postedAt ?? "") || 0));
    return list;
  }, [jobs, resume, sort, filter]);

  function open(job: Job) {
    openJob(job);
    router.push("/job");
  }

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Find a job that fits you</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Searches public job boards and company career pages at once. Open any job to score your fit and generate a
          tailored resume and cover letter.
        </p>
      </section>

      <form onSubmit={search} className="card space-y-3">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
          <div>
            <label className="label" htmlFor="q">
              Keywords
            </label>
            <input id="q" className="input" placeholder="e.g. flutter developer" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="loc">
              Location
            </label>
            <input id="loc" className="input" placeholder="e.g. India, Berlin" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="flex items-end">
            <button className="btn-primary w-full sm:w-auto" disabled={loading}>
              {loading ? "Searching…" : "Search"}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} />
            Remote only
          </label>
          <button type="button" className="text-indigo-600 hover:underline" onClick={() => setShowCompanies((v) => !v)}>
            {showCompanies ? "Hide" : "Add"} specific companies
          </button>
        </div>
        {showCompanies ? (
          <div>
            <label className="label" htmlFor="companies">
              Company career pages
            </label>
            <input
              id="companies"
              className="input font-mono"
              placeholder="greenhouse:stripe, lever:palantir, ashby:notion, workable:huggingface"
              value={companies}
              onChange={(e) => setCompanies(e.target.value)}
            />
            <p className="mt-1 text-xs text-slate-500">
              Format <code>ats:slug</code>. The slug is in the company&apos;s careers URL, e.g. boards.greenhouse.io/
              <b>stripe</b>, jobs.lever.co/<b>palantir</b>, jobs.ashbyhq.com/<b>notion</b>, apply.workable.com/<b>huggingface</b>. Leave keywords empty to list all
              their openings.
            </p>
          </div>
        ) : null}
      </form>

      <ImportBox onJob={open} />

      <Bookmarklet />

      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p> : null}

      {scored ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">{scored.length} jobs</h2>
            <input className="input max-w-[200px] py-1" placeholder="Filter results" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <select className="input w-auto py-1" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
              <option value="relevance">Sort: relevance</option>
              <option value="match" disabled={!resume}>
                Sort: best match{resume ? "" : " (add resume)"}
              </option>
              <option value="date">Sort: newest</option>
            </select>
          </div>
          {externalSearchLinks(q, location, remote).length ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">Also search on:</span>
              {externalSearchLinks(q, location, remote).map((l) => (
                <a key={l.name} href={l.url} target="_blank" rel="noreferrer" className="btn-secondary !px-3 !py-1">
                  {l.name} ↗
                </a>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-1.5 text-xs">
            {sources.map((s) => (
              <span key={s.source} className={`chip ${s.error ? "!bg-red-50 !text-red-700 dark:!bg-red-950 dark:!text-red-300" : ""}`} title={s.error}>
                {s.source}: {s.error ? "failed" : s.count}
              </span>
            ))}
          </div>
          {scored.length === 0 ? (
            <p className="text-sm text-slate-500">No jobs matched. Try fewer keywords, or turn off the location filter.</p>
          ) : null}
          <ul className="space-y-2">
            {scored.map(({ job, match }) => (
              <li key={job.id}>
                <button onClick={() => open(job)} className="card flex w-full items-start gap-3 text-left transition hover:border-indigo-400">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold">{job.title}</span>
                      {tracker[job.id] ? <span className="chip !bg-indigo-100 !text-indigo-700 dark:!bg-indigo-950 dark:!text-indigo-300">{tracker[job.id].status}</span> : null}
                    </div>
                    <div className="text-sm text-slate-600 dark:text-slate-400">
                      {job.company} · {job.location || "—"}
                      {job.remote && !/remote/i.test(job.location) ? " · Remote" : ""}
                      {job.salary ? ` · ${job.salary}` : ""}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-slate-500">
                      <span>{job.source}</span>
                      {job.postedAt ? <span>· {timeAgo(job.postedAt)}</span> : null}
                      {match?.matched.slice(0, 5).map((m) => (
                        <span key={m} className="chip">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                  {match ? <ScoreBadge score={match.score} title="Quick keyword match against your resume skills" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function ImportBox({ onJob }: { onJob: (job: Job) => void }) {
  const [mode, setMode] = useState<"url" | "text">("url");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const body = mode === "url" ? { url: url.trim() } : { text, title, company };
      const res = await postJson<{ job: Job }>("/api/import", body);
      onJob(res.job);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      if (mode === "url" && /paste/i.test(msg)) setMode("text");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Already found a job?</h2>
        <div className="flex rounded-lg border border-slate-300 p-0.5 text-sm dark:border-slate-700">
          {(["url", "text"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md px-3 py-1 ${mode === m ? "bg-slate-200 font-medium dark:bg-slate-700" : ""}`}
            >
              {m === "url" ? "Paste link" : "Paste description"}
            </button>
          ))}
        </div>
      </div>
      {mode === "url" ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className="input"
            type="url"
            required
            placeholder="https://jobs.lever.co/company/… or any careers page"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button className="btn-secondary shrink-0" disabled={loading}>
            {loading ? "Reading…" : "Open job"}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <input className="input" placeholder="Job title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className="input" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
          </div>
          <textarea
            className="input min-h-[140px]"
            required
            minLength={50}
            placeholder="Paste the full job description here (works for LinkedIn, Naukri, Indeed or any site that blocks links)."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="btn-secondary" disabled={loading}>
            {loading ? "Opening…" : "Open job"}
          </button>
        </div>
      )}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <p className="text-xs text-slate-500">
        Links on Greenhouse, Lever and Ashby are read through their APIs; other careers pages through their job-posting
        markup, or by Claude when there is none. LinkedIn and Indeed block automated access, so paste
        the description for those.
      </p>
    </form>
  );
}
