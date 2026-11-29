'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { UserError } = require('./errors');

const megabytes = (bytes) => Math.round(bytes / 1024 / 1024);

/** Unduh media dari pesan WhatsApp ke folder sementara dengan batas ukuran. */
function createMediaSource({ loadBaileys, maxBytes, logger }) {
  const tooBig = () => new UserError(`Media terlalu besar. Batas ${megabytes(maxBytes)} MB.`);

  return {
    /** Ambil media dari pesan itu sendiri atau pesan yang dibalas. */
    pick(msg, accept) {
      const media = [msg.media, msg.quoted?.media].find((item) => item && accept(item));
      if (media?.viewOnce) throw new UserError('Media "sekali lihat" tidak diproses.');
      return media || null;
    },

    async save(media, dir, { signal, name = 'input' } = {}) {
      if (media.viewOnce) throw new UserError('Media "sekali lihat" tidak diproses.');
      if (media.size > maxBytes) throw tooBig();
      const file = path.join(dir, name);
      let received = 0;
      const limiter = new Transform({
        transform(chunk, _, done) {
          received += chunk.length;
          done(received > maxBytes ? tooBig() : null, chunk);
        },
      });
      try {
        const baileys = await loadBaileys();
        const stream = await baileys.downloadContentFromMessage(media.content, media.downloadType);
        await pipeline(stream, limiter, fs.createWriteStream(file), { signal });
      } catch (error) {
        if (error instanceof UserError || signal?.aborted) throw error;
        logger?.warn(`Unduh media gagal: ${error.message}`);
        throw new UserError('Media gagal diunduh. Mungkin sudah kedaluwarsa; kirim ulang medianya.');
      }
      if (!received) throw new UserError('Media kosong. Kirim ulang medianya.');
      return file;
    },
  };
}

module.exports = { createMediaSource };
