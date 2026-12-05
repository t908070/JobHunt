import mammoth from "mammoth";
import { extractLinks, extractTextItems, getDocumentProxy } from "unpdf";
import { PIECE_SEP, RESUME_MIME_TYPES, ResumeParseError, type ResumeMimeType } from "./types";

export type { ResumeText } from "./types";
import type { ResumeText } from "./types";

export async function extractResumeText(bytes: Uint8Array, mimeType: ResumeMimeType): Promise<ResumeText> {
  const text = mimeType === RESUME_MIME_TYPES.pdf ? await fromPdf(bytes) : await fromDocx(bytes);
  if (text.lines.join("").replace(/\s/g, "").length < 20) {
    // A scanned resume: the PDF holds images, not text.
    throw new ResumeParseError("no_text", "The file has no extractable text");
  }
  return text;
}

async function fromPdf(bytes: Uint8Array): Promise<ResumeText> {
  let pdf;
  try {
    // pdf.js takes ownership of the buffer, so give it a copy.
    pdf = await getDocumentProxy(new Uint8Array(bytes));
  } catch {
    throw new ResumeParseError("unreadable", "Could not open the PDF");
  }
  const { items } = await extractTextItems(pdf);
  const { links } = await extractLinks(pdf).catch(() => ({ links: [] as string[][] }));

  const lines: string[] = [];
  for (const page of items) {
    // Group items on the same baseline; PDF y grows upward.
    const rows: { y: number; size: number; items: typeof page }[] = [];
    for (const it of page) {
      if (!it.str.trim()) continue;
      const row = rows.find((r) => Math.abs(r.y - it.y) <= Math.max(2, Math.min(r.size, it.fontSize) * 0.4));
      if (row) row.items.push(it);
      else rows.push({ y: it.y, size: it.fontSize, items: [it] });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) row.items.sort((a, b) => a.x - b.x);
    // Bullets drawn as shapes (common in PDFs from Word, Google Docs or HTML)
    // leave no text, but bulleted lines are indented: mark them with "• ".
    const margin = mode(rows.map((r) => Math.round(r.items[0]!.x)));
    const pageWidth = Math.max(...page.map((it) => it.x + it.width));
    for (const row of rows) {
      const indent = row.items[0]!.x - margin;
      let line = "";
      let end = 0;
      for (const it of row.items) {
        const charW = it.width / Math.max(1, it.str.length) || it.fontSize * 0.5;
        const gap = it.x - end;
        if (line) {
          if (gap > Math.max(charW * 4, 18)) line += PIECE_SEP;
          else if (gap > charW * 0.25 && !line.endsWith(" ") && !it.str.startsWith(" ")) line += " ";
        }
        line += it.str;
        end = it.x + it.width;
      }
      // NFKC turns look-alike compatibility characters (e.g. the radical ⼩) into normal ones.
      line = line.normalize("NFKC").replace(/[ \t]+/g, " ").trim();
      if (indent > 6 && indent < pageWidth * 0.12 && !/^[•·●▪◦‣■\-–*]/.test(line)) line = `• ${line}`;
      lines.push(line);
    }
  }
  // Free pdf.js memory (the bundled types omit destroy()).
  await (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.();
  return { lines: lines.filter(Boolean), links: links.flat(), kind: "pdf" };
}

async function fromDocx(bytes: Uint8Array): Promise<ResumeText> {
  let html: string;
  try {
    // HTML, not raw text: Word bullets are list formatting, which raw text drops.
    ({ value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) }));
  } catch {
    throw new ResumeParseError("unreadable", "Could not read the DOCX file");
  }
  const links = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => decodeHtml(m[1]!));
  const text = html
    .replace(/<li[^>]*>/g, "\n• ")
    .replace(/<\/(p|li|h[1-6]|tr|ul|ol|table)>|<br\s*\/?>/g, "\n")
    .replace(/<\/t[dh]>/g, "\t")
    .replace(/<[^>]+>/g, "");
  const lines = decodeHtml(text)
    .split(/\r?\n/)
    .map((l) => l.normalize("NFKC").replace(/\t+/g, PIECE_SEP).replace(/[ ]+/g, " ").trim())
    .map((l) => l.replace(/^(\|\s*)+|(\s*\|)+$/g, "").trim())
    .filter((l) => l && l !== "•");
  return { lines, links, kind: "docx" };
}

function decodeHtml(s: string) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

/** The most common value: here, the page's left margin. */
function mode(values: number[]): number {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = values[0] ?? 0;
  for (const [v, c] of counts) if (c > (counts.get(best) ?? 0) || (c === counts.get(best) && v < best)) best = v;
  return best;
}
