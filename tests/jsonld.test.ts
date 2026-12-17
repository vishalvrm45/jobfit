import { describe, expect, it } from "vitest";
import { extractJobPosting } from "@/lib/jsonld";

const page = (ld: unknown) =>
  `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`;

describe("extractJobPosting", () => {
  it("reads a schema.org JobPosting", () => {
    const job = extractJobPosting(
      page({
        "@context": "https://schema.org",
        "@type": "JobPosting",
        title: "Senior Flutter Engineer",
        description: "<p>Build our app.</p><ul><li>Dart</li></ul>",
        hiringOrganization: { "@type": "Organization", name: "Acme" },
        jobLocation: { "@type": "Place", address: { addressLocality: "Bengaluru", addressCountry: "IN" } },
        datePosted: "2026-12-01",
        baseSalary: { currency: "INR", value: { minValue: 3000000, maxValue: 4500000, unitText: "YEAR" } },
      }),
      "https://careers.acme.com/jobs/1",
    );
    expect(job).toMatchObject({
      title: "Senior Flutter Engineer",
      company: "Acme",
      location: "Bengaluru, IN",
      remote: false,
      source: "careers.acme.com",
      salary: "INR 3,000,000 – 4,500,000 / year",
    });
    expect(job?.description).toContain("• Dart");
  });

  it("finds postings inside @graph and detects remote", () => {
    const job = extractJobPosting(
      page({ "@graph": [{ "@type": "WebPage" }, { "@type": "JobPosting", title: "Dev", description: "x", jobLocationType: "TELECOMMUTE" }] }),
      "https://example.com/a",
    );
    expect(job?.remote).toBe(true);
  });

  it("returns null without a posting", () => {
    expect(extractJobPosting("<html></html>", "https://example.com")).toBeNull();
  });
});
