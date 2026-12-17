"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ScoreBadge } from "@/components/ScoreBadge";
import { timeAgo } from "@/lib/format";
import { openJob, useTracker } from "@/lib/storage";
import { ApplicationStatus, type TrackedJob } from "@/lib/types";

const LABEL: Record<ApplicationStatus, string> = {
  saved: "Saved",
  applied: "Applied",
  interview: "Interviewing",
  offer: "Offer",
  rejected: "Closed",
};

export default function TrackerPage() {
  const router = useRouter();
  const [tracker, setTracker, loaded] = useTracker();
  const items = Object.values(tracker).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  function update(id: string, patch: Partial<TrackedJob>) {
    setTracker((prev) => ({ ...prev, [id]: { ...prev[id], ...patch, updatedAt: new Date().toISOString() } }));
  }
  function remove(id: string) {
    setTracker((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }
  function exportCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      ["Status", "Title", "Company", "Location", "Match", "Updated", "URL", "Notes"],
      ...items.map((t) => [LABEL[t.status], t.job.title, t.job.company, t.job.location, t.matchScore ?? "", t.updatedAt, t.job.url, t.notes]),
    ];
    const blob = new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "job-applications.csv";
    a.click();
  }

  if (!loaded) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Application tracker</h1>
        {items.length ? (
          <button className="btn-secondary ml-auto" onClick={exportCsv}>
            Export CSV
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {ApplicationStatus.map((s) => (
          <div key={s} className="card !p-3 text-center">
            <div className="text-2xl font-bold tabular-nums">{items.filter((i) => i.status === s).length}</div>
            <div className="text-xs text-slate-500">{LABEL[s]}</div>
          </div>
        ))}
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">
          Nothing tracked yet. Open a job from <Link href="/" className="text-indigo-600 underline">Search</Link> and set its
          status.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((t) => (
            <li key={t.job.id} className="card space-y-2">
              <div className="flex flex-wrap items-start gap-3">
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    openJob(t.job);
                    router.push("/job");
                  }}
                >
                  <div className="font-semibold hover:underline">{t.job.title}</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">
                    {t.job.company}
                    {t.job.location ? ` · ${t.job.location}` : ""} · updated {timeAgo(t.updatedAt)}
                  </div>
                </button>
                {t.matchScore != null ? <ScoreBadge score={t.matchScore} /> : null}
                <select
                  className="input w-auto"
                  value={t.status}
                  onChange={(e) => update(t.job.id, { status: e.target.value as ApplicationStatus })}
                  aria-label="Status"
                >
                  {ApplicationStatus.map((s) => (
                    <option key={s} value={s}>
                      {LABEL[s]}
                    </option>
                  ))}
                </select>
                <button className="btn-secondary !px-2" title="Remove" onClick={() => remove(t.job.id)}>
                  ✕
                </button>
              </div>
              <input
                className="input"
                placeholder="Notes: recruiter name, interview date, follow-up…"
                value={t.notes}
                onChange={(e) => update(t.job.id, { notes: e.target.value })}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
