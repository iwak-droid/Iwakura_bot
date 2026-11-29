'use strict';

// Operasi file sesi untuk perintah `npm run session`.
const fs = require('node:fs');
const path = require('node:path');
const { timestamp } = require('./format');
const { readJson, isPaired, isIncompletePairing, CREDS } = require('./session');

const sessionFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : []);

function describeSession(dir) {
  const files = sessionFiles(dir);
  if (!files.includes(CREDS)) return { state: 'kosong', files: files.length };
  const creds = readJson(path.join(dir, CREDS));
  let state = 'belum tertaut';
  if (!creds) state = 'rusak';
  else if (isPaired(creds)) state = 'tertaut (validitas hanya diketahui saat tersambung)';
  else if (isIncompletePairing(creds)) state = 'pairing belum selesai';
  return { state, files: files.length };
}

function listBackups(backupRoot) {
  if (!fs.existsSync(backupRoot)) return [];
  return fs
    .readdirSync(backupRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.slice(a.indexOf('_')).localeCompare(b.slice(b.indexOf('_'))));
}

function copyFiles(from, to, files) {
  fs.mkdirSync(to, { recursive: true, mode: 0o700 });
  for (const file of files) fs.copyFileSync(path.join(from, file), path.join(to, file));
}

function backupSession(dir, backupRoot, label = 'manual') {
  const files = sessionFiles(dir);
  if (!files.includes(CREDS)) throw new Error('Tidak ada sesi untuk dicadangkan.');
  const name = `${label}_${timestamp()}`;
  copyFiles(dir, path.join(backupRoot, name), files);
  return name;
}

/** Pindahkan sesi aktif ke folder cadangan (tidak dihapus permanen). */
function resetSession(dir, backupRoot) {
  const name = backupSession(dir, backupRoot, 'reset');
  for (const file of sessionFiles(dir)) fs.rmSync(path.join(dir, file));
  return name;
}

/** Pulihkan cadangan. Tanpa nama: cadangan "manual" terbaru. */
function restoreSession(dir, backupRoot, requested) {
  const backups = listBackups(backupRoot);
  const name = requested || backups.filter((n) => n.startsWith('manual_')).at(-1);
  if (!name || !backups.includes(name)) throw new Error('Cadangan tidak ditemukan. Lihat: npm run session -- list');
  const source = path.join(backupRoot, name);
  const files = sessionFiles(source);
  if (!files.includes(CREDS) || !readJson(path.join(source, CREDS))) throw new Error('Cadangan tidak berisi creds.json yang valid.');

  const saved = sessionFiles(dir).includes(CREDS) ? backupSession(dir, backupRoot, 'sebelum-restore') : null;
  for (const file of sessionFiles(dir)) fs.rmSync(path.join(dir, file));
  copyFiles(source, dir, files);
  return { name, saved };
}

module.exports = { describeSession, listBackups, backupSession, resetSession, restoreSession };
