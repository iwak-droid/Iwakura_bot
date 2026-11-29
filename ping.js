'use strict';

const { performance } = require('node:perf_hooks');
const { frame, section, field } = require('../../src/lib/ui');

module.exports = {
  name: 'ping',
  description: 'Response time bot',
  category: 'system',
  order: 42,
  async run({ sock, msg, logger, reply }) {
    const start = performance.now();
    const probe = await reply('`> mengukur sinyal...`');
    const elapsed = Math.round(performance.now() - start);

    const text = frame('ping', [section('PONG', [field('Response time', `${elapsed} ms`)])]);
    // Edit pesan awal agar chat tetap rapi; kirim baru jika edit tidak bisa.
    if (probe?.key) {
      try {
        await sock.sendMessage(msg.chat, { text, edit: probe.key });
        return;
      } catch (error) {
        logger.warn(`Edit pesan gagal: ${error.message}`);
      }
    }
    await reply(text);
  },
};
