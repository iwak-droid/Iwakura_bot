'use strict';

const fs = require('node:fs/promises');

const MAX_BYTES = 2 * 1024 * 1024;
const AUTHOR_LINE = /^(?:\u2014|\u2013|\u2015|--)\s*(.*)$/;
const OPEN = ['"', '\u201C'];
const CLOSE = ['"', '\u201D'];

/** Lepas satu pasang tanda kutip pembungkus; tanda kutip di dalam dipertahankan. */
function unwrapQuote(text) {
  const trimmed = text.trim();
  if (trimmed.length > 1 && OPEN.includes(trimmed[0]) && CLOSE.includes(trimmed.at(-1))) return trimmed.slice(1, -1).trim();
  return trimmed;
}

/**
 * Format: satu atau beberapa baris quote, ditutup baris "—Penulis".
 * Baris kosong diabaikan.
 */
function parseQuotes(content) {
  const quotes = [];
  let buffer = [];
  const push = (author) => {
    const text = unwrapQuote(buffer.join('\n'));
    if (text) quotes.push({ text, author: author || 'Anonim' });
    buffer = [];
  };

  for (const line of String(content).replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const author = AUTHOR_LINE.exec(trimmed);
    if (author) push(author[1].trim());
    else buffer.push(trimmed);
  }
  if (buffer.length) push('');
  return quotes;
}

/** Dibaca ulang setiap dipanggil agar perubahan langsung berlaku. Hanya membaca. */
async function loadQuotes(file) {
  const info = await fs.stat(file);
  if (info.size > MAX_BYTES) throw Object.assign(new Error('file quote terlalu besar'), { code: 'ETOOBIG' });
  return parseQuotes(await fs.readFile(file, 'utf8'));
}

module.exports = { parseQuotes, loadQuotes };
