import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { run } from "@/server/db";

/**
 * Transfer slips go into the `media` table (kind 'slip', owner = the member), where the back office
 * reads them on its finance page. Resized to fit 1600 px and saved as WebP, like the back office
 * saves its own uploads.
 */
export const MAX_SLIP_BYTES = 8 * 1024 * 1024;

function detectImageType(bytes: Uint8Array): "png" | "jpg" | "webp" | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length >= 12) {
    const tag = (from: number) => String.fromCharCode(...bytes.slice(from, from + 4));
    if (tag(0) === "RIFF" && tag(8) === "WEBP") return "webp";
  }
  return null;
}

export type SlipResult = { ok: true; name: string } | { ok: false; error: "empty" | "tooBig" | "type" | "corrupt" };

export async function saveSlip(file: File | null, ownerId: number): Promise<SlipResult> {
  if (!file || file.size === 0) return { ok: false, error: "empty" };
  if (file.size > MAX_SLIP_BYTES) return { ok: false, error: "tooBig" };
  const input = new Uint8Array(await file.arrayBuffer());
  if (!detectImageType(input)) return { ok: false, error: "type" };
  let bytes: Buffer;
  try {
    bytes = await sharp(input, { failOn: "error", limitInputPixels: 50_000_000 })
      .autoOrient()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return { ok: false, error: "corrupt" };
  }
  const name = `slip-${randomBytes(8).toString("hex")}.webp`;
  await run(
    "INSERT INTO media (name, kind, mime, size, bytes, owner_id, created_at) VALUES (?, 'slip', 'image/webp', ?, ?, ?, ?)",
    name,
    bytes.length,
    bytes,
    ownerId,
    Date.now(),
  );
  return { ok: true, name };
}
