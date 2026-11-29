'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { silent, tempDir, tick, settingsFor, fakeBaileys, OWNER } = require('./helpers');
const { createApp } = require('../src/core/app');

const appSettings = (dir) => ({
  ...settingsFor({ SESSION_DIR: path.join(dir, 'sessions') }),
  databasePath: path.join(dir, 'db.json'),
});

test('alur utuh: socket -> messages.upsert -> plugin -> sendMessage', async () => {
  const baileys = fakeBaileys();
  const exits = [];
  const app = createApp({
    settings: appSettings(tempDir()), logger: silent, exit: (c) => exits.push(c),
    connectionOptions: { loadBaileys: async () => baileys },
  });
  await app.start();
  const sock = baileys.log.sockets[0];
  sock.ev.emit('connection.update', { connection: 'open' });
  const incoming = {
    type: 'notify',
    messages: [{
      key: { id: 'm1', remoteJid: '5@lid', remoteJidAlt: `${OWNER}@s.whatsapp.net` },
      messageTimestamp: Math.floor(Date.now() / 1000),
      message: { ephemeralMessage: { message: { extendedTextMessage: { text: '.ping' } } } },
    }],
  };
  sock.ev.emit('messages.upsert', incoming);
  sock.ev.emit('messages.upsert', incoming);
  await tick(50);
  assert.equal(sock.sent.length, 2, 'satu pesan awal + satu edit');
  assert.match(sock.sent[1].content.text, /PONG/);
  await app.shutdown(0);
  assert.deepEqual(exits, [0]);
});

test('proses kedua pada sesi yang sama ditolak', async () => {
  const dir = tempDir();
  const fs = require('node:fs');
  fs.mkdirSync(path.join(dir, 'sessions'));
  // PID proses induk (test runner) pasti hidup dan merupakan proses Node.
  fs.writeFileSync(path.join(dir, 'sessions', '.iwakura.lock'), JSON.stringify({ pid: process.ppid }));
  assert.throws(
    () => createApp({ settings: appSettings(dir), logger: silent, exit() {} }),
    { code: 'ESESSIONLOCKED' },
  );
});

test('LOGIN_METHOD=pairing tanpa nomor ditolak sebelum mengunci', () => {
  const settings = { ...appSettings(tempDir()), login: { method: 'pairing', pairingNumber: '' } };
  assert.throws(() => createApp({ settings, logger: silent, exit() {} }), /PAIRING_NUMBER/);
});
