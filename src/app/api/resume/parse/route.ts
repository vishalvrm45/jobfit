import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { errorResponse } from "@/lib/api";
import { parseResume } from "@/lib/claude";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_BYTES = 10 * 1024 * 1024;

async function pdfText(buf: Buffer): Promise<string> {
  const doc = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(doc, { mergePages: true });
  return text;
}

/** Accepts multipart form data with either a `file` (PDF/TXT/MD) or `text` field. */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    const pasted = form.get("text");

    let text = "";
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_BYTES) throw new Error("File is larger than 10 MB.");
      const buf = Buffer.from(await file.arrayBuffer());
      if (file.type === "application/pdf" || buf.subarray(0, 5).toString() === "%PDF-") {
        text = await pdfText(buf);
        if (text.trim().length < 50) {
          throw new Error("This PDF has no selectable text (it may be a scanned image). Paste your resume text instead.");
        }
      } else if (/\.(txt|md)$/i.test(file.name) || file.type.startsWith("text/")) {
        text = buf.toString("utf8");
      } else {
        throw new Error("Upload a PDF or plain-text resume (for Word files, save as PDF first).");
      }
    } else if (typeof pasted === "string") {
      text = pasted;
    }
    if (text.trim().length < 50) throw new Error("Upload a resume file or paste its text.");

    return NextResponse.json({ resume: await parseResume(text) });
  } catch (err) {
    return errorResponse(err);
  }
}
