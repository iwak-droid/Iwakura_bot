'use strict';

const fs = require('node:fs');

const at = (buffer, offset, text) => buffer.subarray(offset, offset + text.length).toString('latin1') === text;

// Hanya format yang dikenali yang diberikan ke ffmpeg, dengan demuxer yang
// dipaksa. File playlist/skrip yang menyamar sebagai media ditolak.
const SIGNATURES = [
  { demuxer: 'jpeg_pipe', kind: 'image', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { demuxer: 'png_pipe', kind: 'image', test: (b) => at(b, 1, 'PNG') && b[0] === 0x89 },
  { demuxer: 'gif', kind: 'video', test: (b) => at(b, 0, 'GIF8') },
  { demuxer: 'webp_pipe', kind: 'image', test: (b) => at(b, 0, 'RIFF') && at(b, 8, 'WEBP') },
  { demuxer: 'wav', kind: 'audio', test: (b) => at(b, 0, 'RIFF') && at(b, 8, 'WAVE') },
  { demuxer: 'mov', kind: 'video', test: (b) => at(b, 4, 'ftyp') },
  { demuxer: 'matroska', kind: 'video', test: (b) => b.length > 3 && b.readUInt32BE(0) === 0x1a45dfa3 },
  { demuxer: 'ogg', kind: 'audio', test: (b) => at(b, 0, 'OggS') },
  { demuxer: 'amr', kind: 'audio', test: (b) => at(b, 0, '#!AMR') },
  { demuxer: 'aac', kind: 'audio', test: (b) => b[0] === 0xff && (b[1] === 0xf1 || b[1] === 0xf9) },
  { demuxer: 'mp3', kind: 'audio', test: (b) => at(b, 0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2) },
];

function sniffBuffer(buffer) {
  return (buffer.length >= 12 && SIGNATURES.find((signature) => signature.test(buffer))) || null;
}

function sniffFile(file) {
  const handle = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(16);
    const bytes = fs.readSync(handle, head, 0, head.length, 0);
    return sniffBuffer(head.subarray(0, bytes));
  } finally {
    fs.closeSync(handle);
  }
}

module.exports = { sniffBuffer, sniffFile };
