import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Universal links: a shared fiveasidelink.com link opens the iPhone app when it is
// installed, and the website when it is not. Two halves must agree: the site's
// apple-app-site-association file names the app, and the app's entitlements name the site.
const aasa = JSON.parse(
  readFileSync(
    new URL("../public/.well-known/apple-app-site-association", import.meta.url),
    "utf8",
  ),
) as { applinks: { details: { appIDs: string[]; components: { "/": string }[] }[] } };
const entitlements = readFileSync(
  new URL("../ios/App/App/App.entitlements", import.meta.url),
  "utf8",
);
const headers = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");

describe("universal links", () => {
  it("names the app by Team ID and bundle id", () => {
    const ids = aasa.applinks.details.flatMap((d) => d.appIDs);
    expect(ids).toHaveLength(1);
    expect(ids[0]).toMatch(/^[A-Z0-9]{10}\.com\.fiveasidelink\.app$/);
  });

  it("opens only the game page in the app, not data, api or privacy", () => {
    const paths = aasa.applinks.details.flatMap((d) => d.components.map((c) => c["/"]));
    expect(paths).toEqual(["/", "/index.html"]);
  });

  it("the app claims the site", () => {
    expect(entitlements).toContain("com.apple.developer.associated-domains");
    expect(entitlements).toContain("<string>applinks:fiveasidelink.com</string>");
  });

  it("the site serves the file as JSON", () => {
    expect(headers).toMatch(
      /\/\.well-known\/apple-app-site-association\n\s+Content-Type: application\/json/,
    );
  });
});
