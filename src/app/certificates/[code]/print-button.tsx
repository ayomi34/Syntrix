"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintCertificateButton() {
  return (
    <Button onClick={() => window.print()} variant="outline" className="print:hidden">
      <Printer className="h-4 w-4" />
      Print / Save as PDF
    </Button>
  );
}
