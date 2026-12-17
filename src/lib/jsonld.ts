/**
 * Most career pages (including many that block scraping of their HTML layout)
 * embed a schema.org JobPosting as JSON-LD for Google Jobs. Read that first.
 */
import { decodeEntities, htmlToText } from "./text";
import type { Job } from "./types";

type Json = Record<string, unknown>;

function asArray<T>(v: T | T[] | undefined | null): T[] {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

function str(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (v && typeof v === "object" && "name" in v) return str((v as Json).name);
  return "";
}

function findPostings(node: unknown, out: Json[]) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach((n) => findPostings(n, out));
  const obj = node as Json;
  const types = asArray(obj["@type"] as string | string[]);
  if (types.includes("JobPosting")) out.push(obj);
  if (obj["@graph"]) findPostings(obj["@graph"], out);
}

function formatLocation(loc: unknown): string {
  return asArray(loc as Json | Json[])
    .map((l) => {
      const addr = (l?.address ?? l) as Json;
      if (typeof addr === "string") return addr;
      return [addr?.addressLocality, addr?.addressRegion, str(addr?.addressCountry)]
        .filter((x) => typeof x === "string" && x)
        .join(", ");
    })
    .filter(Boolean)
    .join(" / ");
}

function formatSalary(s: unknown): string | undefined {
  const o = s as Json | undefined;
  if (!o || typeof o !== "object") return undefined;
  const v = o.value as Json | number | undefined;
  const cur = typeof o.currency === "string" ? `${o.currency} ` : "";
  if (typeof v === "number") return `${cur}${v.toLocaleString("en-US")}`;
  if (v && typeof v === "object") {
    const min = v.minValue as number | undefined;
    const max = v.maxValue as number | undefined;
    const unit = typeof v.unitText === "string" ? ` / ${v.unitText.toLowerCase()}` : "";
    if (min && max) return `${cur}${min.toLocaleString("en-US")} – ${max.toLocaleString("en-US")}${unit}`;
    if (min || max || v.value) return `${cur}${Number(min ?? max ?? v.value).toLocaleString("en-US")}${unit}`;
  }
  return undefined;
}

export function extractJobPosting(html: string, pageUrl: string): Job | null {
  const scripts = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  const postings: Json[] = [];
  for (const m of scripts) {
    try {
      findPostings(JSON.parse(m[1].trim()), postings);
    } catch {
      // Some sites ship invalid JSON-LD; try once more with entities decoded.
      try {
        findPostings(JSON.parse(decodeEntities(m[1].trim())), postings);
      } catch {
        /* ignore */
      }
    }
  }
  const p = postings[0];
  if (!p) return null;

  const title = htmlToText(str(p.title));
  const description = htmlToText(str(p.description));
  if (!title || !description) return null;

  const location = formatLocation(p.jobLocation);
  const remote =
    str(p.jobLocationType).toUpperCase() === "TELECOMMUTE" || /remote/i.test(`${location} ${title}`);
  const url = str(p.url) || pageUrl;

  return {
    id: `link:${url}`,
    source: new URL(pageUrl).hostname.replace(/^www\./, ""),
    title,
    company: htmlToText(str(p.hiringOrganization)),
    location: location || (remote ? "Remote" : ""),
    remote,
    url,
    description,
    tags: asArray(p.employmentType as string | string[]).map(String),
    postedAt: str(p.datePosted) || undefined,
    salary: formatSalary(p.baseSalary),
  };
}

/** Visible text of a whole page, for the Claude fallback when there's no JSON-LD. */
export function pageText(html: string): { title: string; text: string } {
  const title = htmlToText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  const cleaned = body.replace(/<(nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ");
  return { title, text: htmlToText(cleaned) };
}
