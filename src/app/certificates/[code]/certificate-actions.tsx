"use client";

import * as React from "react";
import { Download, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Saves a real PDF of the certificate in the browser.
 *
 * The layout is drawn with jsPDF and embeds the same QR code the page shows
 * (generated server-side), so the downloaded file is verifiable on its own.
 */
export function CertificateActions({
  code,
  studentName,
  courseTitle,
  instructorName,
  issuedAt,
  verificationUrl,
  qrDataUrl,
}: {
  code: string;
  studentName: string;
  courseTitle: string;
  instructorName: string | null;
  issuedAt: string;
  verificationUrl: string;
  qrDataUrl: string | null;
}) {
  const [busy, setBusy] = React.useState(false);

  async function download() {
    setBusy(true);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const width = doc.internal.pageSize.getWidth();
      const height = doc.internal.pageSize.getHeight();

      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, width, height, "F");
      doc.setDrawColor(5, 122, 85);
      doc.setLineWidth(2);
      doc.rect(10, 10, width - 20, height - 20);
      doc.setLineWidth(0.4);
      doc.rect(14, 14, width - 28, height - 28);

      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text("SYNTRIX", width / 2, 34, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(5, 122, 85);
      doc.text("WHERE DATA MEETS DISCOVERY", width / 2, 40, { align: "center" });

      doc.setTextColor(100, 116, 139);
      doc.setFontSize(10);
      doc.text("CERTIFICATE OF COMPLETION", width / 2, 58, { align: "center" });

      doc.setTextColor(100, 116, 139);
      doc.setFontSize(11);
      doc.text("This certifies that", width / 2, 70, { align: "center" });

      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(26);
      doc.text(studentName, width / 2, 82, { align: "center" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(100, 116, 139);
      doc.text("has successfully completed", width / 2, 92, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(4, 108, 78);
      const titleLines = doc.splitTextToSize(courseTitle, width - 90);
      doc.text(titleLines, width / 2, 102, { align: "center" });

      if (instructorName) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        doc.text(`Instructor: ${instructorName}`, width / 2, 116, { align: "center" });
      }

      doc.setDrawColor(5, 122, 85);
      doc.setLineWidth(0.3);
      doc.line(40, 128, 120, 128);
      doc.line(width - 120, 128, width - 40, 128);

      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text("Issued", 40, 134);
      doc.text("Verification code", width - 120, 134);

      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(issuedAt, 40, 140);
      doc.setFont("courier", "bold");
      doc.text(code, width - 120, 140);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text("Verify at", 40, 148);
      doc.text(verificationUrl, 40, 153, { maxWidth: 150 });

      if (qrDataUrl) {
        doc.addImage(qrDataUrl, "PNG", width - 58, 138, 32, 32);
        doc.setFontSize(7);
        doc.text("Scan to verify", width - 58, 174);
      }

      doc.save(`SYNTRIX-certificate-${code}.pdf`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button onClick={() => void download()} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {busy ? "Preparing PDF…" : "Download PDF"}
      </Button>
      <Button variant="outline" onClick={() => window.print()}>
        <Printer className="h-4 w-4" />
        Print
      </Button>
    </div>
  );
}
