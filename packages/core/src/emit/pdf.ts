/*
 * PDF table emitter.
 *
 * Ported from an earlier in-house pdf-table.js, which solved the hard parts: real Helvetica glyph-advance widths so columns are measured
 * rather than guessed, pagination with a repeated header band, and a PDF 1.4
 * writer that embeds no fonts. A 250 row table is ~64KB; jsPDF would pull in a
 * far larger runtime for the same job.
 *
 * Changed on port: unmappable characters are reported rather than silently
 * replaced, so a surface can warn the user before handing back a file with
 * question marks in it.
 *
 * Text is WinAnsi (latin-1). Western European accents are fine; CJK, Cyrillic,
 * Greek, Hebrew and Arabic are not representable without embedding a font.
 */

import type { Table } from '../table.js';

const W_REG: number[] = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD: number[] = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

const PAGES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
};

const TRANSLIT: Record<string, string> = {
  '‘': "'", '’': "'", '“': '"', '”': '"',
  '–': '-', '—': '-', '…': '...', ' ': ' ',
  '•': '-', '‹': '<', '›': '>', '€': 'EUR',
  '™': 'TM', '−': '-',
};

export interface PdfEmitOptions {
  title?: string;
  orientation?: 'portrait' | 'landscape';
  pageSize?: 'a4' | 'letter' | 'legal';
  fontSize?: number;
  margin?: number;
}

function toWinAnsi(value: unknown, lost?: Set<string>): string {
  let out = '';
  for (const ch of String(value == null ? '' : value)) {
    const mapped = TRANSLIT[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    if (ch.codePointAt(0)! <= 0xff) {
      out += ch;
    } else {
      out += '?';
      lost?.add(ch);
    }
  }
  return out;
}

export function unmappableCharacters(table: Table): string[] {
  const lost = new Set<string>();
  table.headers.forEach((header) => toWinAnsi(header, lost));
  table.rows.forEach((row) => row.forEach((cell) => toWinAnsi(cell, lost)));
  return [...lost];
}

function textWidth(str: string, size: number, bold: boolean): number {
  const widths = bold ? W_BOLD : W_REG;
  let total = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    total += code >= 32 && code <= 126 ? widths[code - 32]! : 556;
  }
  return (total * size) / 1000;
}

function truncate(str: string, maxWidth: number, size: number, bold: boolean): string {
  if (textWidth(str, size, bold) <= maxWidth) return str;
  const ellipsis = '...';
  const ellipsisWidth = textWidth(ellipsis, size, bold);
  let out = '';
  for (const ch of str) {
    if (textWidth(out + ch, size, bold) + ellipsisWidth > maxWidth) break;
    out += ch;
  }
  return out + ellipsis;
}

const escape = (s: string): string =>
  s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

export function toPdf(table: Table, options: PdfEmitOptions = {}): Uint8Array {
  const header = table.headers.map((cell) => toWinAnsi(cell));
  const rows = table.rows.map((row) => row.map((cell) => toWinAnsi(cell)));
  const title = options.title ? toWinAnsi(options.title) : '';
  const fontSize = options.fontSize ?? 9;
  const margin = options.margin ?? 36;

  let [pw, ph] = PAGES[options.pageSize ?? 'a4'] ?? PAGES.a4!;
  if (options.orientation === 'landscape') [pw, ph] = [ph, pw];

  const cols = Math.max(header.length, ...rows.map((r) => r.length), 1);
  const usable = pw - margin * 2;
  const pad = 4;
  const rowH = fontSize * 1.6;

  const natural: number[] = [];
  for (let c = 0; c < cols; c++) {
    let w = header[c] ? textWidth(header[c]!, fontSize, true) : 0;
    const sample = Math.min(rows.length, 400);
    for (let r = 0; r < sample; r++) w = Math.max(w, textWidth(rows[r]![c] ?? '', fontSize, false));
    natural.push(Math.min(w + pad * 2, usable * 0.5));
  }
  const totalNatural = natural.reduce((a, b) => a + b, 0) || 1;
  const widths = natural.map((w) => Math.max((w * usable) / totalNatural, 18));

  const titleH = title ? fontSize * 2.4 : 0;
  const top = ph - margin;
  const bodyTop = top - titleH;
  const bottom = margin + fontSize * 1.8;
  const perPage = Math.max(1, Math.floor((bodyTop - bottom - rowH) / rowH));
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));

  const streams: string[] = [];
  for (let p = 0; p < pageCount; p++) {
    const slice = rows.slice(p * perPage, (p + 1) * perPage);
    const s: string[] = [];
    let y = top;

    if (title) {
      s.push(
        `BT /F2 ${(fontSize + 4).toFixed(2)} Tf ${margin.toFixed(2)} ${(y - fontSize - 2).toFixed(2)} Td (${escape(title)}) Tj ET`,
      );
      y -= titleH;
    }

    s.push(`0.91 0.93 0.95 rg ${margin.toFixed(2)} ${(y - rowH).toFixed(2)} ${usable.toFixed(2)} ${rowH.toFixed(2)} re f`);
    s.push('0 0 0 rg');

    let x = margin;
    for (let c = 0; c < cols; c++) {
      const t = truncate(header[c] ?? '', widths[c]! - pad * 2, fontSize, true);
      s.push(`BT /F2 ${fontSize.toFixed(2)} Tf ${(x + pad).toFixed(2)} ${(y - rowH + fontSize * 0.45).toFixed(2)} Td (${escape(t)}) Tj ET`);
      x += widths[c]!;
    }
    y -= rowH;

    for (const row of slice) {
      x = margin;
      for (let c = 0; c < cols; c++) {
        const t = truncate(row[c] ?? '', widths[c]! - pad * 2, fontSize, false);
        if (t) {
          s.push(`BT /F1 ${fontSize.toFixed(2)} Tf ${(x + pad).toFixed(2)} ${(y - rowH + fontSize * 0.45).toFixed(2)} Td (${escape(t)}) Tj ET`);
        }
        x += widths[c]!;
      }
      y -= rowH;
    }

    const gridTop = top - titleH;
    const gridBottom = y;
    s.push('0.80 0.82 0.85 RG 0.5 w');
    let gx = margin;
    for (let c = 0; c <= cols; c++) {
      s.push(`${gx.toFixed(2)} ${gridTop.toFixed(2)} m ${gx.toFixed(2)} ${gridBottom.toFixed(2)} l S`);
      if (c < cols) gx += widths[c]!;
    }
    for (let r = 0; r <= slice.length + 1; r++) {
      const ly = gridTop - r * rowH;
      if (ly < gridBottom - 0.01) break;
      s.push(`${margin.toFixed(2)} ${ly.toFixed(2)} m ${(margin + usable).toFixed(2)} ${ly.toFixed(2)} l S`);
    }

    const foot = `Page ${p + 1} of ${pageCount}`;
    s.push(
      `0.45 0.45 0.45 rg BT /F1 8 Tf ${(pw - margin - textWidth(foot, 8, false)).toFixed(2)} ${(margin - 2).toFixed(2)} Td (${escape(foot)}) Tj ET`,
    );

    streams.push(s.join('\n'));
  }

  const objs: (string | null)[] = [];
  const add = (body: string | null): number => {
    objs.push(body);
    return objs.length;
  };

  const catalogId = add(null);
  const pagesId = add(null);
  const fontReg = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pageIds: number[] = [];
  for (const stream of streams) {
    const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    pageIds.push(
      add(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] ` +
          `/Resources << /Font << /F1 ${fontReg} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentId} 0 R >>`,
      ),
    );
  }

  objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
