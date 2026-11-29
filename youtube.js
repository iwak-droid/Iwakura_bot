'use strict';

const { UserError } = require('../../src/lib/errors');

module.exports = {
  internal: true,
  id: 'youtube',
  label: 'YouTube',
  hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  validate(url) {
    const single = url.hostname.endsWith('youtu.be')
      ? url.pathname.length > 1
      : (url.pathname === '/watch' && url.searchParams.has('v')) || /^\/(shorts|live|embed)\/(?!videoseries)[\w-]+/.test(url.pathname);
    if (!single) throw new UserError('Kirim tautan satu video YouTube (bukan channel atau playlist).');
  },
  // yt-dlp membutuhkan runtime JavaScript untuk YouTube; pakai Node yang sedang berjalan.
  args: () => ['--js-runtimes', `node:${process.execPath}`],
};
