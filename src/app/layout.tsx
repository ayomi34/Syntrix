import type { Metadata, Viewport } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";

export const metadata: Metadata = {
  title: {
    default: "SYNTRIX — Where Data Meets Discovery.",
    template: "%s · SYNTRIX",
  },
  description:
    "SYNTRIX is Nigeria's data science, AI and research ecosystem: Nigerian datasets, data science competitions, learning, projects and a community of analysts, scientists and researchers.",
  keywords: [
    "Nigeria data science",
    "Nigerian datasets",
    "data science competitions Nigeria",
    "AI Nigeria",
    "machine learning Nigeria",
    "research platform Africa",
    "SYNTRIX",
  ],
  applicationName: "SYNTRIX",
  authors: [{ name: "SYNTRIX" }],
  openGraph: {
    title: "SYNTRIX — Where Data Meets Discovery.",
    description:
      "Nigeria's data science, AI and research ecosystem: datasets, competitions, learning and community.",
    type: "website",
    locale: "en_NG",
    siteName: "SYNTRIX",
  },
};

export const viewport: Viewport = {
  themeColor: "#20BE70",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      {/* The bottom padding clears the fixed mobile tab bar on phones only. */}
      <body className="flex min-h-screen flex-col pb-[68px] lg:pb-0">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        <MobileTabBar />
      </body>
    </html>
  );
}
