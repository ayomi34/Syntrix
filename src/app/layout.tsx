import type { Metadata, Viewport } from "next";
import "@fontsource/poppins/300.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";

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
  themeColor: "#10B981",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
