/**
 * Deep links that open the same search on job sites that don't allow automated
 * access (LinkedIn, Naukri, Hirist, Indeed). The user browses them normally and
 * sends interesting jobs back with the "Send to JobFit" bookmark.
 */
export interface ExternalLink {
  name: string;
  url: string;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function externalSearchLinks(q: string, location = "", remote = false): ExternalLink[] {
  const query = q.trim();
  if (!query) return [];
  const loc = location.trim();
  const isRemote = remote || /^remote$/i.test(loc);
  const place = isRemote ? "" : loc;

  const linkedin = new URL("https://www.linkedin.com/jobs/search/");
  linkedin.searchParams.set("keywords", query);
  if (place) linkedin.searchParams.set("location", place);
  if (isRemote) linkedin.searchParams.set("f_WT", "2");

  const naukriPath = `${slug(query)}-jobs${place ? `-in-${slug(place)}` : ""}`;
  const naukri = new URL(`https://www.naukri.com/${naukriPath}`);
  naukri.searchParams.set("k", query);
  if (place) naukri.searchParams.set("l", place);
  if (isRemote) naukri.searchParams.set("wfhType", "2");

  const hirist = `https://www.hirist.com/search/${slug(`${query}${place ? ` ${place}` : ""}`)}`;

  const indeed = new URL("https://in.indeed.com/jobs");
  indeed.searchParams.set("q", query);
  indeed.searchParams.set("l", isRemote ? "Remote" : place);

  return [
    { name: "LinkedIn", url: linkedin.toString() },
    { name: "Naukri", url: naukri.toString() },
    { name: "Hirist", url: hirist },
    { name: "Indeed", url: indeed.toString() },
  ];
}

/**
 * Bookmarklet source. Runs on the job page the user is viewing:
 * sends schema.org JobPosting JSON if the page has it, otherwise the selected
 * text or the page's visible text, to `${origin}/capture` in a new tab.
 */
export function bookmarkletCode(origin: string): string {
  const js = `(()=>{try{const ld=[...document.querySelectorAll('script[type="application/ld+json"]')].map(s=>s.textContent||'').find(t=>/JobPosting/.test(t))||'';const sel=String(getSelection()||'');const txt=ld?'':(sel.length>200?sel:document.body.innerText).slice(0,60000);const d={u:location.href,t:document.title,ld:ld.slice(0,200000),txt};window.open(${JSON.stringify(origin + "/capture")}+'#'+encodeURIComponent(JSON.stringify(d)),'_blank')}catch(e){alert('Send to JobFit failed: '+e)}})()`;
  return `javascript:${js}`;
}
