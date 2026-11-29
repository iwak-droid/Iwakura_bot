'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir, tick, settingsFor, newStatus, fakeBaileys, recorder } = require('./helpers');
const { createConnection } = require('../src/core/connection');
const { createSessionStore } = require('../src/lib/session');
const { createReconnectPolicy, describeDisconnect } = require('../src/core/disconnect');

function setup({ env, creds, loadError, writeDelayMs } = {}) {
  const dir = tempDir();
  const baileys = fakeBaileys({ creds, writeDelayMs });
  const rec = recorder();
  const log = { timers: [], cancelled: new Set(), qr: [], codes: [], fatal: [], upserts: [], outgoing: [] };
  const status = newStatus();
  let clock = 0;
  const connection = createConnection({
    settings: settingsFor({ SESSION_DIR: dir, ...env }),
    logger: rec.logger,
    baileysLogger: rec.logger,
    handler: { handleUpsert: async (sock, e) => log.upserts.push(e), markOutgoing: (id) => log.outgoing.push(id) },
    session: createSessionStore({ dir, logger: rec.logger }),
    status,
    onFatal: (reason) => log.fatal.push(reason),
    loadBaileys: async () => { if (loadError) throw loadError; return baileys; },
    renderQR: (qr) => log.qr.push(qr),
    showPairingCode: (code) => log.codes.push(code),
    schedule: (fn, ms) => { log.timers.push({ fn, ms, id: log.timers.length }); return log.timers.length - 1; },
    cancel: (id) => log.cancelled.add(id),
    now: () => clock,
  });
  const sockets = baileys.log.sockets;
  const emit = async (update, index = sockets.length - 1) => {
    sockets[index].ev.emit('connection.update', update);
    await tick(5);
  };
  const close = (code, index, data) =>
    emit({ connection: 'close', lastDisconnect: { error: { message: 'x', data, output: { statusCode: code } } } }, index);
  // Timer sambung ulang adalah yang berjeda di bawah/sama 60 detik dan bukan timer pemantau.
  const retries = () => log.timers.filter((t) => ![25_000, 60_000, 120_000].includes(t.ms) || t.retry);
  const runRetry = async () => { const t = retries().at(-1); await t.fn(); await tick(5); };
  return { dir, baileys, sockets, log, rec, status, connection, emit, close, retries, runRetry, advance: (ms) => { clock += ms; } };
}

test('describeDisconnect membaca jenis konflik', () => {
  const node = { tag: 'stream:error', content: [{ tag: 'conflict', attrs: { type: 'device_removed' } }] };
  assert.equal(describeDisconnect({ data: node, output: { statusCode: 401 } }).detail, 'device_removed');
  assert.equal(describeDisconnect({ data: { tag: 'conflict', attrs: { type: 'replaced' } } }).detail, 'replaced');
  assert.equal(describeDisconnect(undefined).code, undefined);
});

test('kebijakan: kode fatal, 515, backoff, dan batas', () => {
  const policy = createReconnectPolicy({ maxAttempts: 10, now: () => 0 });
  for (const code of [401, 403, 411, 440]) assert.equal(policy.next(code).reconnect, false, String(code));
  assert.equal(policy.next(515).delayMs, 1000);
  assert.deepEqual([408, 428, 503].map((c) => policy.next(c).delayMs), [4000, 8000, 16000]);
  for (let i = 0; i < 6; i += 1) assert.ok(policy.next(408).delayMs <= 60_000);
  assert.equal(policy.next(408).reconnect, false);
});

test('515 beruntun dan 500 berulang tidak berputar selamanya', () => {
  const restart = createReconnectPolicy({ maxAttempts: 50, now: () => 0 });
  assert.deepEqual([1, 2, 3, 4].map(() => restart.next(515).delayMs), [1000, 1000, 1000, 16000]);
  const bad = createReconnectPolicy({ maxAttempts: 50, now: () => 0 });
  assert.deepEqual([1, 2, 3, 4].map(() => bad.next(500).reconnect), [true, true, true, false]);
});

