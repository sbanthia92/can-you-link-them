/** Which files the service worker saves on install, so the game plays offline. */

/** Every built file the page needs, plus the page, manifest and today's data. */
export function precacheList(bundleFiles: string[], packFile: string): string[] {
  const keep = bundleFiles.filter(
    (f) => /\.(js|css|woff2|png|svg)$/.test(f) && !f.endsWith(".map") && f !== "sw.js",
  );
  const fixed = [
    "./",
    "./index.html",
    "./manifest.webmanifest",
    "./icons/icon-192.png",
    "./icons/apple-touch-icon.png",
    "./icons/favicon-32.png",
    "./data/latest.json",
    "./data/puzzles.json",
    "./data/numbers.json",
    `./data/${packFile}`,
  ];
  return [...fixed, ...keep.sort().map((f) => `./${f}`)];
}

/** The service worker source with the build id and file list filled in. */
export function fillServiceWorker(template: string, build: string, files: string[]): string {
  if (!template.includes("__BUILD__") || !template.includes("/* PRECACHE */ []"))
    throw new Error("sw.js template is missing __BUILD__ or /* PRECACHE */ []");
  return template
    .replace("__BUILD__", build)
    .replace("/* PRECACHE */ []", JSON.stringify(files, null, 2));
}
