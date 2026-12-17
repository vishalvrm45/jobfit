import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ClaudeError } from "./claude";

/** Turn any thrown error into a JSON response with a message the UI can show. */
export function errorResponse(err: unknown): NextResponse {
  if (err instanceof ClaudeError) {
    const status = err.code === "limit" ? 429 : err.code === "timeout" ? 504 : err.code === "failed" ? 502 : 503;
    return NextResponse.json({ error: err.message, code: err.code }, { status });
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json(
      { error: `Invalid request${first ? `: ${first.path.join(".") || "body"} ${first.message}` : ""}` },
      { status: 400 },
    );
  }
  const message = err instanceof Error ? err.message : "Something went wrong.";
  return NextResponse.json({ error: message }, { status: 400 });
}
