// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { APP_STORE, StoreLinks, storeLinks } from "./stores";

afterEach(cleanup);

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/140.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";
const PLAY = "https://play.google.com/store/apps/details?id=com.fiveasidelink.app";
const hrefs = (device: string, play: string | null) => storeLinks(device, play).map((l) => l.href);

describe("storeLinks", () => {
  it("shows only the App Store until the Android app is out, and nothing on Android", () => {
    expect(hrefs(IPHONE, null)).toEqual([APP_STORE]);
    expect(hrefs(MAC, null)).toEqual([APP_STORE]);
    expect(hrefs(ANDROID, null)).toEqual([]);
  });
  it("then shows a phone its own store, and a computer both", () => {
    expect(hrefs(IPHONE, PLAY)).toEqual([APP_STORE]);
    expect(hrefs(ANDROID, PLAY)).toEqual([PLAY]);
    expect(hrefs(MAC, PLAY)).toEqual([APP_STORE, PLAY]);
  });
});

describe("StoreLinks", () => {
  it("links to the store", () => {
    render(<StoreLinks links={storeLinks(IPHONE, null)} />);
    const link = screen.getByRole("link", { name: /Get the iPhone app/ });
    expect(link.getAttribute("href")).toBe(APP_STORE);
  });
  it("shows nothing when there is no store to show", () => {
    const { container } = render(<StoreLinks links={[]} />);
    expect(container.innerHTML).toBe("");
  });
});
