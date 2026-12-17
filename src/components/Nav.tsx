"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useResume, useTracker } from "@/lib/storage";

const LINKS = [
  { href: "/", label: "Search" },
  { href: "/tracker", label: "Tracker" },
  { href: "/profile", label: "Profile" },
];

export function Nav() {
  const path = usePathname();
  const [resume, , loaded] = useResume();
  const [tracker] = useTracker();
  const count = Object.keys(tracker).length;

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
      <nav className="mx-auto flex max-w-5xl items-center gap-1 px-4 py-3">
        <Link href="/" className="mr-4 text-lg font-bold tracking-tight">
          Job<span className="text-indigo-600">Fit</span>
        </Link>
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-md px-3 py-1.5 text-sm ${
              path === l.href
                ? "bg-slate-100 font-medium dark:bg-slate-800"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {l.label}
            {l.href === "/tracker" && count > 0 ? <span className="ml-1 text-xs text-slate-400">{count}</span> : null}
          </Link>
        ))}
        {loaded && !resume ? (
          <Link href="/profile" className="ml-auto hidden text-xs text-amber-600 sm:block">
            Add your resume to get match scores →
          </Link>
        ) : null}
      </nav>
    </header>
  );
}
