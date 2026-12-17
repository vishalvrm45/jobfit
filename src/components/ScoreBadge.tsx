export function ScoreBadge({ score, title }: { score: number; title?: string }) {
  const tone =
    score >= 75
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
      : score >= 50
        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"
        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400";
  return (
    <span title={title} className={`inline-flex min-w-[3rem] justify-center rounded-md px-2 py-1 text-sm font-semibold tabular-nums ${tone}`}>
      {score}%
    </span>
  );
}
