/** Sharing the result: the phone's share sheet, else copy. */
import { nativeShare } from "./native";

export type ShareResult = "shared" | "copied" | "failed";

interface Nav {
  share?: (data: { text: string }) => Promise<void>;
  clipboard?: { writeText(text: string): Promise<void> };
}

export async function shareResult(text: string, nav: Nav = navigator): Promise<ShareResult> {
  const native = await nativeShare(text);
  if (native) return native;
  if (nav.share) {
    try {
      await nav.share({ text });
      return "shared";
    } catch (e) {
      // the person closed the share sheet: not an error worth copying for
      if ((e as Error)?.name === "AbortError") return "failed";
    }
  }
  return copyText(text, nav);
}

export async function copyText(text: string, nav: Nav = navigator): Promise<ShareResult> {
  try {
    await nav.clipboard?.writeText(text);
    return nav.clipboard ? "copied" : "failed";
  } catch {
    return "failed";
  }
}

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const xUrl = (text: string) =>
  `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;

/** Reddit takes a one-line title and a link, so only the result line is sent. */
export const redditUrl = (text: string, url: string) =>
  `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(
    text.split("\n")[0]!,
  )}`;
