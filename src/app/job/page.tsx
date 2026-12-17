"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ResumePreview } from "@/components/ResumePreview";
import { ScoreBadge } from "@/components/ScoreBadge";
import { ApiError, getJson, postJson } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { quickMatch } from "@/lib/match";
import { KEYS, useResume, useStored, useTracker } from "@/lib/storage";
import { ApplicationStatus, type Analysis, type Generated, type Job } from "@/lib/types";

interface JobWork {
  analysis?: Analysis;
  generated?: Generated;
  coverLetter?: string;
  at: string;
}

const MAX_SAVED = 40;

export default function JobPage() {
  const [job, setJob, loaded] = useStored<Job | null>(KEYS.currentJob, null);
  const [resume] = useResume();
  const [tracker, setTracker] = useTracker();
  const [work, setWork] = useStored<Record<string, JobWork>>(KEYS.generated, {});

  const [busy, setBusy] = useState<"" | "analyze" | "generate" | "pdf">("");
  const [error, setError] = useState<{ msg: string; code?: string } | null>(null);
  const [instructions, setInstructions] = useState("");
  const [tab, setTab] = useState<"resume" | "cover">("resume");
  const [showFull, setShowFull] = useState(false);

  const mine = job ? work[job.id] : undefined;
  const tracked = job ? tracker[job.id] : undefined;

  useEffect(() => setError(null), [job?.id]);

  // Some sources (LinkedIn) list jobs without a description: fetch it when the job is opened.
  const [loadingDetail, setLoadingDetail] = useState(false);
  useEffect(() => {
    if (!job || job.description || !job.id.startsWith("linkedin:")) return;
    let cancelled = false;
    setLoadingDetail(true);
    getJson<{ job: Job }>(`/api/job-detail?id=${encodeURIComponent(job.id)}`)
      .then(({ job: full }) => {
        if (cancelled) return;
        const merged = { ...job, ...full, url: job.url || full.url, postedAt: job.postedAt ?? full.postedAt };
        setJob(merged);
        setTracker((prev) => (prev[job.id] ? { ...prev, [job.id]: { ...prev[job.id], job: merged } } : prev));
      })
      .catch((err) => !cancelled && setError({ msg: `Couldn't load the full description: ${err instanceof Error ? err.message : err}` }))
      .finally(() => !cancelled && setLoadingDetail(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, job?.description]);

  if (!loaded) return null;
  if (!job) {
    return (
      <p className="text-sm">
        No job selected. <Link href="/" className="text-indigo-600 underline">Search for jobs</Link> or paste a link.
      </p>
    );
  }
  const current = job;

  function saveWork(patch: Partial<JobWork>) {
    setWork((prev) => {
      const next = { ...prev, [current.id]: { ...prev[current.id], ...patch, at: new Date().toISOString() } };
      const ids = Object.keys(next).sort((a, b) => next[b].at.localeCompare(next[a].at));
      for (const id of ids.slice(MAX_SAVED)) delete next[id];
      return next;
    });
  }

  function track(status: ApplicationStatus | "") {
    setTracker((prev) => {
      const next = { ...prev };
      if (!status) delete next[current.id];
      else
        next[current.id] = {
          job: current,
          status,
          notes: prev[current.id]?.notes ?? "",
          updatedAt: new Date().toISOString(),
          matchScore: mine?.analysis?.score ?? prev[current.id]?.matchScore,
        };
      return next;
    });
  }

  async function run(kind: "analyze" | "generate") {
    if (!resume) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === "analyze") {
        const { analysis } = await postJson<{ analysis: Analysis }>("/api/analyze", { resume, job: current });
        saveWork({ analysis });
        if (tracked) setTracker((p) => ({ ...p, [current.id]: { ...p[current.id], matchScore: analysis.score } }));
      } else {
        const { generated } = await postJson<{ generated: Generated }>("/api/generate", {
          resume,
          job: current,
          instructions,
        });
        saveWork({ generated, coverLetter: generated.coverLetter });
        setTab("resume");
      }
    } catch (err) {
      setError({ msg: err instanceof Error ? err.message : String(err), code: err instanceof ApiError ? err.code : undefined });
    } finally {
      setBusy("");
    }
  }

  async function download(which: "resume" | "cover") {
    if (!mine?.generated) return;
    setBusy("pdf");
    try {
      const pdf = await import("@/components/pdf");
      if (which === "resume") await pdf.downloadResume(mine.generated.resume, current);
      else await pdf.downloadCoverLetter(mine.generated.resume, current, mine.coverLetter ?? mine.generated.coverLetter);
      if (!tracked) track("saved");
    } catch (err) {
      setError({ msg: `Couldn't create the PDF: ${err instanceof Error ? err.message : err}` });
    } finally {
      setBusy("");
    }
  }

  const quick = quickMatch(current, resume);
  const desc = current.description;
  const longDesc = desc.length > 1800;

  return (
    <div className="space-y-6">
      <Link href="/" className="text-sm text-slate-500 hover:underline">
        ← Back to results
      </Link>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold sm:text-2xl">{current.title}</h1>
            <p className="text-slate-600 dark:text-slate-400">
              {current.company}
              {current.location ? ` · ${current.location}` : ""}
              {current.remote && !/remote/i.test(current.location) ? " · Remote" : ""}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {current.source}
              {current.postedAt ? ` · posted ${timeAgo(current.postedAt)}` : ""}
              {current.salary ? ` · ${current.salary}` : ""}
            </p>
          </div>
          {mine?.analysis ? (
            <ScoreBadge score={mine.analysis.score} title="Claude fit score" />
          ) : quick ? (
            <ScoreBadge score={quick.score} title="Quick keyword match" />
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {current.url ? (
            <a href={current.url} target="_blank" rel="noreferrer" className="btn-primary">
              Apply on {current.source} ↗
            </a>
          ) : null}
          <select
            className="input w-auto"
            value={tracked?.status ?? ""}
            onChange={(e) => track(e.target.value as ApplicationStatus | "")}
            aria-label="Tracker status"
          >
            <option value="">Not tracked</option>
            {ApplicationStatus.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </section>

      {!resume ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <Link href="/profile" className="font-medium underline">
            Add your resume
          </Link>{" "}
          to analyze your fit and generate a tailored resume and cover letter.
        </p>
      ) : null}

      {error ? (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error.msg}{" "}

        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Analysis */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">Fit and keyword gaps</h2>
            <button className="btn-secondary ml-auto" disabled={!resume || !!busy || loadingDetail} onClick={() => run("analyze")}>
              {busy === "analyze" ? "Analyzing…" : mine?.analysis ? "Re-analyze" : "Analyze fit"}
            </button>
          </div>
          {mine?.analysis ? (
            <AnalysisView a={mine.analysis} />
          ) : (
            <p className="text-sm text-slate-500">
              Claude reads the job and your resume, scores your fit from 0 to 100, and lists the keywords the job asks for that
              your resume doesn&apos;t show.
            </p>
          )}
        </section>

        {/* Job description */}
        <section className="space-y-2">
          <h2 className="font-semibold">Job description</h2>
          <div className="card whitespace-pre-line text-sm leading-relaxed">
            {loadingDetail
              ? "Loading the full description…"
              : longDesc && !showFull
                ? `${desc.slice(0, 1800)}…`
                : desc || "No description available. Open the original posting."}
            {longDesc ? (
              <button className="mt-2 block text-indigo-600 hover:underline" onClick={() => setShowFull((v) => !v)}>
                {showFull ? "Show less" : "Show full description"}
              </button>
            ) : null}
          </div>
        </section>
      </div>

      {/* Generate */}
      <section className="card space-y-3">
        <h2 className="font-semibold">Tailored resume and cover letter</h2>
        <textarea
          className="input min-h-[60px]"
          placeholder="Optional instructions, e.g. “emphasize my payments work” or “keep it to one page”"
          value={instructions}
          maxLength={2000}
          onChange={(e) => setInstructions(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-primary" disabled={!resume || !!busy || loadingDetail} onClick={() => run("generate")}>
            {busy === "generate" ? "Writing… (1–3 minutes)" : mine?.generated ? "Regenerate" : "Generate resume + cover letter"}
          </button>
          {mine?.generated ? (
            <>
              <button className="btn-secondary" disabled={!!busy} onClick={() => download("resume")}>
                Download resume PDF
              </button>
              <button className="btn-secondary" disabled={!!busy} onClick={() => download("cover")}>
                Download cover letter PDF
              </button>
            </>
          ) : null}
        </div>
        <p className="text-xs text-slate-500">
          Built only from facts in your base resume: nothing is invented. Always read it before you send it.
        </p>
      </section>

      {mine?.generated ? (
        <section className="space-y-3">
          <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
            {(["resume", "cover"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === t ? "border-indigo-600 font-medium" : "border-transparent text-slate-500"}`}
              >
                {t === "resume" ? "Resume" : "Cover letter"}
              </button>
            ))}
          </div>
          {tab === "resume" ? (
            <>
              {mine.generated.changes.length ? (
                <details className="card text-sm">
                  <summary className="cursor-pointer font-medium">What changed from your base resume</summary>
                  <ul className="ml-5 mt-2 list-disc space-y-1">
                    {mine.generated.changes.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <ResumePreview resume={mine.generated.resume} />
            </>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-500">Edit freely; the PDF uses this text. The greeting and sign-off are added for you.</p>
              <textarea
                className="input min-h-[360px] text-sm leading-relaxed"
                value={mine.coverLetter ?? mine.generated.coverLetter}
                onChange={(e) => saveWork({ coverLetter: e.target.value })}
              />
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

function AnalysisView({ a }: { a: Analysis }) {
  const tone = { required: "text-red-600", preferred: "text-amber-600", "nice-to-have": "text-slate-500" } as const;
  return (
    <div className="card space-y-4 text-sm">
      <div className="flex items-start gap-3">
        <ScoreBadge score={a.score} />
        <p>{a.verdict}</p>
      </div>
      {a.matchedSkills.length ? (
        <div>
          <h3 className="label">Matched</h3>
          <div className="flex flex-wrap gap-1.5">
            {a.matchedSkills.map((s) => (
              <span key={s} className="chip !bg-emerald-50 !text-emerald-800 dark:!bg-emerald-950 dark:!text-emerald-300">
                {s}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {a.missingKeywords.length ? (
        <div>
          <h3 className="label">Missing from your resume</h3>
          <ul className="space-y-2">
            {a.missingKeywords.map((m) => (
              <li key={m.keyword}>
                <b>{m.keyword}</b> <span className={`text-xs ${tone[m.importance]}`}>{m.importance}</span>
                <div className="text-slate-600 dark:text-slate-400">{m.suggestion}</div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {a.strengths.length ? (
        <div>
          <h3 className="label">Strengths</h3>
          <ul className="ml-5 list-disc">
            {a.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {a.risks.length ? (
        <div>
          <h3 className="label">Possible concerns</h3>
          <ul className="ml-5 list-disc">
            {a.risks.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
