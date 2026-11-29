'use strict';

/** Ubah detik menjadi teks, contoh: "1 hari 2 jam 3 mnt 4 dtk". */
function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const parts = [
    [Math.floor(seconds / 86400), 'hari'],
    [Math.floor(seconds / 3600) % 24, 'jam'],
    [Math.floor(seconds / 60) % 60, 'mnt'],
  ].filter(([value]) => value > 0);
  parts.push([seconds % 60, 'dtk']);
  return parts.map(([value, unit]) => `${value} ${unit}`).join(' ');
}

const memoryMB = () => (process.memoryUsage().rss / 1024 / 1024).toFixed(1);

/** Penanda waktu aman untuk nama file: 2026-11-28T16-50-00-123Z */
const timestamp = (date = new Date()) => date.toISOString().replace(/[:.]/g, '-');

module.exports = { formatDuration, memoryMB, timestamp };
