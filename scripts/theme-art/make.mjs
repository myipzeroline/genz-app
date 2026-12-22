// Paints the site's game icons and art in each theme family's colour (public/theme-art/<set>/<family>/...),
// from the original red-and-gold set in ./source: saturated reds take the family's colour; gold, skin, white
// and black stay as painted, and the paint's shading is kept. Run: node scripts/theme-art/make.mjs [sheet <png>]
//
// Where ./source comes from (all the owner's pictures):
// - the sister site PussyMobi (its public/icons and src/assets/art), at the owner's request on 2026-12-21:
//   the icons calendar, chat, crown, fire, gift, handshake, home, money-bag, slot-machine, sparkle, trophy,
//   wallet and wheel; the objects calendar, chest, coins, crown, gifts, megaphone, palace, trophy and wheel;
//   and the scenes: the night skyline (the footer's horizon), the stage (the weekly podium stands on it) and
//   the welcome (the god of wealth and the lucky cat over the sign-up card), the last two on 2026-12-22;
// - the owner's earlier Kick789 member site (commit 674a100 of this repository): the other icons (card,
//   casino, coin, fishing, the medals, party, poker, sport) and the objects envelope, games, handshake and
//   wallet.
//
// The families (which themes use which is in src/lib/theme-art.ts): red keeps the paint; violet is the logo's
// violet; pink is a lighter hot pink; green a darker emerald; blue a royal blue; black is graphite, where the
// fire keeps its flame. Faces keep their paint (the card icon's people and hands, the welcome's god and
// cat), and on the card icon only strongly saturated warm reds move.
//
// Takes about five minutes; check the result with the sheet mode. The set lands in public/theme-art/<hash>,
// named after its pictures, and the name is written to src/lib/theme-art-set.ts: a repainted set gets new
// addresses, since the image optimizer keeps its copies for a week and browsers keep the files for a day.
import sharp from "sharp";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ROOT = path.join(__dirname, "../..");
const SOURCE = path.join(__dirname, "source");
const OUT = path.join(ROOT, "public/theme-art");
const SET_MODULE = path.join(ROOT, "src/lib/theme-art-set.ts");

/**
 * Parts that keep their paint, as boxes in fractions of the picture, [left, top, right, bottom], kept tight
 * so nothing red around them stays red: faces and hands (lips and blush are the same red as the clothes)
 * and the stage's wooden floor between the curtains.
 */
const KEEP = {
  "icons/card.webp": [
    [0.3, 0.17, 0.63, 0.56],
    [0.6, 0.52, 0.82, 0.78],
  ],
  "scenes/scene-welcome.webp": [[0.07, 0.33, 0.21, 0.58]], // the god of wealth's face
  "scenes/scene-stage.webp": [[0.1, 0.83, 0.9, 1]],
};

/** Pictures where skin shading itself runs into warm reds: there only strongly saturated warm reds move. */
const STRICT = new Set(["icons/card.webp", "scenes/scene-welcome.webp"]);

/** Pictures whose light, soft pinks are skin, blush or a cat's ears, not paint: those stay as painted. */
const SOFT = new Set(["scenes/scene-welcome.webp"]);

/** Pieces a family leaves as painted: a fire in graphite looks out. */
const AS_PAINTED = { black: ["icons/fire.webp"] };

/** How each family paints the original's reds (HSV): a hue, and how saturation and value move. Red keeps the original. */
const FAMILIES = {
  red: null,
  violet: { hue: 272, spread: 0.4, s: 0.95, v: 0.92 },
  pink: { hue: 326, spread: 0.3, s: 0.82, v: 1.0 },
  green: { hue: 150, spread: 0.35, s: 0.88, v: 0.82 },
  blue: { hue: 222, spread: 0.35, s: 0.9, v: 0.95 },
  black: { hue: 260, spread: 0, s: 0.12, v: 0.38, lift: 0.08 },
};

