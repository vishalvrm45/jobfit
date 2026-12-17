/**
 * Fast, free, local match score used to sort search results.
 * (The Claude-powered analysis on the job page is the detailed version.)
 */
import type { Job, Resume } from "./types";

const ALIASES: Record<string, string[]> = {
  javascript: ["js"],
  typescript: ["ts"],
  "node.js": ["node", "nodejs"],
  "react native": ["react-native"],
  kubernetes: ["k8s"],
  postgresql: ["postgres"],
  "machine learning": ["ml"],
  "ci/cd": ["cicd", "ci cd"],
  golang: ["go"],
  "amazon web services": ["aws"],
  "google cloud": ["gcp"],
};

function variants(skill: string): string[] {
  const s = skill.toLowerCase().trim();
  const out = new Set([s]);
  for (const [canon, alts] of Object.entries(ALIASES)) {
    if (s === canon || alts.includes(s)) {
      out.add(canon);
      alts.forEach((a) => out.add(a));
    }
  }
  return [...out];
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function containsTerm(text: string, term: string): boolean {
  // Word-ish boundaries that still work for "c++", "c#", ".net", "node.js".
  return new RegExp(`(^|[^a-z0-9])${escape(term)}(?=$|[^a-z0-9+#])`, "i").test(text);
}

export function resumeSkills(resume: Resume): string[] {
  return [...new Set(resume.skills.map((s) => s.trim()).filter(Boolean))];
}

export interface QuickMatch {
  score: number;
  matched: string[];
}

/**
 * Score = share of the candidate's skills the job mentions, weighted up when the
 * title shares words with the candidate's headline/recent titles. 0-100.
 */
export function quickMatch(job: Job, resume: Resume | null): QuickMatch | null {
  if (!resume || resume.skills.length === 0) return null;
  const text = `${job.title}\n${job.tags.join(" ")}\n${job.description}`.toLowerCase();
  const skills = resumeSkills(resume);
  const matched = skills.filter((s) => variants(s).some((v) => containsTerm(text, v)));

  // How many of the job's mentioned skills does the candidate have, relative to
  // a typical posting listing ~8 core skills.
  const skillPart = Math.min(1, matched.length / Math.min(8, Math.max(3, skills.length)));

  const roleWords = `${resume.headline} ${resume.experience.slice(0, 2).map((e) => e.title).join(" ")}`
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 2 && !["senior", "junior", "lead", "and", "the"].includes(w));
  const titleWords = job.title.toLowerCase();
  const titlePart = roleWords.some((w) => titleWords.includes(w)) ? 1 : 0;

  const score = Math.round(100 * (0.75 * skillPart + 0.25 * titlePart));
  return { score, matched };
}
