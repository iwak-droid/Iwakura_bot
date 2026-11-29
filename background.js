'use strict';

// Penghapus latar POLOS: mengisi dari tepi gambar selama warnanya mirip warna
// tepi. Bukan model AI, jadi tidak cocok untuk latar ramai atau bergradasi kuat.
const MIN_BORDER_MATCH = 0.6;

function borderIndexes(width, height) {
  const indexes = [];
  for (let x = 0; x < width; x += 1) indexes.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y += 1) indexes.push(y * width, y * width + width - 1);
  return indexes;
}

const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Mengubah data RGBA secara langsung. Hasil: { ok, reason?, removed } */
function removePlainBackground({ data, width, height }, { tolerance = 36, softness = 28 } = {}) {
  const total = width * height;
  const border = borderIndexes(width, height);
  const color = [0, 1, 2].map((c) => median(border.map((i) => data[i * 4 + c])));
  const distance = (i) => Math.hypot(data[i * 4] - color[0], data[i * 4 + 1] - color[1], data[i * 4 + 2] - color[2]);

  const matching = border.filter((i) => distance(i) <= tolerance).length / border.length;
  if (matching < MIN_BORDER_MATCH) return { ok: false, reason: 'tidak-polos', removed: 0 };

  const state = new Uint8Array(total); // 1 = latar
  const stack = new Int32Array(total);
  let top = 0;
  let removed = 0;
  const visit = (i) => {
    if (state[i] || distance(i) > tolerance) return;
    state[i] = 1;
    stack[top++] = i;
    removed += 1;
  };
  border.forEach(visit);
  while (top > 0) {
    const i = stack[--top];
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < total - width) visit(i + width);
  }

  const ratio = removed / total;
  if (ratio > 0.99) return { ok: false, reason: 'tanpa-objek', removed: ratio };
  if (ratio < 0.02) return { ok: false, reason: 'tidak-berubah', removed: ratio };

  for (let i = 0; i < total; i += 1) {
    if (state[i]) {
      data[i * 4 + 3] = 0;
      continue;
    }
    // Haluskan piksel tepi yang warnanya masih dekat dengan latar.
    const x = i % width;
    const edge = (x > 0 && state[i - 1]) || (x < width - 1 && state[i + 1]) || state[i - width] === 1 || state[i + width] === 1;
    if (!edge) continue;
    const alpha = Math.min(1, Math.max(0, (distance(i) - tolerance) / softness));
    data[i * 4 + 3] = Math.round(data[i * 4 + 3] * Math.max(0.25, alpha));
  }
  return { ok: true, removed: ratio };
}

module.exports = { removePlainBackground };
