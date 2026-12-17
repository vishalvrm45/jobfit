import { z } from "zod";

/** A job posting normalized from any source. */
export interface Job {
  /** Stable id: `${source}:${sourceId}` */
  id: string;
  source: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  url: string;
  /** Plain-text description (HTML stripped). */
  description: string;
  tags: string[];
  postedAt?: string;
  salary?: string;
}

export const ApplicationStatus = [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
] as const;
export type ApplicationStatus = (typeof ApplicationStatus)[number];

export interface TrackedJob {
  job: Job;
  status: ApplicationStatus;
  notes: string;
  updatedAt: string;
  matchScore?: number;
}

/** Structured resume. Used both for the user's base resume and the tailored output. */
export const ResumeSchema = z.object({
  name: z.string(),
  headline: z.string().describe("One-line professional title, e.g. 'Senior Flutter Engineer'"),
  email: z.string(),
  phone: z.string(),
  location: z.string(),
  links: z.array(z.string()).describe("Portfolio, LinkedIn, GitHub URLs"),
  summary: z.string(),
  skills: z.array(z.string()),
  experience: z.array(
    z.object({
      title: z.string(),
      company: z.string(),
      location: z.string(),
      start: z.string(),
      end: z.string().describe("End date, or 'Present'"),
      bullets: z.array(z.string()),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      bullets: z.array(z.string()),
    }),
  ),
  education: z.array(
    z.object({
      degree: z.string(),
      school: z.string(),
      year: z.string(),
    }),
  ),
  certifications: z.array(z.string()),
});
export type Resume = z.infer<typeof ResumeSchema>;

export const AnalysisSchema = z.object({
  score: z.number().describe("0-100 overall fit of the candidate for this job"),
  verdict: z.string().describe("One or two sentences explaining the score"),
  matchedSkills: z.array(z.string()),
  missingKeywords: z
    .array(
      z.object({
        keyword: z.string(),
        importance: z.enum(["required", "preferred", "nice-to-have"]),
        suggestion: z
          .string()
          .describe(
            "How to address it honestly: reword existing experience if the candidate has it, or what to learn if they don't",
          ),
      }),
    )
    .describe("Skills/keywords from the job description that the resume does not show"),
  strengths: z.array(z.string()),
  risks: z.array(z.string()).describe("Likely concerns a recruiter would have"),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export const GeneratedSchema = z.object({
  resume: ResumeSchema,
  coverLetter: z.string().describe("Plain-text cover letter body, paragraphs separated by blank lines, no greeting/sign-off placeholders like [Name]"),
  changes: z.array(z.string()).describe("Short list of what was changed versus the base resume and why"),
});
export type Generated = z.infer<typeof GeneratedSchema>;
