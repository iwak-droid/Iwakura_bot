'use strict';

const { frame, section, field } = require('../../src/lib/ui');
const { formatDuration, memoryMB } = require('../../src/lib/format');

module.exports = {
  name: 'runtime',
  aliases: ['uptime'],
  description: 'Uptime bot',
  category: 'system',
  order: 43,
  async run({ status, reply }) {
    const connected = status.connectedAt ? formatDuration((Date.now() - status.connectedAt) / 1000) : '-';

    await reply(
      frame('runtime', [
        section('UPTIME', [field('Proses', formatDuration(process.uptime())), field('Koneksi', connected)]),
        section('MEMORY', [field('Terpakai', `${memoryMB()} MB`)]),
      ]),
    );
  },
};
