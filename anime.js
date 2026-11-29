'use strict';

const path = require('node:path');
const { randomInt } = require('node:crypto');
const { listMedia, listPacks } = require('./library');
const { localSticker } = require('./convert');
const { UserError } = require('../../src/lib/errors');

module.exports = {
  name: 'anime',
  description: 'Stiker anime',
  usage: 'anime [folder]',
  detail: 'Stiker acak dari gambar koleksi Anda di assets/anime/ (boleh dikelompokkan per folder).',
  category: 'media',
  order: 14,
  timeoutMs: 0,
  async run({ msg, args, prefix, settings, jobs, ffmpeg, tools, reply }) {
    const folders = listPacks(settings.animeDir);
    let files = [...listMedia(settings.animeDir), ...folders.flatMap((f) => f.files)];
    if (args[0]) {
      const folder = folders.find((f) => f.name === args[0].toLowerCase());
      if (!folder) throw new UserError(`Folder tidak ditemukan. Tersedia: ${folders.map((f) => f.name).join(', ') || '-'}`);
      files = folder.files;
    }
    if (!files.length) {
      throw new UserError(`Koleksi masih kosong. Salin gambar JPG/PNG/WebP ke assets/anime/ lalu ketik ${prefix}anime`);
    }

    const file = files[randomInt(files.length)];
    await jobs.run(msg.sender, async ({ dir, signal }) => {
      const metadata = { packName: `${settings.sticker.packName} anime`, author: settings.sticker.author };
      await reply(await localSticker(path.resolve(file), { dir, signal, ffmpeg, tools, metadata }));
    });
  },
};