test('batas per jam berlaku walau koneksi sempat stabil', () => {
  let time = 0;
  const policy = createReconnectPolicy({ maxAttempts: 15, now: () => time });
  for (let i = 0; i < 30; i += 1) { time += 40_000; policy.markStable(); assert.ok(policy.next(428).reconnect); }
  policy.markStable();
  assert.equal(policy.next(428).reconnect, false);
  time += 3_600_000;
  assert.equal(policy.next(428).reconnect, true);
});

test('hanya satu socket walau start dipanggil berkali-kali', async () => {
  const t = setup();
  await Promise.all([t.connection.start(), t.connection.start()]);
  await t.connection.start();
  assert.equal(t.sockets.length, 1);
});

test('QR dirender, status diperbarui, versi diteruskan', async () => {
  const t = setup();
  await t.connection.start();
  await t.emit({ qr: 'QR' });
  assert.deepEqual(t.log.qr, ['QR']);
  assert.deepEqual(t.baileys.log.configs[0].version, [2, 3000, 1]);
  await t.emit({ connection: 'open' });
  assert.equal(t.status.state, 'online');
});

test('515: sambung ulang cepat, listener lama dilepas', async () => {
  const t = setup();
  await t.connection.start();
  await t.close(515);
  assert.equal(t.retries()[0].ms, 1000);
  await t.runRetry();
  assert.equal(t.sockets.length, 2);
  const [old, current] = t.sockets;
  for (const event of ['connection.update', 'messages.upsert', 'messages.update']) {
    assert.equal(old.ev.listenerCount(event), 0, event);
    assert.equal(current.ev.listenerCount(event), 1, event);
  }
  old.ev.emit('messages.upsert', { type: 'notify' });
  current.ev.emit('messages.upsert', { type: 'notify' });
  assert.equal(t.log.upserts.length, 1);
  await t.close(428, 0);
  assert.equal(t.retries().length, 1, 'penutupan socket lama diabaikan');
});

test('backoff naik lalu direset setelah koneksi stabil', async () => {
  const t = setup();
  await t.connection.start();
  await t.close(408);
  await t.runRetry();
  await t.emit({ connection: 'open' });
  await t.close(408);
  assert.equal(t.retries().at(-1).ms, 4000);
  await t.runRetry();
  await t.emit({ connection: 'open' });
  t.advance(31_000);
  await t.close(408);
  assert.equal(t.retries().at(-1).ms, 2000);
});

test('401: berhenti, melaporkan konflik, sesi TIDAK dihapus', async () => {
  const t = setup({ creds: { me: { id: 'a' }, account: {} } });
  await t.connection.start();
  t.sockets[0].ev.emit('creds.update', {});
  await tick(5);
  const before = fs.readFileSync(path.join(t.dir, 'creds.json'), 'utf8');
  await t.close(401, 0, { tag: 'conflict', attrs: { type: 'device_removed' } });
  assert.equal(t.retries().length, 0);
  assert.match(t.log.fatal[0], /TIDAK dihapus/);
  assert.match(t.rec.text(), /401, device_removed/);
  assert.equal(fs.readFileSync(path.join(t.dir, 'creds.json'), 'utf8'), before);
});

test('antrean pesan yang tertahan dilepas', async () => {
  const t = setup();
  await t.connection.start();
  await t.emit({ connection: 'open' });
  const timer = t.log.timers.find((x) => x.ms === 25_000);
  timer.fn();
  assert.equal(t.sockets[0].ev.flushed, 0, 'tidak flush jika tidak menahan');
  t.sockets[0].ev.setBuffering(true);
  timer.fn();
  assert.equal(t.sockets[0].ev.flushed, 1);
});

test('timer pemantau dibatalkan saat koneksi putus', async () => {
  const t = setup();
  await t.connection.start();
  await t.emit({ connection: 'open' });
  const watchers = t.log.timers.map((x) => x.id);
  await t.close(428);
  assert.ok(watchers.every((id) => t.log.cancelled.has(id)));
});

