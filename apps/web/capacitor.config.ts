import type { CapacitorConfig } from "@capacitor/cli";

/** The iPhone app wraps the built website (dist). */
const config: CapacitorConfig = {
  appId: "com.fiveasidelink.app",
  appName: "Five-a-Side Link",
  webDir: "dist",
  backgroundColor: "#0f1420",
  ios: {
    contentInset: "never",
    backgroundColor: "#0f1420",
  },
};

export default config;
