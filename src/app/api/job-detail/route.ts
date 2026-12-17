import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api";
import { linkedinJob } from "@/lib/sources/linkedin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Full description for jobs whose search listing doesn't include one (LinkedIn). */
export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const [source, sourceId] = id.split(":");
    if (source === "linkedin" && sourceId) return NextResponse.json({ job: await linkedinJob(sourceId) });
    throw new Error("No detail lookup for this job.");
  } catch (err) {
    return errorResponse(err);
  }
}
