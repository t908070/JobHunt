import type { CompanyType } from "@jobhunt/shared";

/**
 * Company trust scoring.
 *
 * The problem: some companies (often staffing or training-and-placement firms)
 * post large numbers of near-identical jobs and fill whole pages of results.
 * We don't accuse anyone of being fake. We classify *what kind* of company is
 * posting and let users choose; by default search shows direct employers.
 *
 * Signals are kept with the score, so every decision can be explained and
 * corrected (companies.trustSignals, companies.verified).
 */

export interface TrustSignal {
  signal: string;
  delta: number;
  detail?: string;
}

const STAFFING_PATTERNS: [RegExp, string][] = [
  [/\bon behalf of (our|a) client\b/i, "on_behalf_of_client"],
  [/\bour client\b/i, "our_client"],
  [/\b(staffing|recruiting) (agency|firm|company)\b/i, "self_described_staffing"],
  [/\b(c2c|corp[- ]to[- ]corp)\b/i, "c2c"],
  [/\bw2 only\b/i, "w2_only"],
  [/人力派遣|派遣人員|派遣工作/, "zh_dispatch"],
  [/代徵|代客戶徵才|獵頭/, "zh_headhunter"],
];

const TRAINING_PATTERNS: [RegExp, string][] = [
  [/\b(training|train) (and|&) placement\b/i, "training_placement"],
  [/\b(free|paid|comprehensive) training (program|provided)\b/i, "training_program"],
  [/\b(opt|cpt|stem opt)\b.*\b(welcome|candidates|students)\b/i, "opt_cpt_targeting"],
  [/\bbench (sales|marketing)\b/i, "bench_marketing"],
  [/\bmarketing (your|the candidate'?s?) (profile|resume)\b/i, "resume_marketing"],
];

export function signalsFromDescription(text: string): { signals: TrustSignal[]; typeHint: CompanyType | null } {
  const signals: TrustSignal[] = [];
  let staffing = 0;
  let training = 0;
  for (const [re, name] of STAFFING_PATTERNS) {
    if (re.test(text)) {
      signals.push({ signal: `staffing:${name}`, delta: -10 });
      staffing++;
    }
  }
  for (const [re, name] of TRAINING_PATTERNS) {
    if (re.test(text)) {
      signals.push({ signal: `training:${name}`, delta: -15 });
      training++;
    }
  }
  const typeHint: CompanyType | null =
    training >= 2 ? "training_placement" : staffing >= 2 ? "staffing_agency" : null;
  return { signals, typeHint };
}

/**
 * Template spam: many postings that are near-copies of each other across
 * different titles/locations. ratio = near-duplicate postings / postings.
 * Only apply to companies NOT on our curated list: real employers also share
 * boilerplate across roles (measured on Stripe's board), so this signal is weak
 * on its own and must not hurt companies we've already confirmed.
 */
export function signalFromTemplateRatio(postings: number, nearDuplicatePostings: number): TrustSignal | null {
  if (postings < 10) return null;
  const ratio = nearDuplicatePostings / postings;
  if (ratio >= 0.6) return { signal: "template_postings", delta: -25, detail: `${Math.round(ratio * 100)}% near-identical` };
  return null;
}

/** We picked this company and crawl its own ATS board: it's a direct employer. */
export const CURATED_ATS_SIGNAL: TrustSignal = { signal: "curated_company_ats", delta: 40 };

export const TRUST_BASE = 50;
/** Search hides companies below this unless the user opts in. */
export const TRUST_THRESHOLD = 30;

export function scoreFromSignals(signals: TrustSignal[]): number {
  const total = signals.reduce((s, x) => s + x.delta, TRUST_BASE);
  return Math.max(0, Math.min(100, total));
}

/** Combines signals into a type. A verified type set by a person always wins. */
export function classifyCompany(input: {
  verifiedType?: CompanyType | null;
  fromCuratedAts: boolean;
  descriptions: string[];
}): { companyType: CompanyType; trustScore: number; signals: TrustSignal[] } {
  const signals: TrustSignal[] = [];
  if (input.fromCuratedAts) signals.push(CURATED_ATS_SIGNAL);

  const hints: Record<string, number> = {};
  const seen = new Set<string>();
  for (const d of input.descriptions) {
    const r = signalsFromDescription(d);
    for (const s of r.signals) {
      // Count each kind of signal once per company, not once per posting.
      if (!seen.has(s.signal)) {
        seen.add(s.signal);
        signals.push(s);
      }
    }
    if (r.typeHint) hints[r.typeHint] = (hints[r.typeHint] ?? 0) + 1;
  }

  const majority = Math.ceil(input.descriptions.length / 2);
  const companyType: CompanyType =
    input.verifiedType ??
    ((hints.training_placement ?? 0) >= majority && majority > 0
      ? "training_placement"
      : (hints.staffing_agency ?? 0) >= majority && majority > 0
        ? "staffing_agency"
        : input.fromCuratedAts
          ? "direct_employer"
          : "unknown");

  return { companyType, trustScore: scoreFromSignals(signals), signals };
}
