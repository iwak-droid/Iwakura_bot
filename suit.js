'use strict';

const { randomInt } = require('node:crypto');

// Urutan: tiap pilihan mengalahkan pilihan berikutnya.
const CHOICES = ['batu', 'gunting', 'kertas'];

module.exports = {
  internal: true,
  id: 'suit',
  title: 'Suit batu gunting kertas',
  start: 'suit batu',
  example: 'batu',
  CHOICES,
  play(input) {
    const mine = CHOICES.indexOf(String(input || '').toLowerCase());
    if (mine < 0) return { session: null, lines: [`Pilih: ${CHOICES.join(' / ')}`] };
    const bot = randomInt(3);
    const diff = (bot - mine + 3) % 3;
    const result = diff === 0 ? 'Seri.' : diff === 1 ? 'Kamu menang!' : 'Bot menang.';
    return { session: null, lines: [`Kamu : ${CHOICES[mine]}`, `Bot  : ${CHOICES[bot]}`, result] };
  },
};
