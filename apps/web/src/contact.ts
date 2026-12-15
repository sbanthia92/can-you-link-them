/** Contact and "Report a problem": a pre-filled email, no form service or keys. */
export const CONTACT_EMAIL = "hello@fiveasidelink.com";

export interface ReportInfo {
  /** The puzzle's date, e.g. "2026-12-15". */
  puzzle: string;
  /** Names in the player's chain so far, start to end (empty slots left out). */
  chain: string[];
  /** navigator.userAgent, so we know the device and browser. */
  device: string;
  /** Data pack version the game is using. */
  dataVersion?: number;
}

/** A mailto: link with the puzzle, chain and device filled in for the player. */
export function reportLink(info: ReportInfo): string {
  const lines = ["What went wrong?", "", "", "---", `Puzzle: ${info.puzzle}`];
  lines.push(`Chain: ${info.chain.join(" > ") || "(empty)"}`);
  if (info.dataVersion !== undefined) lines.push(`Data: pack ${info.dataVersion}`);
  lines.push(`Device: ${info.device}`);
  const body = lines.join("\n");
  const subject = `Problem report: puzzle ${info.puzzle}`;
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** A plain contact email link. */
export function contactLink(): string {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Five-a-Side Link")}`;
}
