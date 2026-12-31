// Draws the app icon (gradient + check mark) and writes PNGs with no dependencies.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const chunk = (type, body) => {
  const td = Buffer.concat([Buffer.from(type), body]);
  const out = Buffer.alloc(td.length + 8);
  out.writeUInt32BE(body.length, 0);
  td.copy(out, 4);
  out.writeUInt32BE(crc32(td), td.length + 4);
  return out;
};
const segDist = (x, y, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
const A = [0.31, 0.52], B = [0.45, 0.65], C = [0.70, 0.37];

for (const size of [180, 192, 512]) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5) / size, y = (j + 0.5) / size, g = (x + y) / 2;
    const d = Math.min(segDist(x, y, A, B), segDist(x, y, B, C)) - 0.05;
    const a = Math.max(0, Math.min(1, 0.5 - d * size));
    [[124, 47], [92, 155], [255, 235]].forEach(([from, to], c) => {
      const bg = from + (to - from) * g;
      raw[j * (size * 3 + 1) + 1 + i * 3 + c] = Math.round(bg + (255 - bg) * a);
    });
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(new URL(`../icons/icon-${size}.png`, import.meta.url), Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]));
}
