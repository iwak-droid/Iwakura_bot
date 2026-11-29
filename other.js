'use strict';

// Platform tambahan. Hanya situs dalam daftar ini yang diterima.
const SITES = [
  ['x', 'X / Twitter', ['x.com', 'twitter.com']],
  ['facebook', 'Facebook', ['facebook.com', 'fb.watch']],
  ['vimeo', 'Vimeo', ['vimeo.com']],
  ['dailymotion', 'Dailymotion', ['dailymotion.com', 'dai.ly']],
  ['soundcloud', 'SoundCloud', ['soundcloud.com']],
  ['reddit', 'Reddit', ['reddit.com']],
];

module.exports = { internal: true, platforms: SITES.map(([id, label, hosts]) => ({ id, label, hosts })) };
