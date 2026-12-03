/**
 * The parts of an .xlsx workbook, independent of how they are packaged.
 *
 * Both the server (which compresses) and the browser (which stores) use
 * these parts, so the two produce identical workbooks.
 */

export type XlsxRow = Record<string, string | number | boolean | null>;

export type XlsxTable = {
  headers: string[];
  rows: XlsxRow[];
};

export type ZipPart = { name: string; data: Uint8Array };

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}

function columnName(index: number): string {
  let name = "";
  let n = index + 1;
  while (n > 0) {
    const remainder = (n - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

/** Build the five XML parts that make up a single-sheet workbook. */
export function xlsxParts(table: XlsxTable): ZipPart[] {
  const encoder = new TextEncoder();
  const rowsXml: string[] = [];

  table.headers.forEach((header, index) => {
    rowsXml.push(
      `<row r="1"><c r="${columnName(index)}1" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(
        String(header)
      )}</t></is></c></row>`
    );
  });

  table.rows.forEach((row, rowIndex) => {
    const cells = table.headers.map((header, columnIndex) => {
      const reference = `${columnName(columnIndex)}${rowIndex + 2}`;
      const value = row[header];
      if (value === null || value === undefined || value === "") {
        return `<c r="${reference}"/>`;
      }
      if (typeof value === "number" && Number.isFinite(value)) {
        return `<c r="${reference}"><v>${value}</v></c>`;
      }
      if (typeof value === "boolean") {
        return `<c r="${reference}" t="inlineStr"><is><t>${value ? "TRUE" : "FALSE"}</t></is></c>`;
      }
      return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(
        String(value)
      )}</t></is></c>`;
    });
    rowsXml.push(`<row r="${rowIndex + 2}">${cells.join("")}</row>`);
  });

  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml.join(
    ""
  )}</sheetData></worksheet>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;

  return [
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    { name: "_rels/.rels", data: encoder.encode(rootRels) },
    { name: "xl/workbook.xml", data: encoder.encode(workbook) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRels) },
    { name: "xl/worksheets/sheet1.xml", data: encoder.encode(sheet) },
  ];
}
