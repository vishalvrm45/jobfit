import type { Resume } from "@/lib/types";

/** On-screen version of the resume, matching the PDF layout. */
export function ResumePreview({ resume: r }: { resume: Resume }) {
  return (
    <article className="card space-y-4 text-sm leading-relaxed">
      <header>
        <h3 className="text-xl font-bold">{r.name}</h3>
        {r.headline ? <p className="text-slate-600 dark:text-slate-300">{r.headline}</p> : null}
        <p className="text-xs text-slate-500">{[r.email, r.phone, r.location, ...r.links].filter(Boolean).join("  |  ")}</p>
      </header>
      {r.summary ? <Section title="Summary">{r.summary}</Section> : null}
      {r.skills.length ? <Section title="Skills">{r.skills.join(" · ")}</Section> : null}
      {r.experience.length ? (
        <Section title="Experience">
          {r.experience.map((e, i) => (
            <div key={i} className="mb-3">
              <div className="flex flex-wrap justify-between gap-x-4">
                <span>
                  <b>{e.title}</b>
                  {e.company ? ` — ${e.company}` : ""}
                </span>
                <span className="text-slate-500">{[e.start, e.end].filter(Boolean).join(" – ")}</span>
              </div>
              {e.location ? <div className="text-xs text-slate-500">{e.location}</div> : null}
              <ul className="ml-5 list-disc">
                {e.bullets.map((b, j) => (
                  <li key={j}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
        </Section>
      ) : null}
      {r.projects.length ? (
        <Section title="Projects">
          {r.projects.map((p, i) => (
            <div key={i} className="mb-2">
              <b>{p.name}</b>
              {p.description ? ` — ${p.description}` : ""}
              <ul className="ml-5 list-disc">
                {p.bullets.map((b, j) => (
                  <li key={j}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
        </Section>
      ) : null}
      {r.education.length ? (
        <Section title="Education">
          {r.education.map((e, i) => (
            <div key={i} className="flex flex-wrap justify-between gap-x-4">
              <span>
                <b>{e.degree}</b>
                {e.school ? ` — ${e.school}` : ""}
              </span>
              <span className="text-slate-500">{e.year}</span>
            </div>
          ))}
        </Section>
      ) : null}
      {r.certifications.length ? (
        <Section title="Certifications">
          <ul className="ml-5 list-disc">
            {r.certifications.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </Section>
      ) : null}
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-1 border-b border-slate-200 pb-0.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-700">
        {title}
      </h4>
      <div>{children}</div>
    </section>
  );
}
