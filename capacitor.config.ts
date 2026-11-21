import type { CapacitorConfig } from "@capacitor/cli";

// The app shows the live site, so web changes reach phones without a new release.
// Native features (clips, sign-in hand-off, notifications) come from Capacitor plugins.
const config: CapacitorConfig = {
  appId: "in.rupantar.app",
  appName: "Rupantar",
  webDir: "mobile/www",
  server: {
    url: "https://rupantar.vercel.app/home/",
    errorPath: "index.html",
    androidScheme: "https",
  },
  android: {
    backgroundColor: "#0d0d11",
  },
};

export default config;
