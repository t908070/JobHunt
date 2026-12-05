import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Where uploaded files live. Local disk for development; swap the two
 * functions for Supabase Storage or S3 when deploying (keys stay the same).
 */
const ROOT = path.resolve(process.env.UPLOAD_DIR || ".data/uploads");

function resolveKey(key: string) {
  const full = path.resolve(ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export async function putFile(key: string, bytes: Uint8Array) {
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

export async function getFile(key: string) {
  return readFile(resolveKey(key));
}
