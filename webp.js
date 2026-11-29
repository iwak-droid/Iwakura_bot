'use strict';

// Menulis metadata paket stiker (chunk EXIF) langsung ke kontainer WebP,
// tanpa dependency tambahan.
const { randomBytes } = require('node:crypto');
const { UserError } = require('../errors');

const FLAG_EXIF = 0x08;
const FLAG_ALPHA = 0x10;
const EXIF_HEADER = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0, 0, 0, 0, 0x16, 0x00, 0x00, 0x00]);

// Batas jumlah chunk: stiker animasi normal jauh di bawah ini, sedangkan file
// buatan dengan jutaan chunk kosong dapat menghabiskan RAM.
const MAX_CHUNKS = 1000;

const invalid = () => new UserError('File stiker tidak valid.');

function readChunks(buffer) {
  if (buffer.length < 20 || buffer.toString('latin1', 0, 4) !== 'RIFF' || buffer.toString('latin1', 8, 12) !== 'WEBP') throw invalid();
  const chunks = [];
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('latin1', offset, offset + 4);
    const length = buffer.readUInt32LE(offset + 4);
    if (offset + 8 + length > buffer.length || chunks.length >= MAX_CHUNKS) throw invalid();
    chunks.push({ id, data: buffer.subarray(offset + 8, offset + 8 + length) });
    offset += 8 + length + (length % 2);
  }
  return chunks;
}

/** Ukuran kanvas dari chunk gambar sederhana (VP8 atau VP8L). */
function dimensions(chunks) {
  const lossy = chunks.find((c) => c.id === 'VP8 ');
  if (lossy && lossy.data.length >= 10) {
    return { width: lossy.data.readUInt16LE(6) & 0x3fff, height: lossy.data.readUInt16LE(8) & 0x3fff, alpha: false };
  }
  const lossless = chunks.find((c) => c.id === 'VP8L');
  if (lossless && lossless.data.length >= 5) {
    const bits = lossless.data.readUInt32LE(1);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, alpha: Boolean((bits >>> 28) & 1) };
  }
  throw invalid();
}

/** Ukuran kanvas WebP apa pun. */
function readCanvas(buffer) {
  const chunks = readChunks(buffer);
  const extended = chunks.find((c) => c.id === 'VP8X' && c.data.length >= 10);
  if (!extended) return dimensions(chunks);
  return { width: extended.data.readUIntLE(4, 3) + 1, height: extended.data.readUIntLE(7, 3) + 1 };
}

function createVP8X(chunks) {
  const { width, height, alpha } = dimensions(chunks);
  const data = Buffer.alloc(10);
  data[0] = alpha || chunks.some((c) => c.id === 'ALPH') ? FLAG_ALPHA : 0;
  data.writeUIntLE(width - 1, 4, 3);
  data.writeUIntLE(height - 1, 7, 3);
  return { id: 'VP8X', data };
}

function writeContainer(chunks) {
  const parts = chunks.flatMap(({ id, data }) => {
    const head = Buffer.alloc(8);
    head.write(id, 0, 'latin1');
    head.writeUInt32LE(data.length, 4);
    return data.length % 2 ? [head, data, Buffer.alloc(1)] : [head, data];
  });
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}

function setStickerMetadata(buffer, { packName, author }) {
  const json = Buffer.from(
    JSON.stringify({
      'sticker-pack-id': `iwakura-${randomBytes(8).toString('hex')}`,
      'sticker-pack-name': packName,
      'sticker-pack-publisher': author,
      emojis: [''],
    }),
    'utf8',
  );
  const exif = Buffer.concat([EXIF_HEADER, json]);
  exif.writeUInt32LE(json.length, 14);

  const chunks = readChunks(buffer).filter((c) => c.id !== 'EXIF');
  let extended = chunks.find((c) => c.id === 'VP8X');
  if (!extended) {
    extended = createVP8X(chunks);
    chunks.unshift(extended);
  }
  extended.data = Buffer.from(extended.data);
  extended.data[0] |= FLAG_EXIF;
  const xmp = chunks.findIndex((c) => c.id === 'XMP ');
  chunks.splice(xmp < 0 ? chunks.length : xmp, 0, { id: 'EXIF', data: exif });
  return writeContainer(chunks);
}

function readStickerMetadata(buffer) {
  const exif = readChunks(buffer).find((c) => c.id === 'EXIF');
  if (!exif || exif.data.length <= EXIF_HEADER.length) return null;
  try {
    return JSON.parse(exif.data.subarray(EXIF_HEADER.length).toString('utf8'));
  } catch {
    return null;
  }
}

const isAnimated = (buffer) => readChunks(buffer).some((c) => c.id === 'ANIM' || c.id === 'ANMF');

module.exports = { setStickerMetadata, readStickerMetadata, isAnimated, readChunks, readCanvas };
