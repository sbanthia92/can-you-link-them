import { describe, expect, it } from "vitest";
import { copyText, redditUrl, shareResult, whatsappUrl, xUrl } from "./share";

describe("shareResult", () => {
  it("uses the share sheet when there is one", async () => {
    const sent: string[] = [];
    expect(await shareResult("hi", { share: async (d) => void sent.push(d.text) })).toBe("shared");
    expect(sent).toEqual(["hi"]);
  });
  it("copies when there is no share sheet, or it fails", async () => {
    const copied: string[] = [];
    const clipboard = { writeText: async (t: string) => void copied.push(t) };
    expect(await shareResult("a", { clipboard })).toBe("copied");
    const broken = async () => {
      throw new Error("no");
    };
    expect(await shareResult("b", { share: broken, clipboard })).toBe("copied");
    expect(copied).toEqual(["a", "b"]);
  });
  it("does nothing when the person closes the share sheet", async () => {
    const abort = async () => {
      throw Object.assign(new Error("x"), { name: "AbortError" });
    };
    expect(await shareResult("c", { share: abort })).toBe("failed");
  });
});

describe("copyText", () => {
  it("fails without a clipboard", async () => expect(await copyText("x", {})).toBe("failed"));
});

describe("share links", () => {
  it("encode the text", () => {
    expect(whatsappUrl("a b")).toBe("https://wa.me/?text=a%20b");
    expect(xUrl("#1")).toBe("https://twitter.com/intent/tweet?text=%231");
  });
});

describe("redditUrl", () => {
  it("sends the first line as the title, and the link", () => {
    expect(redditUrl("Five-a-Side Link · Jan 1 ⭐\n🔵🔵", "https://a.b/")).toBe(
      "https://www.reddit.com/submit?url=https%3A%2F%2Fa.b%2F&title=Five-a-Side%20Link%20%C2%B7%20Jan%201%20%E2%AD%90",
    );
  });
});
