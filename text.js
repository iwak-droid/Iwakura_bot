'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { UserError } = require('../errors');

/** Buang karakter kontrol dan emoji (font bawaan tidak bisa menggambarnya). */
function sanitize(text) {
  return String(text)
    .replace(/\p{Extended_Pictographic}|[\u200B-\u200F\u2028-\u202E\u2066-\u2069\uFE0F\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/[\u0000-\u0008\u000E-\u001F\u007F]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

/** Pembungkus baris per kata; kata yang terlalu panjang dipotong. */
function wrap(text, width) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    let line = '';
    for (let word of paragraph.split(' ').filter(Boolean)) {
      while ([...word].length > width) {
        if (line) lines.push(line);
        line = '';
        lines.push([...word].slice(0, width).join(''));
        word = [...word].slice(width).join('');
      }
      if (!word) continue;
      if (line && [...line].length + 1 + [...word].length > width) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** Kotak yang melingkupi piksel gelap pada gambar abu-abu. */
function boundingBox(pixels, width, height, threshold = 200) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[y * width + x] >= threshold) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/**
 * Siapkan font di folder kerja. Filter ffmpeg lalu hanya memakai nama file
 * relatif, sehingga tidak ada teks pengguna maupun path di dalam filter.
 */
function useFont(tools, dir, kind = 'regular') {
  const mono = kind === 'mono' ? tools.findFont('mono') : null;
  const source = mono || tools.findFont('regular');
  if (!source) throw new UserError(`Font tidak ditemukan. ${tools.hint('font')}`);
  fs.copyFileSync(source, path.join(dir, 'font.ttf'));
  return { mono: Boolean(mono) };
}

module.exports = { sanitize, wrap, boundingBox, useFont };
