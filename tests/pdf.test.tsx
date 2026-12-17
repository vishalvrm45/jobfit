import { describe, expect, it } from "vitest";
import { renderToBuffer } from "@react-pdf/renderer";
import { CoverLetterDoc, ResumeDoc } from "@/components/pdf";
import type { Job, Resume } from "@/lib/types";

const resume: Resume = {
  name: "Asha Rao",
  headline: "Senior Flutter Engineer",
  email: "asha@example.com",
  phone: "+91 90000 00000",
  location: "Bengaluru",
  links: ["github.com/asha", "https://linkedin.com/in/asha"],
  summary: "Mobile engineer with 7 years building Flutter and native apps.",
  skills: ["Flutter", "Dart", "Kotlin", "Swift", "Firebase"],
  experience: [
    { title: "SDE 3", company: "Acme", location: "Bengaluru", start: "2022", end: "Present", bullets: ["Led the app rewrite in Flutter, cutting crash rate 40%."] },
  ],
  projects: [{ name: "Signage player", description: "Offline-first media player", bullets: ["Runs on 2,000 screens"] }],
  education: [{ degree: "B.Tech, Computer Science", school: "XYZ University", year: "2017" }],
  certifications: [],
};
const job: Job = { id: "1", source: "X", title: "Flutter Lead", company: "Globex", location: "", remote: true, url: "", description: "", tags: [] };

describe("PDF rendering", () => {
  it("renders the resume", async () => {
    const buf = await renderToBuffer(<ResumeDoc resume={resume} />);
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buf.length).toBeGreaterThan(2000);
  });
  it("renders the cover letter", async () => {
    const buf = await renderToBuffer(<CoverLetterDoc resume={resume} job={job} body={"First paragraph.\n\nSecond paragraph."} />);
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
