# JobFit

Find jobs across public job boards and company career pages, then generate a **tailored resume and cover letter PDF** for each job with Claude.

**No API key needed.** The AI features run through [Claude Code](https://claude.com/claude-code) on your own computer, using your Claude subscription.

- **One search, many sources.** Remotive, RemoteOK, Arbeitnow, Jobicy and (optionally) Adzuna, plus any company that hires through **Greenhouse, Lever, Ashby or Workable**. Results are deduplicated and sorted by relevance, fit or date.
- **LinkedIn, Naukri, Hirist and Indeed.** Buttons open your search on each site, and a **Send to JobFit** bookmark brings any job you're viewing there into JobFit with one click.
- **Bring your own job.** Paste a link to any careers page, or paste the description text.
- **Match score.** Every result gets a free keyword match score against your resume. Open a job for Claude's 0–100 fit analysis.
- **Keyword gap report.** See which skills the job asks for that your resume doesn't show, ranked as required, preferred or nice-to-have, with honest advice on each.
- **Tailored resume and cover letter.** Claude rewrites and reorders *your own* experience to fit the job description and exports clean, ATS-friendly PDFs. **It never invents employers, titles, dates, metrics or skills.**
- **Application tracker.** Move jobs through saved → applied → interviewing → offer, add notes, and export to CSV.
- **Private by design.** Your resume and tracker live only in your browser's localStorage, and the app runs on your own machine.

## Quick start

You need:
- **Node.js 20** (18.18+ works)
- **Claude Code**, installed and signed in with your Claude account. Install it from [claude.com/claude-code](https://claude.com/claude-code), run `claude` once in a terminal and sign in.

```bash
git clone https://github.com/vishalvrm45/jobfit.git
cd jobfit
npm install
npm run dev
```

Open http://localhost:3000, then:

1. Go to **Profile** and upload your resume (PDF or text).
2. **Search** for jobs, or paste a job link or description.
3. Open a job and choose **Analyze fit**, then **Generate resume + cover letter**, then download the PDFs.

Job search works without Claude. Resume import, link import from pages without job markup, analysis and generation use Claude.

### How the AI works

Each AI request runs `claude -p` (Claude Code's headless mode) on your machine with a JSON schema, so answers always match the app's data format. Requests run with no tools, no MCP servers and no saved session, from an empty temporary folder. They count toward your Claude plan's usage limits like any other Claude Code use; a resume plus cover letter takes about 30–60 seconds.

## Configuration

Copy `.env.example` to `.env.local` if you need any of these:

| Variable | Purpose |
|---|---|
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Turns on Adzuna search (on-site and remote jobs in many countries). The key is free at [developer.adzuna.com](https://developer.adzuna.com/). |
| `ADZUNA_COUNTRY` | Adzuna country code: `in`, `gb`, `us`, `de`, `au`, `ca`, … (default `in`). |
| `CLAUDE_BIN` | Path to the `claude` command, if it isn't on your `PATH`. |
| `CLAUDE_MODEL` | Model for `claude --model` (default `opus`, the latest Opus). |
| `LINKEDIN_CLI_DIR`, `BUN_BIN`, `LINKEDIN_DEFAULT_LOCATION`, `LINKEDIN_LIMIT` | Optional LinkedIn source; see below. |

## Searching company career pages

Many companies publish their openings through an applicant tracking system with an open API. Add them in **Add specific companies** as `ats:slug`, where the slug comes from the careers URL:

| ATS | Careers URL | Enter |
|---|---|---|
| Greenhouse | `boards.greenhouse.io/stripe` | `greenhouse:stripe` |
| Lever | `jobs.lever.co/palantir` | `lever:palantir` |
| Ashby | `jobs.ashbyhq.com/notion` | `ashby:notion` |
| Workable | `apply.workable.com/huggingface` | `workable:huggingface` |

Leave the keywords empty to list every opening at those companies.

## How a job link is read

1. **Greenhouse, Lever or Ashby link:** fetched through that ATS's public API.
2. **Any other page:** the app reads the page's [schema.org `JobPosting`](https://schema.org/JobPosting) markup, which most careers sites include for Google Jobs.
3. **No markup:** Claude extracts the posting from the page text.
4. **Blocked or JavaScript-only page:** you're asked to paste the description instead.

Server-side fetching only allows public `http(s)` addresses; private and internal IPs are refused, so a deployed instance can't be used to reach your internal network.

## LinkedIn, Naukri, Hirist and Indeed

These sites forbid automated scraping in their terms and actively block bots, so JobFit doesn't search them automatically. Instead it offers two things:

1. **Also search on:** after a search, buttons open the same keywords and location on LinkedIn, Naukri, Hirist and Indeed.
2. **Send to JobFit bookmark:** on the Search page, open *Send jobs from LinkedIn, Naukri, Hirist or any site* and drag the button to your bookmarks bar. While viewing any job page, click it: JobFit opens with that job, ready to analyze and tailor your resume for it.

The bookmark only reads the page you're already viewing in your own browser. It uses the page's `JobPosting` markup when there is one (common on Naukri and company careers pages). Otherwise it sends the page text, or the text you've selected, and Claude picks out the job. It needs JobFit running locally.

### Optional: LinkedIn results in search (off by default)

If you already have a LinkedIn job-search CLI on your machine, for example the `linkedin-search` skill from the ai-job-search framework, JobFit can call it and show LinkedIn jobs alongside the other sources. JobFit doesn't scrape LinkedIn itself. Add this to `.env.local`:

```bash
LINKEDIN_CLI_DIR=/path/to/ai-job-search/.agents/skills/linkedin-search/cli
BUN_BIN=/path/to/bun            # if bun isn't on PATH
LINKEDIN_DEFAULT_LOCATION=India # used when you leave Location empty
```

Each search makes up to 3 requests (10 results each). A job's full description is fetched only when you open it. **Automated access is against LinkedIn's Terms of Service:** use this only for your own job search, keep volume low, and use it at your own risk.

## Running it for others

JobFit is meant to run **locally**: the AI features use the Claude Code login on the machine running the server. Don't host it publicly, because every visitor's requests would run on your Claude account. Anyone who wants to use it should clone the repo and run it with their own Claude Code login.

## Development

```bash
npm run dev        # local dev server
npm test           # unit tests (vitest)
npm run typecheck  # TypeScript
npm run build      # production build
```

```
src/
  app/
    page.tsx              search + import + Send to JobFit bookmark
    capture/page.tsx      receives jobs sent by the bookmark
    job/page.tsx          analysis, generation, PDF download
    profile/page.tsx      base resume
    tracker/page.tsx      application tracker
    api/                  search, import, resume/parse, analyze, generate
  lib/
    sources/boards.ts     job board adapters
    sources/ats.ts        Greenhouse / Lever / Ashby / Workable adapters
    sources/linkedin.ts   optional adapter for a local LinkedIn CLI
    search.ts             fan-out, filtering, dedupe
    jsonld.ts             JobPosting extraction
    external.ts           LinkedIn/Naukri/Hirist/Indeed links + bookmarklet
    claude.ts             all Claude calls (via the claude CLI)
    match.ts              local keyword match score
    http.ts               fetch helpers + SSRF guard
  components/pdf.tsx      resume + cover letter PDF layouts
```

### Adding a job source

Add a `BoardSource` in `src/lib/sources/boards.ts` that returns normalized `Job` objects, and append it to `BOARD_SOURCES`. Use only sources with a public API or terms that permit this use, and credit the source (each job shows where it came from and links to the original posting).

## Model

AI features use the latest Claude Opus through Claude Code. To change the model, set `CLAUDE_MODEL`.

## License

MIT
