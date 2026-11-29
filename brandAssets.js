'use strict';

const fs = require('node:fs');
const brand = require('../config/brand');

let cache;

/**
 * Konten pesan gambar untuk banner. Thumbnail disertakan siap pakai agar
 * Baileys tidak memerlukan sharp/jimp (sulit dipasang di Android).
 */
function bannerMessage(caption) {
  if (cache === undefined) {
    try {
      cache = {
        // Salinan ringan dari banner asli agar hemat kuota dan memori.
        image: fs.readFileSync(brand.assets.menuBanner),
        jpegThumbnail: fs.readFileSync(brand.assets.thumbnail),
      };
    } catch {
      cache = null;
    }
  }
  if (!cache) return null;
  return { image: cache.image, jpegThumbnail: cache.jpegThumbnail.toString('base64'), width: 1280, height: 696, caption };
}

module.exports = { bannerMessage };
