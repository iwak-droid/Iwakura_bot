'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { OWNER, USER_JID, handlerSetup, recorder, tempDir } = require('./helpers');

test('REGRESI: .ping dari nomor utama ke akun bot dibalas', async () => {
  const t = handlerSetup();
  const result = await t.run(t.message('.ping', { remoteJid: '55501@lid', remoteJidAlt: `${OWNER}@s.whatsapp.net` }));
  assert.equal(result, 'ok');
  assert.equal(t.sent[0].jid, '55501@lid');
  assert.match(t.sent.at(-1).content.text, /Response time/);
});

test('notify dan append baru diproses; tipe lain diabaikan', async () => {
  const t = handlerSetup();
  assert.equal(await t.run(t.message('.help'), 'append'), 'ok');
  await t.send(t.message('.help', { remoteJid: '628111111111@s.whatsapp.net' }), 'prepend');
  assert.equal(t.sent.length, 1);
});

test('append dari sebelum bot dijalankan, tanpa waktu, atau terlalu tua diabaikan', async () => {
  const t = handlerSetup();
  const before = t.message('.menu');
  before.messageTimestamp -= 60;
  assert.equal(await t.run(before, 'append'), 'lama');
  const noTime = t.message('.menu');
  delete noTime.messageTimestamp;
  assert.equal(await t.run(noTime, 'append'), 'lama');
  const old = t.message('.menu');
  old.messageTimestamp -= 3600;
  assert.equal(await t.run(old, 'notify'), 'lama');
  assert.equal(t.sent.length, 0);
});

test('notify yang sedikit tertunda (antrean tertahan) tetap dibalas', async () => {
  const t = handlerSetup();
  const delayed = t.message('.help');
  delayed.messageTimestamp -= 90;
  assert.equal(await t.run(delayed), 'ok');
});

test('pesan sama tidak dibalas dua kali, termasuk serentak', async () => {
  const t = handlerSetup();
  const raw = t.message('.help');
  const results = await Promise.all([t.run(raw), t.run(raw, 'append')]);
  assert.deepEqual(results.sort(), ['duplikat', 'ok']);
  assert.equal(t.sent.length, 1);
});

test('pesan yang sudah diproses tidak dijalankan lagi setelah restart', async () => {
  const dbPath = path.join(tempDir(), 'db.json');
  const first = handlerSetup({ dbPath });
  const raw = first.message('.help');
  await first.run(raw);
  first.db.flush();
  const second = handlerSetup({ dbPath });
  assert.equal(await second.run(raw), 'duplikat');
});

test('balasan bot sendiri diabaikan; command dari HP bot dianggap owner', async () => {
  const t = handlerSetup();
  t.handler.markOutgoing('mine');
  assert.equal(await t.run(t.message('.menu', { id: 'mine', fromMe: true }), 'append'), 'balasan-sendiri');
  assert.equal(await t.run(t.message('.help', { fromMe: true })), 'ok');
  assert.equal(await t.run(t.message('.help', { fromMe: true })), 'ok');
});

test('cooldown untuk pengguna biasa, tidak untuk owner (JID maupun LID)', async () => {
  const t = handlerSetup();
  assert.equal(await t.run(t.message('.help')), 'ok');
  assert.equal(await t.run(t.message('.help')), 'cooldown');
  t.advance(1600);
  assert.equal(await t.run(t.message('.help')), 'ok');
  const owner = () => t.message('.help', { remoteJid: `${OWNER}@s.whatsapp.net` });
  assert.equal(await t.run(owner()), 'ok');
  assert.equal(await t.run(owner()), 'ok');
});

test('LID tanpa alternatif: nomor diambil dari pemetaan Baileys', async () => {
  const t = handlerSetup();
  t.sock.signalRepository = { lidMapping: { getPNForLID: async () => `${OWNER}:0@s.whatsapp.net` } };
  assert.equal(await t.run(t.message('.help', { remoteJid: '42@lid' })), 'ok');
  assert.equal(await t.run(t.message('.help', { remoteJid: '42@lid' })), 'ok', 'owner tidak kena cooldown');
});

test('pemetaan LID gagal tidak menggagalkan command', async () => {
  const t = handlerSetup();
  t.sock.signalRepository = { lidMapping: { getPNForLID: async () => { throw new Error('x'); } } };
  assert.equal(await t.run(t.message('.help', { remoteJid: '42@lid' })), 'ok');
});

test('grup dan pesan sementara', async () => {
  const t = handlerSetup();
  const raw = t.message('', { remoteJid: '1-2@g.us', participant: '62877@s.whatsapp.net' });
  raw.message = { ephemeralMessage: { message: { extendedTextMessage: { text: '.help', contextInfo: { expiration: 600 } } } } };
  assert.equal(await t.run(raw), 'ok');
  assert.equal(t.sent[0].jid, '1-2@g.us');
  assert.equal(t.sent[0].options.ephemeralExpiration, 600);
  assert.equal(t.sent[0].options.quoted, raw);
});

test('alasan dilewati', async () => {
  const t = handlerSetup();
  assert.equal(await t.run(t.message('halo')), 'bukan-command');
  assert.equal(await t.run(t.message('.tidakada')), 'command-tidak-dikenal');
  assert.equal(await t.run({ key: { id: 'z', remoteJid: USER_JID } }), 'tidak-relevan');
  assert.equal(await t.run({ key: { id: 'y', remoteJid: USER_JID }, messageStubType: 2 }), 'belum-terdekripsi');
});

test('pesan gagal dekripsi tetap diproses saat dikirim ulang', async () => {
  const t = handlerSetup();
  await t.run({ key: { id: 'retry', remoteJid: USER_JID }, messageStubType: 2 });
  assert.equal(await t.run(t.message('.help', { id: 'retry' })), 'ok');
});

test('log diagnostik tidak memuat isi pesan atau nomor lengkap', async () => {
  const log = recorder();
  const t = handlerSetup({ logger: log.logger });
  await t.run(t.message('rahasia-sekali nomor 081299998888'));
  await t.run(t.message('.tidakada-rahasia'));
  await t.run(t.message('.help argumen-rahasia'));
  assert.doesNotMatch(log.text(), /rahasia|081299998888|6289999999999|Budi/);
  assert.match(log.text(), /\.help terkirim \(privat, \*\*\*999\)/);
});
