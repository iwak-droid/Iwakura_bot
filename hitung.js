'use strict';

const { randomInt } = require('node:crypto');

function question() {
  const kind = randomInt(3);
  if (kind === 2) {
    const a = randomInt(3, 13);
    const b = randomInt(3, 13);
    return { text: `${a} x ${b}`, answer: a * b };
  }
  const a = randomInt(10, 100);
  const b = randomInt(10, 100);
  if (kind === 0) return { text: `${a} + ${b}`, answer: a + b };
  return { text: `${Math.max(a, b)} - ${Math.min(a, b)}`, answer: Math.abs(a - b) };
}

module.exports = {
  internal: true,
  id: 'hitung',
  title: 'Hitung cepat',
  example: '42',
  play(input, session) {
    if (!session || input === undefined) {
      const next = session || question();
      return { session: next, lines: [`Berapa ${next.text} ?`] };
    }
    const value = Number(input);
    if (!Number.isInteger(value)) return { session, lines: ['Jawab dengan angka.'] };
    const correct = value === session.answer;
    return { session: null, lines: [correct ? 'Benar!' : `Salah. ${session.text} = ${session.answer}`] };
  },
};
