import type { Metadata, Viewport } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: {
    default: "SYNTRIX · Where Data Meets Discovery",
    template: "%s · SYNTRIX",
  },
  description:
    "Nigeria's data science, AI and research platform: attributed datasets, competitions, courses, projects and a professional community.",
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
    title: "SYNTRIX · Where Data Meets Discovery",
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

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = createClient();
  let signedIn = false;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    signedIn = Boolean(user);
  }

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter signedIn={signedIn} />
      </body>
    </html>
  );
}
