'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { silent, tempDir, tick } = require('./helpers');
const { createDatabase } = require('../src/lib/database');

const newPath = () => path.join(tempDir(), 'sub', 'db.json');
const open = (filePath, extra) => createDatabase({ filePath, logger: silent, ...extra });
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

test('dibuat otomatis, disimpan, dan dimuat ulang', () => {
  const file = newPath();
  const db = open(file);
  assert.ok(fs.existsSync(file));
  db.recordCommand('u@s.whatsapp.net', 'U');
  db.markProcessed('abc');
  db.flush();
  const again = open(file);
  assert.equal(again.data.users['u@s.whatsapp.net'].commands, 1);
  assert.ok(again.hasProcessed('abc'));
  assert.deepEqual(fs.readdirSync(path.dirname(file)).filter((f) => f.endsWith('.tmp')), []);
});

test('penyimpanan terjadwal berjalan', async () => {
  const file = newPath();
  open(file, { saveDelayMs: 5 }).recordStart();
  await tick(40);
  assert.equal(read(file).stats.starts, 1);
});

test('file rusak: dikarantina lalu dipulihkan dari .bak', () => {
  const file = newPath();
  const db = open(file);
  db.recordCommand('u', 'U');
  db.flush();
  db.recordCommand('u', 'U');
  db.flush();
  fs.writeFileSync(file, '{rusak');
  const recovered = open(file);
  assert.equal(recovered.data.users.u.commands, 1);
  assert.ok(fs.readdirSync(path.dirname(file)).some((f) => f.includes('.corrupt-')));
  assert.equal(read(file).users.u.commands, 1);
});

test('file rusak tanpa cadangan membuat database baru', () => {
  const file = newPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
  assert.equal(open(file).data.stats.commandsExecuted, 0);
});

test('file hilang dipulihkan dari .bak', () => {
  const file = newPath();
  const db = open(file);
  db.recordStart();
  db.flush();
  db.recordStart();
  db.flush();
  fs.rmSync(file);
  assert.equal(open(file).data.stats.starts, 1);
});

test('migrasi skema v1.0.0 dan data aneh', () => {
  const file = newPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({
    meta: { schema: 1 }, stats: { commandsExecuted: 7, starts: 'x' },
    users: { a: { commands: 3, name: 'A' }, b: null, c: { commands: 'y' } },
  }));
  const db = open(file);
  db.recordCommand('c', 'C');
  assert.equal(db.data.meta.schema, 2);
  assert.equal(db.data.stats.commandsExecuted, 8);
  assert.equal(db.data.stats.starts, 0);
  assert.equal(db.data.users.a.commands, 3);
  assert.equal(db.data.users.b, undefined);
  assert.equal(db.data.users.c.commands, 1);
});

test('error baca (bukan JSON rusak) tidak menimpa data', () => {
  const dir = tempDir();
  const file = path.join(dir, 'db.json');
  fs.mkdirSync(file); // membaca folder -> EISDIR
  assert.throws(() => open(file), /EISDIR/);
  assert.ok(fs.statSync(file).isDirectory());
});

test('daftar ID pesan dibatasi', () => {
  const db = open(newPath());
  for (let i = 0; i < 400; i += 1) db.markProcessed(`id${i}`);
  assert.equal(db.data.recent.length, 300);
  assert.equal(db.hasProcessed('id0'), false);
  assert.equal(db.hasProcessed('id399'), true);
});
