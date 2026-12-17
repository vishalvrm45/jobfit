import { NextResponse } from "next/server";
import { searchJobs } from "@/lib/search";
import { errorResponse } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    const q = (p.get("q") ?? "").slice(0, 200);
    const companies = (p.get("companies") ?? "")
      .split(/[,\s]+/)
      .filter(Boolean)
      .slice(0, 20);
    if (!q.trim() && companies.length === 0) {
      return NextResponse.json({ error: "Enter a keyword or at least one company." }, { status: 400 });
    }
    const result = await searchJobs({
      q,
      location: p.get("location")?.slice(0, 100) || undefined,
      remoteOnly: p.get("remote") === "1",
      companies,
      sources: p.get("sources")?.split(",").filter(Boolean),
    });
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
