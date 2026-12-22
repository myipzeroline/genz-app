// Cuts the painted art set out of sheets drawn on a pure blue (0, 2, 253) backdrop, and makes the site's files.
//
//   node scripts/cut-sprites.mjs cut  <sheet.png> <outDir> <cols> <rows>   one transparent PNG per grid cell (r0c0.png …)
//   node scripts/cut-sprites.mjs icon <cutout.png> <out.webp>              192px square, object 172px across (scripts/theme-art/source/icons)
//   node scripts/cut-sprites.mjs art  <cutout.png> <out.webp> [maxSide]    fitted inside maxSide (360), never enlarged (scripts/theme-art/source/art,
//                                                                          then node scripts/theme-art/make.mjs paints each theme's set)
//   node scripts/cut-sprites.mjs portrait <cutout.png> <out.webp> [size]   a bust standing on the bottom of a size (288) square (src/assets/host)
//
// The blue only turns see-through where the outside reaches it, or in enclosed patches of backdrop (inside a
// trophy's handles, between strands of hair), so the art's own blues (sharks, water, kit) stay solid. Edge
// pixels take the colour of the solid pixels beside them, so no blue or purple fringe is left on the navy page.
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const KEY = [0, 2, 253];
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
const WEBP = { quality: 86, alphaQuality: 92, effort: 6, smartSubsample: true };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const keyDistance = (r, g, b) => Math.hypot(r - KEY[0], g - KEY[1], b - KEY[2]);

async function cut(input, outDir, cols, rows) {
  mkdirSync(outDir, { recursive: true });
  const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;

  // How much of each pixel is backdrop: the cyan side by distance from the key, the rest by how far blue leads.
  const colourAlpha = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
    const a = g > r + 8 ? clamp01((keyDistance(r, g, b) - 25) / 50) : clamp01(1 - (b - Math.max(r, g)) / (KEY[2] - KEY[1]));
    colourAlpha[p] = clamp01((a - 0.06) / 0.94);
  }

  // Flood from the edges and from enclosed patches of pure key, through pixels that are not quite solid.
  const reached = new Uint8Array(N);
  const stack = new Int32Array(N);
  let sp = 0;
  const push = (p) => {
    if (!reached[p] && colourAlpha[p] < 0.98) {
      reached[p] = 1;
      stack[sp++] = p;
    }
  };
  for (let x = 0; x < W; x++) {
    push(x);
    push((H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    push(y * W);
    push(y * W + W - 1);
  }
  // Enclosed backdrop: patches of near-pure key, or of key darkened between strands of hair (blue leading
  // red and green by more than ~150; never on the cyan side, where water and sharks live).
  const hole = new Uint8Array(N);
  for (let p = 0; p < N; p++) {
    const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
    if (keyDistance(r, g, b) < 24 || (g <= r + 8 && colourAlpha[p] < 0.35)) hole[p] = 1;
  }
  const seen = new Uint8Array(N);
  for (let p0 = 0; p0 < N; p0++) {
    if (!hole[p0] || seen[p0]) continue;
    const patch = [p0];
    seen[p0] = 1;
    for (let i = 0; i < patch.length; i++) {
      const p = patch[i], x = p % W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q < 0 || q >= N || !hole[q] || seen[q]) continue;
        seen[q] = 1;
        patch.push(q);
      }
    }
    if (patch.length >= 12) for (const p of patch) push(p);
  }
  while (sp) {
    const p = stack[--sp], x = p % W, y = (p / W) | 0;
    if (x > 0) push(p - 1);
    if (x < W - 1) push(p + 1);
    if (y > 0) push(p - W);
    if (y < H - 1) push(p + W);
  }
  const alpha = new Float32Array(N);
  for (let p = 0; p < N; p++) alpha[p] = reached[p] ? colourAlpha[p] : 1;

  // Edge colour from the solid neighbours, a ring at a time; what is still bare is unmixed from the key.
  const rgb = new Float32Array(N * 3);
  const known = new Uint8Array(N);
  for (let p = 0; p < N; p++) {
    if (alpha[p] < 0.98) continue;
    known[p] = 1;
    for (let c = 0; c < 3; c++) rgb[p * 3 + c] = data[p * 3 + c];
  }
  for (let ring = 0; ring < 6; ring++) {
    const found = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        if (known[p] || alpha[p] <= 0) continue;
        const sum = [0, 0, 0];
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const q = yy * W + xx;
            if (known[q] !== 1) continue;
            for (let c = 0; c < 3; c++) sum[c] += rgb[q * 3 + c];
            n++;
          }
        }
        if (n) found.push([p, sum[0] / n, sum[1] / n, sum[2] / n]);
      }
    }
    for (const [p, r, g, b] of found) {
      known[p] = 1;
      rgb[p * 3] = r;
      rgb[p * 3 + 1] = g;
      rgb[p * 3 + 2] = b;
    }
  }
  for (let p = 0; p < N; p++) {
    if (known[p] || alpha[p] <= 0) continue;
    const a = Math.max(alpha[p], 0.05);
    for (let c = 0; c < 3; c++) rgb[p * 3 + c] = Math.min(255, Math.max(0, (data[p * 3 + c] - (1 - a) * KEY[c]) / a));
  }

  const rgba = Buffer.alloc(N * 4);
  for (let p = 0; p < N; p++) {
    for (let c = 0; c < 3; c++) rgba[p * 4 + c] = Math.round(rgb[p * 3 + c]);
    rgba[p * 4 + 3] = Math.round(alpha[p] * 255);
  }
  const sheet = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();

  // Each piece belongs to the grid cell its centre falls in; a cell's crop covers all of its pieces.
  const label = new Int32Array(N).fill(-1);
  const cells = new Map();
  for (let p0 = 0; p0 < N; p0++) {
    if (label[p0] !== -1 || alpha[p0] < 0.1) continue;
    let minX = W, minY = H, maxX = 0, maxY = 0, sx = 0, sy = 0, n = 0;
    sp = 0;
    stack[sp++] = p0;
    label[p0] = p0;
    while (sp) {
      const p = stack[--sp], x = p % W, y = (p / W) | 0;
      n++;
      sx += x;
      sy += y;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx;
          if (label[q] !== -1 || alpha[q] < 0.1) continue;
          label[q] = p0;
          stack[sp++] = q;
        }
      }
    }
    if (n < 12) continue; // dust
    const key = `r${Math.min(rows - 1, Math.floor((sy / n / H) * rows))}c${Math.min(cols - 1, Math.floor((sx / n / W) * cols))}`;
    const box = cells.get(key) ?? { minX: W, minY: H, maxX: 0, maxY: 0 };
    cells.set(key, { minX: Math.min(box.minX, minX), minY: Math.min(box.minY, minY), maxX: Math.max(box.maxX, maxX), maxY: Math.max(box.maxY, maxY) });
  }
  for (const [key, b] of [...cells].sort()) {
    const left = Math.max(0, b.minX - 2), top = Math.max(0, b.minY - 2);
    const width = Math.min(W, b.maxX + 3) - left, height = Math.min(H, b.maxY + 3) - top;
    const file = join(outDir, `${key}.png`);
    await sharp(sheet).extract({ left, top, width, height }).toFile(file);
    console.log(file, `${width}x${height}`);
  }
}

