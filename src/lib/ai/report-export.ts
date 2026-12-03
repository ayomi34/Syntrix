/**
 * Report export formats.
 *
 * Markdown and DOCX are produced on the server from the stored report; PDF is
 * rendered in the browser from the same content. No format invents sections.
 */

import { buildStoredZip } from "@/lib/zip";
import type { ZipPart } from "@/lib/xlsx-core";
import type { AiReport } from "@/lib/types";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function reportToMarkdown(report: Pick<AiReport, "title" | "summary" | "sections" | "updated_at">): string {
  const lines = [`# ${report.title}`, ""];
  if (report.summary) {
    lines.push(`> ${report.summary.replace(/\n/g, "\n> ")}`, "");
  }
  for (const section of report.sections) {
    lines.push(`## ${section.heading}`, "", section.body.trim(), "");
  }
  lines.push("---", `Generated from computed analysis in SYNTRIX AI Lab on ${new Date(report.updated_at).toUTCString()}.`);
  return lines.join("\n");
}

function paragraph(text: string, style?: string): string {
  const props = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : "";
  return `<w:p>${props}<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

export function reportToDocx(report: Pick<AiReport, "title" | "summary" | "sections" | "updated_at">): Buffer {
  const body: string[] = [paragraph(report.title, "Title")];
  if (report.summary) {
    body.push(paragraph("Executive summary", "Heading1"));
    for (const line of report.summary.split(/\n+/)) body.push(paragraph(line));
  }
  for (const section of report.sections) {
    body.push(paragraph(section.heading, "Heading1"));
    for (const line of section.body.split(/\n+/)) {
      if (line.trim()) body.push(paragraph(line.trim()));
    }
  }
  body.push(paragraph(`Generated from computed analysis in SYNTRIX AI Lab on ${new Date(report.updated_at).toUTCString()}.`));

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="22"/></w:rPr></w:style>
</w:styles>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const encoder = new TextEncoder();
  const parts: ZipPart[] = [
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    { name: "_rels/.rels", data: encoder.encode(rels) },
    { name: "word/document.xml", data: encoder.encode(documentXml) },
    { name: "word/styles.xml", data: encoder.encode(stylesXml) },
    { name: "word/_rels/document.xml.rels", data: encoder.encode(documentRels) },
  ];

  return Buffer.from(buildStoredZip(parts));
}
