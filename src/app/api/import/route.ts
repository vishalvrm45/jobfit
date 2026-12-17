import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { extractJobFromPage } from "@/lib/claude";
import { fetchPublicPage, assertPublicUrl } from "@/lib/http";
import { extractJobPosting, pageText } from "@/lib/jsonld";
import { jobFromAtsUrl } from "@/lib/sources/ats";
import { htmlToText } from "@/lib/text";
import type { Job } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.union([
  // From the "Send to JobFit" bookmark: the page the user is viewing.
  z.object({
    capture: z.object({
      url: z.string().url().max(4000),
      title: z.string().max(1000),
      jsonld: z.string().max(200_000).optional(),
      text: z.string().max(100_000).optional(),
    }),
  }),
  z.object({
    text: z.string().min(50).max(100_000),
    title: z.string().max(300).optional(),
    company: z.string().max(300).optional(),
    url: z.string().max(2000).optional(),
  }),
  z.object({ url: z.string().url().max(2000) }),
]);

export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());

    // Sent from the bookmark: use the page's JobPosting markup, else have Claude read the page text.
    if ("capture" in body) {
      const { url, title, jsonld, text } = body.capture;
      if (jsonld) {
        const job = extractJobPosting(`<script type="application/ld+json">${jsonld}</script>`, url);
        if (job) return NextResponse.json({ job, method: "json-ld" });
      }
      if (!text || text.trim().length < 200) {
        throw new Error("Couldn't read a job on that page. Select the job description text, then click the bookmark again.");
      }
      const job = await extractJobFromPage({ url, title, text });
      return NextResponse.json({ job, method: "ai" });
    }

    // Pasted description: no fetching needed.
    if ("text" in body) {
      const job: Job = {
        id: `pasted:${Date.now()}`,
        source: "Pasted",
        title: body.title?.trim() || "Untitled role",
        company: body.company?.trim() || "",
        location: "",
        remote: /\bremote\b/i.test(body.text),
        url: body.url ?? "",
        description: htmlToText(body.text),
        tags: [],
      };
      return NextResponse.json({ job, method: "pasted" });
    }

    await assertPublicUrl(body.url);

    // 1. Known ATS link: use its public API.
    const ats = await jobFromAtsUrl(body.url).catch(() => null);
    if (ats) return NextResponse.json({ job: ats, method: "ats-api" });

    // 2. Page with schema.org JobPosting markup.
    const page = await fetchPublicPage(body.url);
    const ld = extractJobPosting(page.html, page.url);
    if (ld) return NextResponse.json({ job: ld, method: "json-ld" });

    // 3. Fall back to having Claude read the page text.
    const { title, text } = pageText(page.html);
    if (text.length < 200) {
      throw new Error(
        "That page loads its content with JavaScript or requires sign-in, so it can't be read directly. Paste the job description text instead.",
      );
    }
    const job = await extractJobFromPage({ url: page.url, title, text });
    return NextResponse.json({ job, method: "ai" });
  } catch (err) {
    return errorResponse(err);
  }
}
