import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Where uploaded files (resumes) live. With SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY set (production), in a private Supabase Storage
 * bucket; otherwise on local disk under UPLOAD_DIR (development). Keys are the
 * same either way, e.g. "resumes/<userId>/<uuid>.pdf".
 */
const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "uploads";
const useSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

export async function putFile(key: string, bytes: Uint8Array, contentType = "application/octet-stream") {
  checkKey(key);
  if (!useSupabase) {
    const full = localPath(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, bytes);
    return;
  }
  const upload = () =>
    fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${key}`, {
      method: "POST",
      headers: { ...authHeaders(), "content-type": contentType, "x-upsert": "true" },
      body: Buffer.from(bytes),
    });
  let res = await upload();
  if (!res.ok && (await bucketMissing(res))) {
    await createBucket();
    res = await upload();
  }
  if (!res.ok) throw new Error(`Storage upload failed: HTTP ${res.status} ${await res.text()}`);
}

export async function getFile(key: string): Promise<Buffer> {
  checkKey(key);
  if (!useSupabase) return readFile(localPath(key));
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/${BUCKET}/${key}`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`Storage download failed: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function authHeaders() {
  return { authorization: `Bearer ${SUPABASE_KEY}`, apikey: SUPABASE_KEY! };
}

async function bucketMissing(res: Response) {
  const body = await res.clone().text();
  return /bucket not found/i.test(body);
}

/** The bucket is created private on first upload: files are only reachable with the service key. */
async function createBucket() {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
    method: "POST",
    headers: { ...authHeaders(), "content-type": "application/json" },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: 10 * 1024 * 1024 }),
  });
  if (!res.ok && res.status !== 409) throw new Error(`Could not create storage bucket: HTTP ${res.status} ${await res.text()}`);
}

/** Keys are made by our code, but never let one climb out of its folder. */
function checkKey(key: string) {
  if (!key || key.startsWith("/") || key.split("/").some((p) => p === ".." || p === "")) throw new Error("Invalid storage key");
}

// Development only: not traced into the production bundle.
const ROOT = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || ".data/uploads");
function localPath(key: string) {
  const full = path.resolve(/*turbopackIgnore: true*/ ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Invalid storage key");
  return full;
}
