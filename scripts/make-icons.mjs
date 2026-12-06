import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const output = fileURLToPath(new URL("../public/icons/", import.meta.url));
await mkdir(output, { recursive: true });

const mark = (size, padding) => {
  const inner = size - padding * 2;
  const radius = Math.round(size * 0.22);
  const stroke = Math.max(4, Math.round(size * 0.045));
  const x = Math.round(size * 0.31);
  const y = Math.round(size * 0.25);
  const box = Math.round(size * 0.39);
  const check = `M ${Math.round(size * 0.37)} ${Math.round(size * 0.47)} l ${Math.round(size * 0.075)} ${Math.round(size * 0.075)} l ${Math.round(size * 0.17)} ${-Math.round(size * 0.18)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" fill="#2E5E4E"/><rect x="${padding}" y="${padding}" width="${inner}" height="${inner}" rx="${Math.round(size * 0.16)}" fill="#2E5E4E"/><rect x="${x}" y="${y}" width="${box}" height="${box}" rx="${Math.round(size * 0.065)}" fill="none" stroke="#FFFFFF" stroke-width="${stroke}"/><path d="${check}" fill="none" stroke="#FFFFFF" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
};

await sharp(Buffer.from(mark(192, 0))).png().toFile(join(output, "daymark-192.png"));
await sharp(Buffer.from(mark(512, 0))).png().toFile(join(output, "daymark-512.png"));
await sharp(Buffer.from(mark(512, 64))).png().toFile(join(output, "daymark-maskable-512.png"));
