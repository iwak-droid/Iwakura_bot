'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { handlerSetup, recorder } = require('./helpers');
const { redact } = require('../src/lib/redact');
const { createLogger, createBaileysLogger } = require('../src/lib/logger');
const { installConsoleGuard } = require('../src/lib/consoleGuard');
const { createAI } = require('../src/lib/ai');
const { formatDuration } = require('../src/lib/format');

const registryOf = (...plugins) => ({ plugins, commands: new Map(plugins.map((p) => [p.name, p])) });
const plugin = (name, run, extra = {}) => ({ name, description: 'd', run, ...extra });

test('error plugin terisolasi: pengguna diberi tahu, bot lanjut', async () => {
  const registry = registryOf(
    plugin('boom', () => { throw new Error('sinkron'); }),
    plugin('ok', async ({ reply }) => reply('hidup')),
  );
  const t = handlerSetup({ registry });
  assert.equal(await t.run(t.message('.boom')), 'error');
  assert.match(t.text(), /gagal/);
  t.advance(2000);
  assert.equal(await t.run(t.message('.ok')), 'ok');
  assert.equal(t.status.errors, 1);
  assert.equal(t.db.data.stats.commandsExecuted, 1);
});

test('plugin macet dibatasi waktu', async () => {
  const t = handlerSetup({ registry: registryOf(plugin('hang', () => new Promise(() => {}))), timeoutMs: 20 });
  assert.equal(await t.run(t.message('.hang')), 'error');
});

test('kegagalan mengirim tidak melempar ke luar handler', async () => {
  const t = handlerSetup({ failSend: () => true });
  await assert.doesNotReject(t.send(t.message('.help')));
  assert.equal(t.status.errors, 1);
});

test('satu pesan rusak tidak menghentikan pesan berikutnya', async () => {
  const t = handlerSetup();
  const broken = { get key() { throw new Error('rusak'); } };
  await t.handler.handleUpsert(t.sock, { type: 'notify', messages: [broken, t.message('.help')] });
  assert.equal(t.sent.length, 1);
});

test('ownerOnly ditegakkan', async () => {
  const t = handlerSetup({ registry: registryOf(plugin('secret', () => assert.fail('jalan'), { ownerOnly: true })) });
  assert.equal(await t.run(t.message('.secret')), 'owner-only');
});

test('redaksi nomor, JID, buffer, dan kunci', () => {
  const secret = 'QWxhZGRpbjpvcGVuc2VzYW1lQWxhZGRpbjpvcGVuc2VzYW1l';
  const out = redact(`dari 6281234567890@s.whatsapp.net / +6289999999999 / 123456789012:3@lid <Buffer 0a 1b> ${secret}`);
  assert.doesNotMatch(out, /6281234567890|6289999999999|123456789012|0a 1b|QWxhZGRp/);
  assert.equal(redact('kode 515 setelah 30 detik, Node v22.23.5'), 'kode 515 setelah 30 detik, Node v22.23.5');
});

test('logger menyamarkan dan menghormati level', () => {
  const out = [];
  const logger = createLogger({ level: 'warn', stream: { write: (s) => out.push(s) } });
  logger.info('tidak tampil');
  logger.child({ class: 'x' }).error({ jid: '6281234567890@s.whatsapp.net' }, 'tampil');
  assert.equal(out.length, 1);
  assert.doesNotMatch(out[0], /6281234567890/);
});

test('logger Baileys membuang objek (kredensial) dan hanya menyimpan pesan', () => {
  const out = [];
  const logger = createBaileysLogger({ level: 'error', stream: { write: (s) => out.push(s) } });
  logger.child({ class: 'baileys' }).error({ creds: { noiseKey: 'RAHASIA' }, text: 'isi chat', err: new Error('putus') }, 'gagal');
  assert.match(out[0], /\(putus\) gagal/);
  assert.doesNotMatch(out[0], /RAHASIA|isi chat/);
});

test('console guard menyembunyikan dump sesi libsignal', () => {
  const printed = [];
  const push = (...args) => printed.push(args);
  const target = { log: push, info: push, warn: push, error: push, debug: push };
  const log = recorder();
  const restore = installConsoleGuard(log.logger, target);
  class SessionEntry {}
  target.info('Closing session:', { privKey: 'x' });
  target.warn('Session already closed', {});
  target.error('Failed to decrypt message with any known session...');
  target.log('apa pun', new SessionEntry());
  target.log('baris biasa');
  restore();
  assert.deepEqual(printed, [['baris biasa']]);
});

test('format durasi', () => {
  assert.equal(formatDuration(0), '0 dtk');
  assert.equal(formatDuration(90061), '1 hari 1 jam 1 mnt 1 dtk');
});

test('AI nonaktif sampai dikonfigurasi', async () => {
  const off = createAI({ enabled: false });
  off.registerProvider({ name: 'x', generate: async () => 'y' });
  assert.equal(off.isActive(), false);
  await assert.rejects(off.generate('halo'));
  await assert.rejects(createAI({ enabled: true }).generate('halo'));
});
