'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { tempDir, handlerSetup } = require('./helpers');
const { parseQuotes, loadQuotes } = require('../src/lib/quotes');

const FILE = path.join(__dirname, '..', 'quotes', 'quote.txt');

test('format: baris kosong, BOM, CRLF, multi-baris, tanda kutip di dalam', () => {
  const content = '﻿\r\n"satu"\r\n\r\n— A\r\n\r\n“baris 1\nbaris "2" 100% *x*”\n—B\n"tanpa penulis"';
  assert.deepEqual(parseQuotes(content), [
    { text: 'satu', author: 'A' },
    { text: 'baris 1\nbaris "2" 100% *x*', author: 'B' },
    { text: 'tanpa penulis', author: 'Anonim' },
  ]);
  assert.deepEqual(parseQuotes('\n\n— hanya penulis\n'), []);
});

test('quotes/quote.txt bawaan terbaca lengkap', { skip: !fs.existsSync(FILE) && 'quote.txt tidak ada' }, async () => {
  const quotes = await loadQuotes(FILE);
  const authorLines = fs.readFileSync(FILE, 'utf8').split('\n').filter((line) => line.trim().startsWith('—'));
  assert.equal(quotes.length, authorLines.length);
  assert.ok(quotes.every((q) => q.text && q.author));
});

test('.q membaca ulang file setiap dipanggil dan tidak pernah menulisnya', async () => {
  const quotesFile = path.join(tempDir(), 'quote.txt');
  const t = handlerSetup({ overrides: { quotesFile } });
  const ask = async () => {
    await t.run(t.message('.q'));
    t.advance(5000);
    return t.sent.at(-1).content.text;
  };
  assert.match(await ask(), /belum ada/);
  fs.writeFileSync(quotesFile, '"pertama"\n—Satu\n');
  assert.match(await ask(), /“pertama”\n— Satu/);
  fs.writeFileSync(quotesFile, `"${'panjang sekali; "dengan" tanda baca! '.repeat(60)}"\n—Dua\n`);
  const long = await ask();
  assert.match(long, /tanda baca!/);
  assert.match(long, /— Dua/);
  const hash = () => createHash('sha256').update(fs.readFileSync(quotesFile)).digest('hex');
  const before = hash();
  await ask();
  assert.equal(hash(), before);
  fs.writeFileSync(quotesFile, '\n\n');
  assert.match(await ask(), /masih kosong/);
  assert.equal(t.status.errors, 0);
});
