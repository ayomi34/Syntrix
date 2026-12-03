"use client";

import * as React from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Copies a link to the profile. Falls back to the native share sheet on
 * phones, where that is available, and silently falls back to selecting the
 * link when the clipboard API is blocked (older browsers, insecure origins).
 */
export function ShareProfileButton({
  username,
  className,
}: {
  username: string;
  className?: string;
}) {
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function share() {
    const url =
      typeof window === "undefined"
        ? `/people/${username}`
        : `${window.location.origin}/people/${username}`;

    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await (navigator as Navigator & {
          share: (data: { title: string; url: string }) => Promise<void>;
        }).share({ title: `SYNTRIX profile: @${username}`, url });
        return;
      } catch {
        // The user dismissed the share sheet — fall through to copying.
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard blocked — surface the URL so it can still be copied manually.
      window.prompt("Copy this profile link:", url);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={share}
      aria-label={copied ? "Profile link copied" : "Share this profile"}
      className={cn("flex-1 md:flex-none", className)}
    >
      {copied ? (
        <>
          <Check className="h-4 w-4 text-emerald-600" />
          Copied
        </>
      ) : (
        <>
          <Share2 className="h-4 w-4" />
          Share
        </>
      )}
    </Button>
  );
}
