'use strict';

const fs = require('node:fs');
const path = require('node:path');

/** Apakah PID masih milik proses Node yang hidup? */
function isLiveNodeProcess(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);
  } catch {
    // ESRCH: sudah mati. EPERM: milik pengguna/aplikasi lain, jadi bukan bot ini.
    return false;
  }
  try {
    // PID bisa dipakai ulang proses lain setelah HP dinyalakan ulang.
    return /node|npm/i.test(fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'));
  } catch {
    return true; // tidak bisa diperiksa: anggap masih hidup
  }
}

function readOwner(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')).pid;
  } catch {
    return null;
  }
}

/** Kunci agar satu folder sesi hanya dipakai satu proses. */
function acquireLock(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      fs.writeFileSync(file, JSON.stringify({ pid: process.pid }), { flag: 'wx', mode: 0o600 });
      return {
        release() {
          if (readOwner(file) === process.pid) fs.rmSync(file, { force: true });
        },
      };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const owner = readOwner(file);
      if (isLiveNodeProcess(owner)) {
        const busy = new Error(`Sesi sedang dipakai proses lain (PID ${owner}). Hentikan proses itu dulu: kill ${owner}`);
        busy.code = 'ESESSIONLOCKED';
        throw busy;
      }
      fs.rmSync(file, { force: true }); // kunci basi dari proses yang sudah mati
    }
  }
  throw new Error('Gagal mengambil kunci sesi.');
}

const lockPath = (sessionDir) => path.join(sessionDir, '.iwakura.lock');

module.exports = { acquireLock, lockPath };
