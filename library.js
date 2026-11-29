'use strict';

// Koleksi gambar lokal untuk .sp dan .anime.
const fs = require('node:fs');
const path = require('node:path');

const EXTENSIONS = /\.(jpe?g|png|webp|gif|mp4)$/i;
const PACK_NAME = /^[a-z0-9_-]{1,32}$/;

function entries(directory) {
  try {
    return fs.readdirSync(directory, { withFileTypes: true }).filter((e) => !e.name.startsWith('.'));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

/** File media biasa (symlink diabaikan). */
const listMedia = (directory, pattern = EXTENSIONS) =>
  entries(directory)
    .filter((e) => e.isFile() && pattern.test(e.name))
    .map((e) => path.join(directory, e.name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

const listPacks = (directory) =>
  entries(directory)
    .filter((e) => e.isDirectory() && PACK_NAME.test(e.name))
    .map((e) => ({ name: e.name, files: listMedia(path.join(directory, e.name)) }))
    .filter((pack) => pack.files.length)
    .sort((a, b) => a.name.localeCompare(b.name));

module.exports = { internal: true, listMedia, listPacks };
