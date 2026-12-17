import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { MissingKeyError } from "./claude";

/** Turn any thrown error into a JSON response with a message the UI can show. */
export function errorResponse(err: unknown): NextResponse {
  if (err instanceof MissingKeyError) {
    return NextResponse.json({ error: err.message, code: "missing_key" }, { status: 401 });
  }
  if (err instanceof Anthropic.AuthenticationError) {
    return NextResponse.json(
      { error: "Your Anthropic API key was rejected. Check it on the Profile page.", code: "bad_key" },
      { status: 401 },
    );
  }
  if (err instanceof Anthropic.RateLimitError) {
    return NextResponse.json({ error: "Rate limited by the Anthropic API. Wait a minute and retry." }, { status: 429 });
  }
  if (err instanceof Anthropic.BadRequestError && /credit balance/i.test(err.message)) {
    return NextResponse.json(
      {
        error:
          "Your Anthropic account has no API credits left. Add credits at console.anthropic.com → Settings → Billing (for the organization this key belongs to), then try again.",
        code: "no_credits",
      },
      { status: 402 },
    );
  }
  if (err instanceof Anthropic.BadRequestError) {
    return NextResponse.json({ error: `Anthropic API rejected the request: ${err.message}` }, { status: 400 });
  }
  if (err instanceof Anthropic.APIError) {
    return NextResponse.json({ error: `Anthropic API error (${err.status ?? "network"}). Try again.` }, { status: 502 });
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