test('petunjuk jika tidak ada pesan masuk, dan peringatan balasan ditolak', async () => {
  const t = setup();
  await t.connection.start();
  await t.emit({ connection: 'open' });
  t.log.timers.find((x) => x.ms === 120_000).fn();
  assert.match(t.rec.text(), /Belum ada pesan masuk/);
  const sock = t.sockets[0];
  await sock.sendMessage('x', {});
  assert.deepEqual(t.log.outgoing, ['S1']);
  assert.ok(await t.baileys.log.configs[0].getMessage({ id: 'S1' }));
  sock.ev.emit('messages.update', [{ key: { id: 'S1', fromMe: true }, update: { status: 0, messageStubParameters: ['463'] } }]);
  assert.match(t.rec.text(), /menolak satu balasan bot \(kode 463\)/);
});

test('dependency hilang fatal; error lain dicoba ulang', async () => {
  const missing = setup({ loadError: Object.assign(new Error('x'), { code: 'ERR_MODULE_NOT_FOUND' }) });
  await missing.connection.start();
  assert.match(missing.log.fatal[0], /npm install/);
  const other = setup({ loadError: new Error('jaringan') });
  await other.connection.start();
  assert.equal(other.retries().length, 1);
});

test('stop menutup socket tanpa logout dan tidak menyambung ulang', async () => {
  const t = setup();
  await t.connection.start();
  await t.connection.stop();
  await t.close(428, 0);
  assert.equal(t.baileys.log.ended, 1);
  assert.equal(t.retries().length, 0);
  await t.connection.start();
  assert.equal(t.sockets.length, 1);
});

test('pairing: kode diminta sekali per socket dan tidak masuk log', async () => {
  const t = setup({ env: { LOGIN_METHOD: 'pairing', PAIRING_NUMBER: '6281111111111' } });
  await t.connection.start();
  await t.emit({ qr: 'a' });
  await t.emit({ qr: 'b' });
  assert.deepEqual(t.baileys.log.pairing, ['6281111111111']);
  assert.deepEqual(t.log.codes, ['ABCD1234']);
  assert.equal(t.log.qr.length, 0);
  assert.doesNotMatch(t.rec.text(), /ABCD|6281111111111/);
});

test('pairing belum selesai: sambung ulang mendaftar lagi, bukan login (hindari 401)', async () => {
  const t = setup({ env: { LOGIN_METHOD: 'pairing', PAIRING_NUMBER: '6281111111111' } });
  await t.connection.start();
  await t.emit({ qr: 'a' });
  await t.close(408);
  await t.runRetry();
  assert.equal(t.baileys.log.configs[1].auth.creds.me, undefined);
});

test('pairing dibatasi tiga kode', async () => {
  const t = setup({ env: { LOGIN_METHOD: 'pairing', PAIRING_NUMBER: '6281111111111' } });
  await t.connection.start();
  for (let i = 0; i < 3; i += 1) {
    await t.emit({ qr: 'a' });
    await t.close(408);
    await t.runRetry();
  }
  await t.emit({ qr: 'a' });
  assert.equal(t.baileys.log.pairing.length, 3);
  assert.match(t.log.fatal[0], /3 kode pairing/);
});

test('515 setelah pairing: creds tersimpan dulu sebelum dibaca ulang', async () => {
  const t = setup({ env: { LOGIN_METHOD: 'pairing', PAIRING_NUMBER: '6281111111111' }, writeDelayMs: 30 });
  await t.connection.start();
  await t.emit({ qr: 'a' });
  const { creds } = t.baileys.log.configs[0].auth;
  creds.account = { ok: true };
  t.sockets[0].ev.emit('creds.update', {});
  await t.close(515); // penyimpanan masih berjalan
  await t.runRetry();
  await tick(120);
  assert.equal(t.sockets.length, 2);
  assert.deepEqual(t.baileys.log.configs[1].auth.creds.account, { ok: true });
  assert.ok(t.baileys.log.configs[1].auth.creds.me, 'sesi tertaut tidak direset');
});
