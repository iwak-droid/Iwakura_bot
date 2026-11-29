'use strict';

const { frame, section, field } = require('../../src/lib/ui');
const { formatDuration, memoryMB } = require('../../src/lib/format');

module.exports = {
  name: 'status',
  description: 'Status koneksi dan sistem',
  category: 'system',
  order: 44,
  async run({ status, db, ai, tools, jobs, reply }) {
    const absent = tools ? await tools.missing(['ffmpeg', 'yt-dlp', 'font']) : [];
    const ready = (name) => (absent.includes(name) ? 'tidak ada' : 'siap');
    const queue = jobs?.stats() || { running: 0, waiting: 0 };
    const since = status.connectedAt ? formatDuration((Date.now() - status.connectedAt) / 1000) : '-';
    const online = status.state === 'online';

    await reply(
      frame(
        'status',
        [
          section('LINK', [
            field('State', status.state.toUpperCase()),
            field('Tersambung', since),
            field('Sambung ulang', status.reconnects),
            field('Kode putus terakhir', status.lastDisconnect ?? '-'),
          ]),
          section('SEJAK DIJALANKAN', [
            field('Pesan masuk', status.inbound),
            field('Command sukses', status.commands),
            field('Error', status.errors),
          ]),
          section('ENGINE', [
            field('ffmpeg', ready('ffmpeg')),
            field('yt-dlp', ready('yt-dlp')),
            field('Font', ready('font')),
            field('Pekerjaan', `${queue.running} aktif, ${queue.waiting} antre`),
          ]),
          section('SYSTEM', [
            field('Total command', db.data.stats.commandsExecuted),
            field('Total start', db.data.stats.starts),
            field('Memori', `${memoryMB()} MB`),
            field('AI', ai.status()),
          ]),
        ],
        online ? 'SYSTEM ONLINE' : 'SYSTEM DEGRADED',
      ),
    );
  },
};
