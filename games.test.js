'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { handlerSetup } = require('./helpers');
const angka = require('../commands/games/angka');
const hitung = require('../commands/games/hitung');
const suit = require('../commands/games/suit');

test('tebak angka: petunjuk, input salah, menang, dan kalah', () => {
  let session = { secret: 40, left: 7 };
  let result = angka.play('10', session);
  assert.match(result.lines[0], /Terlalu kecil. Sisa: 6/);
  result = angka.play('abc', result.session);
  assert.equal(result.session.left, 6);
  assert.match(angka.play('90', result.session).lines[0], /Terlalu besar/);
  assert.equal(angka.play('40', result.session).session, null);
  assert.match(angka.play('1', { secret: 40, left: 1 }).lines[0], /habis. Angkanya 40/);
  const first = angka.play('50');
  assert.ok(first.session === null || first.session.left === 6, 'tebakan pertama ikut dihitung');
});

test('hitung cepat: soal bertahan sampai dijawab', () => {
  for (let i = 0; i < 100; i += 1) {
    const { session } = hitung.play();
    assert.ok(Number.isInteger(session.answer) && session.answer >= 0);
    assert.equal(hitung.play(undefined, session).session, session);
    assert.equal(hitung.play(String(session.answer), session).lines[0], 'Benar!');
  }
});

test('suit: hasil konsisten dengan aturan', () => {
  const beats = { batu: 'gunting', gunting: 'kertas', kertas: 'batu' };
  for (let i = 0; i < 200; i += 1) {
    const mine = suit.CHOICES[i % 3];
    const [, botLine, verdict] = suit.play(mine).lines;
    const bot = botLine.split(': ')[1];
    assert.equal(verdict, bot === mine ? 'Seri.' : beats[mine] === bot ? 'Kamu menang!' : 'Bot menang.');
  }
  assert.match(suit.play('x').lines[0], /Pilih/);
});

test('.game: sesi terpisah per chat dan pengirim, serta bisa dihentikan', async () => {
  const t = handlerSetup();
  const say = async (text, key) => {
    const result = await t.run(t.message(text, key));
    t.advance(5000);
    return [result, t.sent.at(-1).content.text];
  };
  const [, start] = await say('.game hitung');
  const question = /Berapa (.+) \?/.exec(start)[1];
  const [, other] = await say('.game hitung', { remoteJid: '6287777777777@s.whatsapp.net' });
  assert.match(other, /Berapa/);
  const [, again] = await say('.game hitung');
  assert.ok(again.includes(`Berapa ${question} ?`));
  assert.match((await say('.game stop'))[1], /dihentikan/);
  assert.match((await say('.game'))[1], /PILIH/);
  assert.equal((await say('.game catur'))[0], 'ditolak');
  assert.equal(t.status.errors, 0);
});
