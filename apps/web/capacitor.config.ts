import type { CapacitorConfig } from "@capacitor/cli";

/** The iPhone and Android apps wrap the built website (dist). */
const config: CapacitorConfig = {
  appId: "com.fiveasidelink.app",
  appName: "Five-a-Side Link",
  webDir: "dist",
  backgroundColor: "#0b1530",
  ios: {
    contentInset: "never",
    backgroundColor: "#0b1530",
  },
  android: {
    // Capacitor's newer bridge sends the first answer after a page load to the page
    // before it, so coming back from the privacy page the game never got its saved data.
    useLegacyBridge: true,
  },
  plugins: {
    // Both are read on Android only.
    SystemBars: { initialViewportFitValueHint: "cover" },
    LocalNotifications: { smallIcon: "ic_stat_link", iconColor: "#ff8a3d" },
  },
};

export default config;
