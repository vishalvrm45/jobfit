import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api";
import { clientFor, parseResume } from "@/lib/claude";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_PDF_BYTES = 10 * 1024 * 1024;

/** Accepts multipart form data with either a `file` (PDF/TXT/MD) or `text` field. */
export async function POST(req: Request) {
  try {
    const client = clientFor(req);
    const form = await req.formData();
    const file = form.get("file");
    const pasted = form.get("text");

    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_PDF_BYTES) throw new Error("File is larger than 10 MB.");
      const buf = Buffer.from(await file.arrayBuffer());
      const isPdf = file.type === "application/pdf" || buf.subarray(0, 5).toString() === "%PDF-";
      if (isPdf) {
        const resume = await parseResume(client, { pdfBase64: buf.toString("base64") });
        return NextResponse.json({ resume });
      }
      if (/\.(txt|md)$/i.test(file.name) || file.type.startsWith("text/")) {
        const resume = await parseResume(client, { text: buf.toString("utf8") });
        return NextResponse.json({ resume });
      }
      throw new Error("Upload a PDF or plain-text resume (for Word files, save as PDF first).");
    }
    if (typeof pasted === "string" && pasted.trim().length > 50) {
      return NextResponse.json({ resume: await parseResume(client, { text: pasted }) });
    }
    throw new Error("Upload a resume file or paste its text.");
  } catch (err) {
    return errorResponse(err);
  }
}
