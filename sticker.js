'use strict';

const fs = require('node:fs');
const { setStickerMetadata, isAnimated } = require('./webp');

const MAX_STICKER_BYTES = 1024 * 1024;

/** Susun konten pesan stiker dengan metadata paket. */
function stickerMessage(webp, { packName, author }) {
  const buffer = Buffer.isBuffer(webp) ? webp : fs.readFileSync(webp);
  const tagged = setStickerMetadata(buffer, { packName, author });
  return { sticker: tagged, isAnimated: isAnimated(tagged), mimetype: 'image/webp' };
}

module.exports = { stickerMessage, MAX_STICKER_BYTES };
