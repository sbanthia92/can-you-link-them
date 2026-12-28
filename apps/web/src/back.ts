/**
 * Android's back button: closes what is on top, one step at a time. Returns
 * false on the front page with nothing open, where the app goes to the background.
 */
export function goBack(doc: Document): boolean {
  const click = (selector: string) => {
    const el = doc.querySelector<HTMLElement>(selector);
    el?.click();
    return !!el;
  };
  // The yellow or red card has one button and no Escape.
  if (click(".ref-card ~ .btn")) return true;
  if (click('.search-page [aria-label="Close search"]')) return true;
  // Pop-ups and sheets shut on Escape.
  if (doc.querySelector(".overlay")) {
    doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return true;
  }
  // About and the release log, then the pitch.
  return click(".page .back") || click('.game-top [aria-label="Back"]');
}
