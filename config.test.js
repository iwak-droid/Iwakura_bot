'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir, settingsFor } = require('./helpers');
const { buildEnv } = require('../src/config/env');
const { loadSettings, ROOT } = require('../src/config/settings');

const TERMUX_PREFIX = '/data/data/com.termux/files/usr';
const envFile = (content) => {
  const file = path.join(tempDir(), '.env');
  fs.writeFileSync(file, content);
  return file;
};

test('REGRESI: PREFIX milik Termux tidak menimpa PREFIX bot', () => {
  const processEnv = { PREFIX: TERMUX_PREFIX };
  const fromFile = loadSettings(buildEnv({ filePath: envFile('PREFIX=!\n'), processEnv }));
  assert.equal(fromFile.prefix, '!');
  const noKey = loadSettings(buildEnv({ filePath: envFile('OWNER_NAME=x\n'), processEnv }));
  assert.equal(noKey.prefix, '.');
  const noFile = loadSettings(buildEnv({ filePath: '/tidak/ada/.env', processEnv }));
  assert.equal(noFile.prefix, '.');
  assert.equal(processEnv.PREFIX, TERMUX_PREFIX, 'environment asli tidak diubah');
});

test('path sebagai PREFIX ditolak', () => {
  for (const bad of [TERMUX_PREFIX, 'a', 'bot ', '....']) {
    const settings = settingsFor({ PREFIX: bad });
    assert.equal(settings.prefix, '.', bad);
  }
  for (const good of ['.', '!', '#', '!!', '/']) assert.equal(settingsFor({ PREFIX: good }).prefix, good);
});

test('.env diutamakan; BOM, kutip, dan CRLF didukung', () => {
  const file = envFile('﻿OWNER_NAME="Rin K"\r\nPREFIX="#"\r\nLOG_LEVEL=debug\r\n');
  const env = buildEnv({ filePath: file, processEnv: { OWNER_NAME: 'shell', LOG_LEVEL: 'silent' } });
  const settings = loadSettings(env);
  assert.equal(settings.owner.name, 'Rin K');
  assert.equal(settings.prefix, '#');
  assert.equal(settings.logLevel, 'debug');
});

test('default aman', () => {
  const s = settingsFor();
  assert.equal(s.ai.enabled, false);
  assert.equal(s.login.method, 'qr');
  assert.equal(s.maxReconnectAttempts, 15);
  assert.equal(s.maxMessageAgeSec, 120);
  assert.equal(s.menuBanner, true);
});

test('validasi nomor, pilihan, dan rentang', () => {
  const s = settingsFor({
    OWNER_NUMBER: '081234567890', LOGIN_METHOD: 'pairing', MAX_RECONNECT_ATTEMPTS: '0', LOG_LEVEL: 'keras', COOLDOWN_MS: '-1',
  });
  assert.equal(s.owner.number, '');
  assert.equal(s.maxReconnectAttempts, 15, 'tanpa batas tidak diizinkan');
  assert.equal(s.logLevel, 'info');
  assert.equal(s.cooldownMs, 1500);
  assert.ok(s.warnings.length >= 5);
  assert.ok(settingsFor({ PAIRING_NUMBER: '+62 812-3456-7890' }).warnings.some((w) => /sama/.test(w)));
});

test('SESSION_DIR tidak boleh folder proyek atau induknya', () => {
  for (const bad of ['.', '..', '/']) {
    assert.equal(settingsFor({ SESSION_DIR: bad }).sessionDir, path.join(ROOT, 'sessions'), bad);
  }
  assert.equal(settingsFor({ SESSION_DIR: 'data/sesi' }).sessionDir, path.join(ROOT, 'data', 'sesi'));
});

test('.env.example valid saat dipakai apa adanya', () => {
  const s = loadSettings(buildEnv({ filePath: path.join(ROOT, '.env.example'), processEnv: {} }));
  assert.equal(s.login.method, 'pairing');
  assert.equal(s.prefix, '.');
});
