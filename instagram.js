'use strict';

const { UserError } = require('../../src/lib/errors');

module.exports = {
  internal: true,
  id: 'instagram',
  label: 'Instagram',
  hosts: ['instagram.com', 'instagr.am'],
  validate(url) {
    if (!/^\/(?:[\w.]+\/)?(reel|reels|p|tv|share)\/[\w-]+/.test(url.pathname)) {
      throw new UserError('Kirim tautan satu postingan atau reel Instagram publik.');
    }
  },
};
