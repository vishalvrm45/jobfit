import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { generateApplication } from "@/lib/claude";
import { ResumeSchema } from "@/lib/types";
import { JobInput } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

const Body = z.object({
  resume: ResumeSchema,
  job: JobInput,
  instructions: z.string().max(2000).optional(),
});

export async function POST(req: Request) {
  try {
    const { resume, job, instructions } = Body.parse(await req.json());
    const generated = await generateApplication(resume, job, instructions);
    return NextResponse.json({ generated });
  } catch (err) {
    return errorResponse(err);
  }
}
