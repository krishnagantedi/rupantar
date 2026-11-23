import { NativeBridge } from "@/components/NativeBridge";
import type { Metadata, Viewport } from "next";
import { PrefsProvider } from "@/lib/prefs";
import { SiteFrame } from "@/components/SiteFrame";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rupantar: one video in, a week of content out",
  description:
    "Turn one YouTube video or podcast into Shorts scripts, posts and captions in Telugu, Hindi, Tamil or English. Priced in rupees, pay with UPI.",
  // Pre-launch test build: keep it out of search results
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0d0d11",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <PrefsProvider>
          <NativeBridge />
          {/* A phone-width column in the app and on phones; a website with a sidebar on a computer */}
          <SiteFrame>{children}</SiteFrame>
        </PrefsProvider>
      </body>
    </html>
  );
}
