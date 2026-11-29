'use strict';

const { randomInt } = require('node:crypto');

const MAX_TRIES = 7;

module.exports = {
  internal: true,
  id: 'angka',
  title: 'Tebak angka 1-100',
  example: '50',
  play(input, session) {
    // Tebakan pertama boleh langsung ikut saat memulai permainan.
    session = session || { secret: randomInt(1, 101), left: MAX_TRIES };
    if (input === undefined) return { session, lines: [`Tebak angka 1-100. Kesempatan: ${session.left}`] };
    const guess = Number(input);
    if (!Number.isInteger(guess) || guess < 1 || guess > 100) return { session, lines: ['Masukkan angka bulat 1-100.'] };
    if (guess === session.secret) return { session: null, lines: [`Benar! Angkanya ${guess}.`] };
    const left = session.left - 1;
    if (!left) return { session: null, lines: [`Kesempatan habis. Angkanya ${session.secret}.`] };
    return { session: { ...session, left }, lines: [`${guess < session.secret ? 'Terlalu kecil' : 'Terlalu besar'}. Sisa: ${left}`] };
  },
};
