import { describe, expect, it } from "vitest";
import { dedupe, matchesLocation, matchesQuery } from "@/lib/search";
import { parseCompanyRef } from "@/lib/sources/ats";
import { quickMatch } from "@/lib/match";
import { isPrivateIp } from "@/lib/http";
import type { Job, Resume } from "@/lib/types";

const job = (over: Partial<Job> = {}): Job => ({
  id: "x:1",
  source: "X",
  title: "Senior Flutter Developer",
  company: "Acme",
  location: "Remote - India",
  remote: true,
  url: "https://example.com",
  description: "We use Flutter, Dart, Firebase and CI/CD. Node.js is a plus.",
  tags: [],
  ...over,
});

const resume: Resume = {
  name: "A",
  headline: "Flutter Developer",
  email: "",
  phone: "",
  location: "",
  links: [],
  summary: "",
  skills: ["Flutter", "Dart", "Firebase", "Kotlin", "Swift", "Node"],
  experience: [],
  projects: [],
  education: [],
  certifications: [],
};

describe("search filters", () => {
  it("requires every keyword", () => {
    expect(matchesQuery(job(), "flutter dart")).toBe(true);
    expect(matchesQuery(job(), "flutter rust")).toBe(false);
  });
  it("matches location and remote", () => {
    expect(matchesLocation(job(), "india")).toBe(true);
    expect(matchesLocation(job(), "remote")).toBe(true);
    expect(matchesLocation(job({ remote: false, location: "Berlin" }), "india")).toBe(false);
  });
  it("dedupes the same role across boards, keeping the fuller description", () => {
    const out = dedupe([job({ id: "a", description: "short" }), job({ id: "b", company: "ACME", description: "much longer text" })]);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("b");
  });
});

describe("parseCompanyRef", () => {
  it("accepts known ATS refs", () => {
    expect(parseCompanyRef("greenhouse:stripe")).toEqual({ ats: "greenhouse", slug: "stripe" });
    expect(parseCompanyRef("Lever:netflix")).toEqual({ ats: "lever", slug: "netflix" });
  });
  it("rejects unknown ATS and unsafe slugs", () => {
    expect(parseCompanyRef("monster:foo")).toBeNull();
    expect(parseCompanyRef("greenhouse:../../etc")).toBeNull();
  });
});

describe("quickMatch", () => {
  it("scores matched skills, including aliases", () => {
    const m = quickMatch(job(), resume)!;
    expect(m.matched).toEqual(["Flutter", "Dart", "Firebase", "Node"]);
    expect(m.score).toBeGreaterThan(70);
  });
  it("returns null without a resume", () => {
    expect(quickMatch(job(), null)).toBeNull();
  });
});

describe("isPrivateIp", () => {
  it("blocks internal ranges", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.16.5.4", "169.254.169.254", "::1", "::ffff:10.0.0.1", "fd00::1"]) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
    expect(isPrivateIp("8.8.8.8")).toBe(false);
  });
});

import { bookmarkletCode, externalSearchLinks } from "@/lib/external";

describe("externalSearchLinks", () => {
  it("builds LinkedIn, Naukri, Hirist and Indeed searches", () => {
    const links = Object.fromEntries(externalSearchLinks("Flutter Developer", "Noida").map((l) => [l.name, l.url]));
    expect(links.LinkedIn).toBe("https://www.linkedin.com/jobs/search/?keywords=Flutter+Developer&location=Noida");
    expect(links.Naukri).toBe("https://www.naukri.com/flutter-developer-jobs-in-noida?k=Flutter+Developer&l=Noida");
    expect(links.Hirist).toBe("https://www.hirist.com/search/flutter-developer-noida");
    expect(links.Indeed).toBe("https://in.indeed.com/jobs?q=Flutter+Developer&l=Noida");
  });
  it("uses remote filters", () => {
    const li = externalSearchLinks("ios", "", true)[0].url;
    expect(li).toContain("f_WT=2");
  });
  it("returns nothing without keywords", () => {
    expect(externalSearchLinks("  ")).toEqual([]);
  });
});

describe("bookmarkletCode", () => {
  it("is a javascript: URL pointing at the capture page", () => {
    const code = bookmarkletCode("http://localhost:3000");
    expect(code.startsWith("javascript:")).toBe(true);
    expect(code).toContain('"http://localhost:3000/capture"');
    // The body must be valid JavaScript.
    expect(() => new Function(code.slice("javascript:".length))).not.toThrow();
  });
});
