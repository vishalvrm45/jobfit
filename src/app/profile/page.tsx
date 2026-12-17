"use client";
import { useState } from "react";
import { ResumePreview } from "@/components/ResumePreview";
import { postForm } from "@/lib/client";
import { useResume } from "@/lib/storage";
import { ResumeSchema, type Resume } from "@/lib/types";

export default function ProfilePage() {
  const [resume, setResume, loaded] = useResume();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [json, setJson] = useState("");

  async function importResume(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const form = new FormData();
      if (file) form.set("file", file);
      else form.set("text", text);
      const res = await postForm<{ resume: Resume }>("/api/resume/parse", form);
      setResume(res.resume);
      setText("");
      setFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function saveJson() {
    try {
      setResume(ResumeSchema.parse(JSON.parse(json)));
      setEditing(false);
      setError("");
    } catch (err) {
      setError(`Invalid resume JSON: ${err instanceof Error ? err.message.slice(0, 300) : err}`);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Profile</h1>

      <p className="text-sm text-slate-600 dark:text-slate-400">
        AI features run through Claude Code on this computer, using your Claude subscription. No API key needed: just
        make sure you&apos;ve run <code>claude</code> once in a terminal and signed in.
      </p>

      <section className="card space-y-3">
        <h2 className="font-semibold">{resume ? "Replace your base resume" : "Add your base resume"}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Upload your full, most complete resume. Claude reads it into a structured profile (this takes about a minute); every tailored resume is built
          only from these facts.
        </p>
        <form onSubmit={importResume} className="space-y-3">
          <input
            type="file"
            accept="application/pdf,.pdf,.txt,.md,text/plain"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm dark:file:bg-slate-800"
          />
          {!file ? (
            <textarea
              className="input min-h-[120px]"
              placeholder="…or paste your resume text here"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          ) : null}
          <button className="btn-primary" disabled={loading || (!file && text.trim().length < 50)}>
            {loading ? "Reading resume…" : "Import resume"}
          </button>
        </form>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </section>

      {loaded && resume ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">Your base resume</h2>
            <span className="text-xs text-slate-500">Check it carefully: fix anything that was read wrong.</span>
            <div className="ml-auto flex gap-2">
              {editing ? (
                <>
                  <button className="btn-primary" onClick={saveJson}>
                    Save
                  </button>
                  <button className="btn-secondary" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setJson(JSON.stringify(resume, null, 2));
                      setEditing(true);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={() => confirm("Delete your saved resume from this browser?") && setResume(null)}
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>
          {editing ? (
            <textarea className="input min-h-[500px] font-mono text-xs" value={json} onChange={(e) => setJson(e.target.value)} />
          ) : (
            <ResumePreview resume={resume} />
          )}
        </section>
      ) : null}
    </div>
  );
}
