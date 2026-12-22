/**
 * Cloudflare Web Analytics: cookieless page-view counts (see public/privacy.html).
 * Website only, never in the iPhone app, and only in production builds.
 */
const TOKEN = "d3dc8f3cddb047fa916e8e948e91c852";

export function addAnalytics(doc: Document, isApp: boolean, prod: boolean): void {
  if (!prod || isApp) return;
  const s = doc.createElement("script");
  s.type = "module";
  s.src = "https://static.cloudflareinsights.com/beacon.min.js";
  s.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
  doc.head.appendChild(s);
}
