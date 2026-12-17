"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { postJson } from "@/lib/client";
import { openJob } from "@/lib/storage";
import type { Job } from "@/lib/types";

interface Captured {
  u: string;
  t: string;
  ld?: string;
  txt?: string;
}

/** Landing page for the "Send to JobFit" bookmark. Reads the job from the URL hash. */
export default function CapturePage() {
  const router = useRouter();
  const [status, setStatus] = useState("Reading the job…");
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const raw = window.location.hash.slice(1);
    // Remove the payload from the address bar and history.
    history.replaceState(null, "", "/capture");
    if (!raw) {
      setError("Nothing was sent. Use the Send to JobFit bookmark while viewing a job page.");
      return;
    }
    let data: Captured;
    try {
      data = JSON.parse(decodeURIComponent(raw)) as Captured;
    } catch {
      setError("The job data couldn't be read. Try the bookmark again.");
      return;
    }
    if (!data.ld) setStatus("Claude is reading the job from the page (about 20 seconds)…");
    postJson<{ job: Job }>("/api/import", {
      capture: { url: data.u, title: data.t, jsonld: data.ld || undefined, text: data.txt || undefined },
    })
      .then(({ job }) => {
        openJob(job);
        router.replace("/job");
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [router]);

  return (
    <div className="card space-y-2">
      {error ? (
        <>
          <p className="text-red-600">{error}</p>
          <Link href="/" className="text-sm text-indigo-600 underline">
            Back to search
          </Link>
        </>
      ) : (
        <p>{status}</p>
      )}
    </div>
  );
}
