'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { UserError } = require('./errors');

const JOB_PREFIX = 'job-';
const SETTLE_MS = 5000;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tunggu pekerjaan berhenti, paling lama `ms`. Timer dibersihkan setelahnya. */
function settle(work, ms) {
  let timer;
  const limit = new Promise((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  return Promise.race([work.catch(() => {}), limit]).finally(() => clearTimeout(timer));
}

/**
 * Antrean pekerjaan berat agar RAM/CPU HP tidak terbebani: satu pekerjaan
 * berjalan, antrean pendek, satu pekerjaan per pengguna. Pekerjaan prioritas
 * (owner) tidak terkena batas antrean dan didahulukan. Setiap pekerjaan
 * mendapat folder sementara yang selalu dihapus setelah selesai.
 */
function createJobs({ tmpDir, concurrency = 1, maxQueue = 3, logger }) {
  const owners = new Set();
  const controllers = new Set();
  const waiting = [];
  let running = 0;
  let closed = false;

  function removeDir(dir) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      logger?.warn(`Gagal menghapus file sementara: ${error.message}`);
    }
  }

  /** Hapus sisa pekerjaan dari sesi sebelumnya (mis. proses dimatikan paksa). */
  function cleanStale() {
    if (!fs.existsSync(tmpDir)) return;
    for (const name of fs.readdirSync(tmpDir)) {
      if (name.startsWith(JOB_PREFIX)) removeDir(path.join(tmpDir, name));
    }
  }

  const closedError = () => new UserError('Bot sedang dimatikan. Coba lagi nanti.');

  function acquire(priority) {
    if (running < concurrency) {
      running += 1;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => waiting[priority ? 'unshift' : 'push']({ resolve, reject }));
  }

  function release() {
    const next = waiting.shift();
    if (next) next.resolve(); // slot langsung berpindah
    else running -= 1;
  }

  async function execute(task, timeoutMs) {
    const controller = new AbortController();
    fs.mkdirSync(tmpDir, { recursive: true });
    const dir = fs.mkdtempSync(path.join(tmpDir, JOB_PREFIX));
    controllers.add(controller);
    const timer = setTimeout(() => controller.abort(new UserError('Proses melewati batas waktu.')), timeoutMs);
    const aborted = new Promise((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true });
    });
    const work = Promise.resolve().then(() => task({ dir, signal: controller.signal }));
    try {
      return await Promise.race([work, aborted]);
    } catch (error) {
      throw controller.signal.aborted ? controller.signal.reason : error;
    } finally {
      clearTimeout(timer);
      // Beri kesempatan pekerjaan berhenti sebelum foldernya dihapus.
      await settle(work, SETTLE_MS);
      controllers.delete(controller);
      removeDir(dir);
    }
  }

  return {
    cleanStale,
    stats: () => ({ running, waiting: waiting.length }),

    async run(owner, task, { timeoutMs = 120_000, onQueued, priority = false } = {}) {
      if (closed) throw closedError();
      if (owners.has(owner)) throw new UserError('Proses sebelumnya masih berjalan. Tunggu sampai selesai.');
      if (!priority && running >= concurrency && waiting.length >= maxQueue) {
        throw new UserError('Antrean penuh. Coba lagi sebentar.');
      }
      owners.add(owner);
      try {
        const position = running < concurrency ? 0 : priority ? 1 : waiting.length + 1;
        // Tempat antrean dipesan lebih dulu agar batas antrean tidak terlampaui.
        const slot = acquire(priority);
        slot.catch(() => {});
        // Pemberitahuan antrean yang gagal terkirim tidak membatalkan pekerjaan.
        if (position) await Promise.resolve(onQueued?.(position)).catch(() => {});
        await slot;
        try {
          if (closed) throw closedError();
          return await execute(task, timeoutMs);
        } finally {
          release();
        }
      } finally {
        owners.delete(owner);
      }
    },

    async shutdown() {
      closed = true;
      for (const job of waiting.splice(0)) job.reject(closedError());
      for (const controller of controllers) controller.abort(closedError());
      for (let i = 0; i < 60 && controllers.size; i += 1) await pause(100);
    },
  };
}

module.exports = { createJobs };