async function icon(input, output) {
  const object = await sharp(input).resize(172, 172, { fit: "inside", kernel: "lanczos3" }).toBuffer();
  const { width, height } = await sharp(object).metadata();
  await sharp({ create: { width: 192, height: 192, channels: 4, background: CLEAR } })
    .composite([{ input: object, left: Math.round((192 - width) / 2), top: Math.round((192 - height) / 2) }])
    .webp(WEBP)
    .toFile(output);
  console.log(output);
}

async function art(input, output, maxSide = 360) {
  await sharp(input).resize(maxSide, maxSide, { fit: "inside", kernel: "lanczos3", withoutEnlargement: true }).webp(WEBP).toFile(output);
  console.log(output);
}

async function portrait(input, output, size = 288) {
  const bust = await sharp(input).resize(size, size, { fit: "inside", kernel: "lanczos3" }).toBuffer();
  const { width, height } = await sharp(bust).metadata();
  await sharp({ create: { width: size, height: size, channels: 4, background: CLEAR } })
    .composite([{ input: bust, left: Math.round((size - width) / 2), top: size - height }])
    .webp(WEBP)
    .toFile(output);
  console.log(output);
}

const [command, ...args] = process.argv.slice(2);
if (command === "cut" && args.length === 4) await cut(args[0], args[1], Number(args[2]), Number(args[3]));
else if (command === "icon" && args.length === 2) await icon(args[0], args[1]);
else if (command === "art" && args.length >= 2) await art(args[0], args[1], args[2] ? Number(args[2]) : undefined);
else if (command === "portrait" && args.length >= 2) await portrait(args[0], args[1], args[2] ? Number(args[2]) : undefined);
else {
  console.error("usage: cut <sheet.png> <outDir> <cols> <rows> | icon <cutout.png> <out.webp> | art <cutout.png> <out.webp> [maxSide] | portrait <cutout.png> <out.webp> [size]");
  process.exit(1);
}
