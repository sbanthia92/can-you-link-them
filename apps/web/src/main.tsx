import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { readAdmin } from "./admin";
import { addAnalytics } from "./analytics";
import { goBack } from "./back";
import { isApp } from "./native";
import { App } from "./App";
import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/space-grotesk/latin-500.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/space-grotesk/latin-ext-400.css";
import "@fontsource/space-grotesk/latin-ext-500.css";
import "@fontsource/space-grotesk/latin-ext-600.css";
import "@fontsource/space-grotesk/latin-ext-700.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "./styles.css";

const admin = readAdmin(location.search, localStorage);

// Wait (briefly) for the fonts so the first screen is drawn in them, not in a
// stand-in font that then jumps to the real one.
const fonts = document.fonts
  ? Promise.all(
      [
        '400 16px "Space Grotesk"',
        '600 16px "Space Grotesk"',
        '700 16px "Space Grotesk"',
        '500 11px "JetBrains Mono"',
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

// Android's back button calls this (MainActivity.java).
if (isApp()) Object.assign(window, { fslBack: () => goBack(document) });

// Website: saves the game on the device so it plays offline after one visit.
// The apps ship with every file, and an old saved copy would hide an update.
if (import.meta.env.PROD && !isApp() && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

addAnalytics(document, isApp(), import.meta.env.PROD);
