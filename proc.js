'use strict';

const { spawn } = require('node:child_process');

const USE_GROUP = process.platform !== 'win32';
const active = new Set();

function killTree(child) {
  try {
    // Grup proses: ikut mematikan anak proses (mis. ffmpeg milik yt-dlp).
    if (USE_GROUP) process.kill(-child.pid, 'SIGKILL');
    else child.kill('SIGKILL');
  } catch {
    // proses sudah selesai
  }
}

const fail = (code, message, extra = {}) => Object.assign(new Error(message), { code, ...extra });

/**
 * Jalankan program TANPA shell: argumen tidak pernah ditafsirkan.
 * Dibatasi waktu, ukuran keluaran, dan dapat dibatalkan.
 * watch() boleh mengembalikan teks alasan untuk menghentikan proses.
 */
function run(command, args, { signal, timeoutMs = 60_000, maxOutput = 32 * 1024, cwd, watch, watchMs = 1000 } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(fail('ABORTED', 'dibatalkan'));
      return;
    }
    const child = spawn(command, args, { cwd, shell: false, detached: USE_GROUP, stdio: ['ignore', 'pipe', 'pipe'] });
    const output = { stdout: '', stderr: '' };
    let failure = null;

    const stop = (error) => {
      failure ||= error;
      killTree(child);
    };
    const onAbort = () => stop(fail('ABORTED', 'dibatalkan'));
    const timer = setTimeout(() => stop(fail('TIMEOUT', 'melewati batas waktu')), timeoutMs);
    const watcher = watch
      ? setInterval(() => {
          const reason = watch();
          if (reason) stop(fail('LIMIT', reason));
        }, watchMs)
      : null;

    active.add(child);
    signal?.addEventListener('abort', onAbort, { once: true });

    for (const name of ['stdout', 'stderr']) {
      child[name].setEncoding('utf8');
      child[name].on('data', (chunk) => {
        output[name] = (output[name] + chunk).slice(-maxOutput);
      });
    }

    const cleanup = () => {
      clearTimeout(timer);
      clearInterval(watcher);
      signal?.removeEventListener('abort', onAbort);
      active.delete(child);
    };

    child.on('error', (error) => {
      cleanup();
      reject(fail(error.code || 'SPAWN', error.message, output));
    });
    child.on('close', (exitCode) => {
      cleanup();
      if (failure) reject(Object.assign(failure, output));
      else if (exitCode !== 0) reject(fail('EXIT', `${command} keluar dengan kode ${exitCode}`, { exitCode, ...output }));
      else resolve(output);
    });
  });
}

function killAll() {
  for (const child of active) killTree(child);
}

module.exports = { run, killAll };
