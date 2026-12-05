import { createHash } from "node:crypto";

/**
 * Repost detection, two layers:
 *
 * 1. fingerprint: exact identity of a role (company + normalized title + place).
 *    A repost with a new source ID but the same role gets the same fingerprint.
 * 2. SimHash of the description: catches reposts whose title was tweaked
 *    ("Software Engineer" → "Software Engineer, Backend") but whose text is the same.
 *    Two descriptions are near-duplicates when their hashes differ in few bits.
 */

export function jobFingerprint(parts: {
  normalizedCompany: string;
  normalizedTitle: string;
  country: string | null;
  city: string | null;
}): string {
  const key = [parts.normalizedCompany, parts.normalizedTitle, parts.country ?? "", (parts.city ?? "").toLowerCase()].join("|");
  return createHash("sha256").update(key).digest("hex");
}

/** Word tokens for Latin text, character bigrams for CJK (no spaces between words). */
function shingles(text: string): string[] {
  const t = text.normalize("NFKC").toLowerCase();
  const out: string[] = [];
  const words = t.match(/[\p{Script=Latin}\p{N}]+/gu) ?? [];
  for (let i = 0; i + 2 < words.length; i++) out.push(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  const cjk = (t.match(/[一-鿿]+/g) ?? []).join("");
  for (let i = 0; i + 1 < cjk.length; i++) out.push(cjk.slice(i, i + 2));
  return out;
}

function hash64(s: string): bigint {
  return createHash("sha256").update(s).digest().readBigUInt64BE(0);
}

const MASK64 = (1n << 64n) - 1n;

/** 64-bit SimHash as a signed bigint (fits Postgres bigint). */
export function simhash(text: string): bigint {
  const weights = new Array<number>(64).fill(0);
  for (const sh of shingles(text)) {
    const h = hash64(sh);
    for (let b = 0; b < 64; b++) weights[b]! += (h >> BigInt(b)) & 1n ? 1 : -1;
  }
  let v = 0n;
  for (let b = 0; b < 64; b++) if (weights[b]! > 0) v |= 1n << BigInt(b);
  return BigInt.asIntN(64, v);
}

export function hammingDistance(a: bigint, b: bigint): number {
  let x = (BigInt.asUintN(64, a) ^ BigInt.asUintN(64, b)) & MASK64;
  let n = 0;
  while (x) {
    x &= x - 1n;
    n++;
  }
  return n;
}

/** Max differing bits for two descriptions to count as the same posting. */
export const NEAR_DUPLICATE_BITS = 3;

function trigrams(s: string): Set<string> {
  const t = ` ${s} `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= t.length; i++) out.add(t.slice(i, i + 3));
  return out;
}

/** Jaccard similarity of character trigrams, 0–1 (same measure as Postgres pg_trgm). */
export function titleSimilarity(a: string, b: string): number {
  const A = trigrams(a);
  const B = trigrams(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter || 1);
}

/**
 * Measured on real boards: at 0.6, different territories ("Account Executive (Atlanta)"
 * vs "(Phoenix)") and different levels got merged. Hiding a real job is worse than
 * showing a duplicate, so we stay conservative.
 */
export const REPOST_TITLE_SIMILARITY = 0.85;

const SENIORITY_RE = /\b(intern|junior|jr|associate|senior|sr|staff|principal|lead|head|director|manager|vp|ii|iii|iv)\b/g;

function seniorityKey(title: string): string {
  return [...new Set(title.match(SENIORITY_RE) ?? [])].sort().join(",");
}

/**
 * Decides whether a new posting is a repost of an existing job of the same company
 * when the fingerprint differs. Description similarity alone is NOT enough:
 * measured on real boards, different roles at one company often share most of
 * their text (company intro, benefits). So we require a similar title, the same
 * place, and a near-identical description.
 */
export function isLikelyRepost(
  a: { normalizedTitle: string; country: string | null; city: string | null; simhash: bigint },
  b: { normalizedTitle: string; country: string | null; city: string | null; simhash: bigint },
): boolean {
  if (a.country !== b.country) return false;
  // Without a known city we can't tell territories apart: leave those to the exact fingerprint.
  if (!a.city || !b.city || a.city.toLowerCase() !== b.city.toLowerCase()) return false;
  if (seniorityKey(a.normalizedTitle) !== seniorityKey(b.normalizedTitle)) return false;
  if (titleSimilarity(a.normalizedTitle, b.normalizedTitle) < REPOST_TITLE_SIMILARITY) return false;
  return hammingDistance(a.simhash, b.simhash) <= NEAR_DUPLICATE_BITS;
}
