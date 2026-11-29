'use strict';

const path = require('node:path');
const { buildEnv } = require('../src/config/env');
const { loadSettings, ROOT } = require('../src/config/settings');
const { acquireLock, lockPath } = require('../src/lib/processLock');
const files = require('../src/lib/sessionFiles');

const HELP = `Penggunaan: npm run session -- <perintah>
  status          keadaan sesi saat ini
  list            daftar cadangan
  backup          buat cadangan sesi
  restore [nama]  pulihkan cadangan (default: cadangan manual terbaru)
  reset           pindahkan sesi aktif ke cadangan agar bisa login ulang`;

function main([command, name]) {
  const settings = loadSettings(buildEnv({ filePath: path.join(ROOT, '.env') }));
  const { sessionDir, sessionBackupDir } = settings;

  if (command === 'status') {
    const info = files.describeSession(sessionDir);
    return console.log(`Sesi: ${info.state}\nJumlah file: ${info.files}`);
  }
  if (command === 'list') return console.log(files.listBackups(sessionBackupDir).join('\n') || 'Belum ada cadangan.');
  if (!['backup', 'restore', 'reset'].includes(command)) return console.log(HELP);

  const lock = acquireLock(lockPath(sessionDir)); // gagal jika bot masih berjalan
  try {
    if (command === 'backup') {
      console.log(`Cadangan dibuat: session-backups/${files.backupSession(sessionDir, sessionBackupDir)}`);
    } else if (command === 'reset') {
      console.log(`Sesi dipindahkan ke session-backups/${files.resetSession(sessionDir, sessionBackupDir)}`);
      console.log('Hapus perangkat lama di WhatsApp > Perangkat tertaut, lalu jalankan: npm start');
    } else {
      const result = files.restoreSession(sessionDir, sessionBackupDir, name);
      console.log(`Dipulihkan dari ${result.name}`);
      if (result.saved) console.log(`Sesi sebelumnya disimpan di ${result.saved}`);
    }
  } finally {
    lock.release();
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
