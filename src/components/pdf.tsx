"use client";
/**
 * ATS-friendly PDFs: single column, real text (not images), standard Helvetica,
 * plain section headings. Rendered entirely in the browser.
 */
import { Document, Link, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { Job, Resume } from "@/lib/types";

const s = StyleSheet.create({
  page: { paddingVertical: 36, paddingHorizontal: 44, fontSize: 10, fontFamily: "Helvetica", lineHeight: 1.35, color: "#111" },
  name: { fontSize: 20, fontFamily: "Helvetica-Bold" },
  headline: { fontSize: 11, marginTop: 2, color: "#333" },
  contact: { fontSize: 9, marginTop: 4, color: "#333" },
  link: { color: "#1a4fa0", textDecoration: "none" },
  section: { marginTop: 12 },
  h2: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    borderBottomWidth: 0.75,
    borderBottomColor: "#999",
    paddingBottom: 2,
    marginBottom: 5,
  },
  row: { flexDirection: "row", justifyContent: "space-between" },
  bold: { fontFamily: "Helvetica-Bold" },
  muted: { color: "#444" },
  item: { marginBottom: 7 },
  bullet: { flexDirection: "row", marginTop: 1.5, paddingRight: 6 },
  dot: { width: 10 },
  bulletText: { flex: 1 },
  para: { marginBottom: 9 },
});

function Bullets({ items }: { items: string[] }) {
  return (
    <>
      {items.filter(Boolean).map((b, i) => (
        <View key={i} style={s.bullet} wrap={false}>
          <Text style={s.dot}>•</Text>
          <Text style={s.bulletText}>{b}</Text>
        </View>
      ))}
    </>
  );
}

function Header({ r }: { r: Resume }) {
  const contact = [r.email, r.phone, r.location].filter(Boolean);
  return (
    <View>
      <Text style={s.name}>{r.name}</Text>
      {r.headline ? <Text style={s.headline}>{r.headline}</Text> : null}
      <Text style={s.contact}>
        {contact.join("  |  ")}
        {r.links.map((l, i) => (
          <Text key={i}>
            {contact.length || i ? "  |  " : ""}
            <Link style={s.link} src={l.startsWith("http") ? l : `https://${l}`}>
              {l.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
            </Link>
          </Text>
        ))}
      </Text>
    </View>
  );
}

export function ResumeDoc({ resume: r }: { resume: Resume }) {
  return (
    <Document title={`${r.name} - Resume`} author={r.name}>
      <Page size="A4" style={s.page}>
        <Header r={r} />

        {r.summary ? (
          <View style={s.section}>
            <Text style={s.h2}>Summary</Text>
            <Text>{r.summary}</Text>
          </View>
        ) : null}

        {r.skills.length ? (
          <View style={s.section}>
            <Text style={s.h2}>Skills</Text>
            <Text>{r.skills.join(" · ")}</Text>
          </View>
        ) : null}

        {r.experience.length ? (
          <View style={s.section}>
            <Text style={s.h2}>Experience</Text>
            {r.experience.map((e, i) => (
              <View key={i} style={s.item}>
                <View style={s.row} wrap={false}>
                  <Text>
                    <Text style={s.bold}>{e.title}</Text>
                    {e.company ? ` — ${e.company}` : ""}
                  </Text>
                  <Text style={s.muted}>{[e.start, e.end].filter(Boolean).join(" – ")}</Text>
                </View>
                {e.location ? <Text style={s.muted}>{e.location}</Text> : null}
                <Bullets items={e.bullets} />
              </View>
            ))}
          </View>
        ) : null}

        {r.projects.length ? (
          <View style={s.section}>
            <Text style={s.h2}>Projects</Text>
            {r.projects.map((p, i) => (
              <View key={i} style={s.item}>
                <Text>
                  <Text style={s.bold}>{p.name}</Text>
                  {p.description ? ` — ${p.description}` : ""}
                </Text>
                <Bullets items={p.bullets} />
              </View>
            ))}
          </View>
        ) : null}

        {r.education.length ? (
          <View style={s.section}>
            <Text style={s.h2}>Education</Text>
            {r.education.map((e, i) => (
              <View key={i} style={[s.row, { marginBottom: 3 }]} wrap={false}>
                <Text>
                  <Text style={s.bold}>{e.degree}</Text>
                  {e.school ? ` — ${e.school}` : ""}
                </Text>
                <Text style={s.muted}>{e.year}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {r.certifications.length ? (
          <View style={s.section}>
            <Text style={s.h2}>Certifications</Text>
            <Bullets items={r.certifications} />
          </View>
        ) : null}
      </Page>
    </Document>
  );
}

export function CoverLetterDoc({ resume: r, job, body }: { resume: Resume; job: Job; body: string }) {
  const date = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return (
    <Document title={`${r.name} - Cover Letter - ${job.company}`} author={r.name}>
      <Page size="A4" style={[s.page, { fontSize: 11, lineHeight: 1.5 }]}>
        <Header r={r} />
        <View style={{ marginTop: 24 }}>
          <Text style={s.para}>{date}</Text>
          <Text style={s.para}>
            Re: {job.title}
            {job.company ? ` at ${job.company}` : ""}
          </Text>
          <Text style={s.para}>Dear Hiring Manager{job.company ? ` at ${job.company}` : ""},</Text>
          {body
            .split(/\n\s*\n/)
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p, i) => (
              <Text key={i} style={s.para}>
                {p}
              </Text>
            ))}
          <Text style={{ marginTop: 6 }}>Sincerely,</Text>
          <Text style={s.bold}>{r.name}</Text>
        </View>
      </Page>
    </Document>
  );
}

function safeName(...parts: string[]) {
  return parts
    .filter(Boolean)
    .join("_")
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 100);
}

async function download(doc: React.ReactElement, filename: string) {
  const blob = await pdf(doc as Parameters<typeof pdf>[0]).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadResume(resume: Resume, job: Job) {
  return download(<ResumeDoc resume={resume} />, `${safeName(resume.name, "Resume", job.company)}.pdf`);
}

export function downloadCoverLetter(resume: Resume, job: Job, body: string) {
  return download(
    <CoverLetterDoc resume={resume} job={job} body={body} />,
    `${safeName(resume.name, "Cover_Letter", job.company)}.pdf`,
  );
}
