'use strict';

const { notice } = require('../../src/lib/ui');

module.exports = {
  name: 'ai',
  description: 'Asisten AI',
  detail: 'Belum tersedia. Akan dikembangkan pada tahap berikutnya.',
  category: 'creativity',
  order: 22,
  available: false,
  async run({ reply }) {
    await reply(notice('ai assistant', 'Belum tersedia.\nModul AI belum dipasang pada versi ini.'));
  },
};
