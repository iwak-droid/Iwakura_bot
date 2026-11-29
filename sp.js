'use strict';

const fs = require('node:fs');
const { listPacks } = require('./library');
const { localSticker } = require('./convert');
const { stickerMessage, MAX_STICKER_BYTES } = require('../../src/lib/media/sticker');
const { frame, section, clean } = require('../../src/lib/ui');
const { UserError } = require('../../src/lib/errors');

const PER_PAGE = 5;
const SEND_DELAY_MS = 800;
const pause = (ms, signal) => require('node:timers/promises').setTimeout(ms, undefined, { signal });

const isSticker = (media) => media.type === 'sticker';

/** "Nama Pack | Pembuat" -> metadata */
function parseMetadata(text, fallback) {
  const [packName, author] = text.split('|').map((part) => clean(part || ''));
  return { packName: packName || fallback.packName, author: author || fallback.author };
}

module.exports = {
  name: 'sp',
  description: 'Sticker pack',
  usage: 'sp [pack] [halaman]',
  detail: 'Kirim paket stiker dari assets/stickers/<pack>/, atau balas stiker dengan .sp Nama | Pembuat untuk menggantinya.',
  category: 'media',
  order: 13,
  timeoutMs: 0,
  async run({ msg, args, argText, prefix, settings, media, jobs, ffmpeg, tools, reply }) {
    const sticker = media.pick(msg, isSticker);

    // Mode 1: ganti nama paket pada stiker yang dibalas.
    if (sticker) {
      const tooBig = () => new UserError('Stiker terlalu besar (maksimal 1 MB).');
      if (sticker.size > MAX_STICKER_BYTES) throw tooBig();
      await jobs.run(msg.sender, async ({ dir, signal }) => {
        const file = await media.save(sticker, dir, { signal });
        if (fs.statSync(file).size > MAX_STICKER_BYTES) throw tooBig();
        await reply(stickerMessage(file, parseMetadata(argText, settings.sticker)));
      });
      return;
    }

    const packs = listPacks(settings.stickerDir);
    if (!args.length) {
      const lines = packs.length
        ? packs.map((p) => `\`${p.name}\` (${p.files.length} stiker)`)
        : ['Belum ada paket.', 'Buat folder assets/stickers/nama-pack/', 'lalu isi dengan gambar.'];
      await reply(
        frame('sticker pack', [
          section('KOLEKSI', lines),
          section('CARA PAKAI', [`\`${prefix}sp nama-pack\``, `Balas stiker: \`${prefix}sp Nama | Pembuat\``]),
        ]),
      );
      return;
    }

    // Mode 2: kirim paket lokal, beberapa stiker per permintaan.
    const pack = packs.find((p) => p.name === args[0].toLowerCase());
    if (!pack) throw new UserError(`Paket tidak ditemukan. Ketik ${prefix}sp untuk daftar.`);
    const pages = Math.ceil(pack.files.length / PER_PAGE);
    const page = args[1] === undefined ? 1 : Number(args[1]);
    if (!Number.isInteger(page) || page < 1 || page > pages) throw new UserError(`Halaman tersedia: 1-${pages}.`);

    await jobs.run(
      msg.sender,
      async ({ dir, signal }) => {
        const selected = pack.files.slice((page - 1) * PER_PAGE, page * PER_PAGE);
        for (const [index, file] of selected.entries()) {
          if (signal.aborted) return;
          if (index) await pause(SEND_DELAY_MS, signal);
          const content = await localSticker(file, {
            dir, signal, ffmpeg, tools, metadata: { packName: pack.name, author: settings.sticker.author },
          });
          await reply(content);
        }
        if (page < pages) await reply(`> Halaman ${page}/${pages}. Lanjut: ${prefix}sp ${pack.name} ${page + 1}`);
      },
      { timeoutMs: 180_000 },
    );
  },
};