function rgb2hsv(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
function hsv2rgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

/**
 * A painted red (or the magenta of a glow round one). On a strict picture, warm reds only when strongly
 * saturated, so skin shading stays. `dark` is the least value counted: an icon's near-black outlines stay as
 * drawn, while a scene's darkest reds (the shadows of its backdrop) take the colour like the rest.
 */
const isRed = (h, s, v, strict, dark) => v >= dark && (h >= 300 || h <= 5 ? s >= 0.42 : h <= 16 && s >= (strict ? 0.6 : 0.42));

async function paint(rel, family) {
  const p = AS_PAINTED[family]?.includes(rel) ? null : FAMILIES[family];
  const { data, info } = await sharp(path.join(SOURCE, rel)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const keep = (KEEP[rel] ?? []).map(([l, t, r, b]) => [l * info.width, t * info.height, r * info.width, b * info.height]);
  const strict = STRICT.has(rel), soft = SOFT.has(rel), dark = rel.startsWith("scenes/") ? 0.02 : 0.12;
  if (p)
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const [h, s, v] = rgb2hsv(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
      // Reds, and the magenta of the glows painted round them (the roulette's), take the family's colour.
      if (!isRed(h, s, v, strict, dark)) continue;
      if (soft && v >= 0.72 && s <= 0.55) continue;
      if (keep.length) {
        const x = (i / 4) % info.width, y = Math.floor(i / 4 / info.width);
        if (keep.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b)) continue;
      }
      // The red's offset from its centre (345°) keeps the paint's warm and cool turns in the new colour.
      const offset = h >= 300 ? h - 345 : h + 15;
      const [r, g, b] = hsv2rgb(p.hue + offset * p.spread, Math.min(1, s * p.s), Math.min(1, (p.lift ?? 0) + v * p.v));
      data[i] = Math.round(r * 255);
      data[i + 1] = Math.round(g * 255);
      data[i + 2] = Math.round(b * 255);
    }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
}

(async () => {
  const [mode, sheet] = process.argv.slice(2);
  const sets = ["icons", "art", "scenes"].map((dir) => [dir, fs.readdirSync(path.join(SOURCE, dir)).filter((f) => f.endsWith(".webp")).sort()]);
  if (mode === "sheet") {
    // A contact sheet of a few pieces in every family, on the site's dark ground (for checking the colours);
    // SIZE sets the tile's side in pixels (110 by default; larger to look at faces in a scene).
    const pick = (process.env.PICK ?? "icons/home.webp,icons/gift.webp,icons/wallet.webp,icons/crown.webp,icons/slot-machine.webp,icons/casino.webp,icons/chat.webp,art/obj-wheel.webp,art/obj-chest.webp").split(",");
    const families = Object.keys(FAMILIES);
    const size = Number(process.env.SIZE) || 110, step = size + 8;
    const tiles = [];
    for (const [row, family] of families.entries())
      for (const [col, f] of pick.entries())
        tiles.push({ input: await (await paint(f, family)).resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), left: 8 + col * step, top: 8 + row * step });
    await sharp({ create: { width: 8 + pick.length * step, height: 8 + families.length * step, channels: 4, background: "#140f1c" } }).composite(tiles).png().toFile(sheet);
    return;
  }
  // Painted into a staging folder first, so the site keeps the current set until the new one is whole.
  const stage = path.join(OUT, ".new");
  fs.rmSync(stage, { recursive: true, force: true });
  let n = 0;
  for (const family of Object.keys(FAMILIES))
    for (const [dir, files] of sets) {
      const out = path.join(stage, family, dir);
      fs.mkdirSync(out, { recursive: true });
      for (const f of files) {
        await (await paint(`${dir}/${f}`, family)).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(path.join(out, f));
        n++;
      }
    }
  // The set is named after its pictures (the same pictures, the same name), and older sets go.
  const hash = createHash("sha256");
  for (const rel of fs.readdirSync(stage, { recursive: true }).filter((f) => f.endsWith(".webp")).sort())
    hash.update(`${rel}\0`).update(fs.readFileSync(path.join(stage, rel)));
  const set = hash.digest("hex").slice(0, 8);
  if (fs.existsSync(path.join(OUT, set))) fs.rmSync(stage, { recursive: true });
  else fs.renameSync(stage, path.join(OUT, set));
  for (const entry of fs.readdirSync(OUT)) if (entry !== set) fs.rmSync(path.join(OUT, entry), { recursive: true, force: true });
  fs.writeFileSync(
    SET_MODULE,
    `// Written by scripts/theme-art/make.mjs: the folder of public/theme-art holding the current paint set, named after its pictures.\nexport const ART_SET = "${set}";\n`,
  );
  console.log(`${n} files in public/theme-art/${set}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
