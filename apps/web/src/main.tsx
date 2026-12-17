import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { readAdmin } from "./admin";
import { App } from "./App";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-ext-400.css";
import "@fontsource/inter/latin-ext-500.css";
import "@fontsource/inter/latin-ext-600.css";
import "@fontsource/inter/latin-ext-700.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-ext-600.css";
import "@fontsource/barlow-condensed/latin-ext-700.css";
import "./styles.css";

const admin = readAdmin(location.search, localStorage);

// Wait (briefly) for the fonts so the first screen is drawn in them, not in a
// stand-in font that then jumps to the real one.
const fonts = document.fonts
  ? Promise.all(
      [
        '700 16px "Barlow Condensed"',
        '600 16px "Barlow Condensed"',
        "400 16px Inter",
        "600 16px Inter",
      ].map((f) => document.fonts.load(f)),
    )
  : Promise.resolve();
const shortWait = new Promise((r) => setTimeout(r, 600));

void Promise.race([fonts, shortWait])
  .catch(() => {})
  .then(() =>
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <App admin={admin} />
      </StrictMode>,
    ),
  );

// Saves the game on the device so it plays offline after one visit.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
