import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { analyzeFit } from "@/lib/claude";
import { ResumeSchema } from "@/lib/types";
import { JobInput } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({ resume: ResumeSchema, job: JobInput });

export async function POST(req: Request) {
  try {
    const { resume, job } = Body.parse(await req.json());
    const analysis = await analyzeFit(resume, job);
    return NextResponse.json({ analysis });
  } catch (err) {
    return errorResponse(err);
  }
}
