"use client";
import { KEYS, read } from "./storage";

export class ApiError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

function headers(extra?: HeadersInit): HeadersInit {
  const key = read<string>(KEYS.apiKey, "");
  return { ...(key ? { "x-anthropic-key": key } : {}), ...extra };
}

async function handle<T>(res: Response): Promise<T> {
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new ApiError(`Server error (${res.status}). If you're on a hosting free tier, the request may have timed out.`);
  }
  if (!res.ok) {
    const d = data as { error?: string; code?: string };
    throw new ApiError(d.error ?? `Request failed (${res.status})`, d.code);
  }
  return data as T;
}

export async function getJson<T>(url: string): Promise<T> {
  return handle<T>(await fetch(url, { headers: headers() }));
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  return handle<T>(
    await fetch(url, {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    }),
  );
}

export async function postForm<T>(url: string, form: FormData): Promise<T> {
  return handle<T>(await fetch(url, { method: "POST", headers: headers(), body: form }));
}
