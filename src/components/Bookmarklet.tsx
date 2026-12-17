"use client";
import { useEffect, useRef, useState } from "react";
import { bookmarkletCode } from "@/lib/external";

/** Draggable "Send to JobFit" bookmark for LinkedIn, Naukri, Hirist and any other job site. */
export function Bookmarklet() {
  const ref = useRef<HTMLAnchorElement>(null);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const c = bookmarkletCode(window.location.origin);
    setCode(c);
    // Set via the DOM: React refuses javascript: URLs in href.
    ref.current?.setAttribute("href", c);
  }, []);

  return (
    <details className="card text-sm">
      <summary className="cursor-pointer font-semibold">Send jobs from LinkedIn, Naukri, Hirist or any site</summary>
      <div className="mt-3 space-y-3">
        <p className="text-slate-600 dark:text-slate-400">
          These sites don&apos;t allow automated searching, so browse them as usual and send the jobs you like here with one
          click:
        </p>
        <ol className="ml-5 list-decimal space-y-1 text-slate-600 dark:text-slate-400">
          <li>Show your bookmarks bar (⌘⇧B in Chrome).</li>
          <li>
            Drag this button onto it:{" "}
            <a
              ref={ref}
              onClick={(e) => {
                e.preventDefault();
                alert("Drag this button to your bookmarks bar instead of clicking it.");
              }}
              className="ml-1 inline-block cursor-grab rounded-lg bg-indigo-600 px-3 py-1 font-medium text-white"
            >
              Send to JobFit
            </a>
          </li>
          <li>Open a job on LinkedIn, Naukri, Hirist or any careers page, then click the bookmark.</li>
        </ol>
        <p className="text-xs text-slate-500">
          It sends only the page you&apos;re viewing to JobFit on this computer. If a page has a lot of other content,
          select the job description text first, then click the bookmark. Keep JobFit running while you browse.
        </p>
        {code ? (
          <button
            className="text-xs text-indigo-600 hover:underline"
            onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true))}
          >
            {copied ? "Copied. Create a bookmark and paste this as its URL." : "Can't drag? Copy the bookmark code instead"}
          </button>
        ) : null}
      </div>
    </details>
  );
}
