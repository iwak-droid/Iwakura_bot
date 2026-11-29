'use strict';

// Ubah file lokal menjadi konten stiker. WebP yang sudah memenuhi batas
// dikirim langsung (termasuk WebP animasi, yang tidak bisa dibaca ulang ffmpeg).
const fs = require('node:fs');
const path = require('node:path');
const { stickerMessage, MAX_STICKER_BYTES } = require('../../src/lib/media/sticker');
const { sniffFile } = require('../../src/lib/media/sniff');
const { isAnimated, readCanvas } = require('../../src/lib/media/webp');
const { UserError } = require('../../src/lib/errors');

const MAX_STATIC_BYTES = 100 * 1024;
const MAX_LOCAL_BYTES = 20 * 1024 * 1024;

async function localSticker(file, { dir, signal, ffmpeg, tools, metadata }) {
  const info = fs.statSync(file);
  if (info.size > MAX_LOCAL_BYTES) throw new UserError(`File ${path.basename(file)} terlalu besar.`);
  const type = sniffFile(file);
  if (type?.demuxer === 'webp_pipe') {
    const buffer = fs.readFileSync(file);
    const { width, height } = readCanvas(buffer);
    const animated = isAnimated(buffer);
    const limit = animated ? MAX_STICKER_BYTES : MAX_STATIC_BYTES;
    if (width === 512 && height === 512 && buffer.length <= limit) return stickerMessage(buffer, metadata);
    // WebP statis yang belum sesuai dikodekan ulang; yang animasi tidak bisa.
    if (animated) throw new UserError(`${path.basename(file)}: stiker animasi harus 512x512 dan maksimal 1 MB.`);
  }
  await tools.require(['ffmpeg']);
  // Salin dengan nama aman di folder kerja.
  const copy = path.join(dir, `item${path.extname(file).toLowerCase()}`);
  fs.copyFileSync(file, copy);
  const moving = type?.kind === 'video';
  const output = moving
    ? await ffmpeg.stickerFromVideo(copy, dir, { signal })
    : await ffmpeg.stickerFromImage(copy, dir, { signal });
  return stickerMessage(output, metadata);
}

module.exports = { internal: true, localSticker };
