// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { addAnalytics } from "./analytics";

const beacon = () =>
  document.head.querySelector<HTMLScriptElement>('script[src*="cloudflareinsights"]');

afterEach(() => beacon()?.remove());

describe("addAnalytics", () => {
  it("adds the Cloudflare beacon on the website in production", () => {
    addAnalytics(document, false, true);
    const s = beacon();
    expect(s).not.toBeNull();
    expect(JSON.parse(s!.dataset.cfBeacon!)).toEqual({ token: "d3dc8f3cddb047fa916e8e948e91c852" });
  });

  it("adds nothing in the iPhone app", () => {
    addAnalytics(document, true, true);
    expect(beacon()).toBeNull();
  });

  it("adds nothing in development", () => {
    addAnalytics(document, false, false);
    expect(beacon()).toBeNull();
  });
});
