'use strict';

const { notice } = require('../../src/lib/ui');

module.exports = {
  name: 'as',
  description: 'Stiker bersuara',
  detail: 'Belum tersedia: library WhatsApp yang dipakai belum mendukung stiker bersuara.',
  category: 'media',
  order: 12,
  available: false,
  async run({ reply }) {
    await reply(
      notice(
        'audio sticker',
        'Belum tersedia.\nStiker bersuara adalah fitur baru WhatsApp yang belum didukung library bot ini (Baileys 7.0.0-rc14).',
      ),
    );
  },
};
