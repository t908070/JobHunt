import type { ResumeData } from "@jobhunt/shared";
import { parseLocation } from "@jobhunt/sources";
import type { ResumeText } from "./types";

/**
 * Free, rule-based resume parser for English and Traditional Chinese resumes.
 *
 * It finds section headings, then reads each section with patterns for dates,
 * schools, degrees, company names and job titles. It is good at contact
 * details, education and skills, and usually right on work history; the user
 * reviews the result before saving, so a wrong guess costs a quick edit.
 * Two-column layouts are its weak spot, since PDF text order mixes the columns.
 */

type SectionKey = "summary" | "work" | "education" | "skills" | "languages" | "certifications" | "other";

const HEADINGS: [SectionKey, RegExp][] = [
  ["summary", /^((professional|career) )?(summary|profile|objective)$|^about( me)?$|^(自我介紹|簡介|個人簡介|自傳|關於我|個人摘要)$/i],
  [
    "work",
    /^((work|professional|relevant|employment) )?(experience|history)s?$|^employment( history)?$|^internships?$|^(工作|實習|專業|相關)?(經歷|經驗)$/i,
  ],
  ["education", /^(education|academic background|educational background)$|^(學歷|教育背景|教育程度|學經歷)$/i],
  [
    "skills",
    /^((technical|core|key|professional) )?(skills|competencies)( & tools| and tools)?$|^(technologies|tools|tech stack)$|^(技能|專長|專業技能|技術能力|電腦技能|技能專長)$/i,
  ],
  ["languages", /^(languages?|language skills|language proficiency)$|^(語言|語言能力|外語能力)$/i],
  ["certifications", /^(certifications?|certificates?|licen[sc]es?( (&|and) certifications?)?)$|^(證照|證書|專業證照|證照與證書)$/i],
  [
    "other",
    /^(projects?|project experience|personal projects|awards?|honors?( (&|and) awards)?|activities|extracurricular activities|publications|volunteer(ing| experience)?|interests|references|leadership)$|^(專案|專案經驗|作品集?|獲獎|得獎|榮譽|社團|社團經驗|課外活動|著作|志工|興趣|其他)$/i,
  ],
];

const MON = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const YEAR = "(?:19|20)\\d{2}";
const DATE = `(?:${MON}\\s*,?\\s*${YEAR}|${YEAR}\\s*[./\\-年]\\s*\\d{1,2}\\s*月?|\\d{1,2}\\s*/\\s*${YEAR}|${YEAR}\\s*年?)`;
const PRESENT = "(?:present|current|now|today|至今|迄今|現在|目前)";
const RANGE_RE = new RegExp(`(${DATE})\\s*(?:-|–|—|~|～|－|to|至)\\s*(${DATE}|${PRESENT})`, "i");
const SINGLE_RE = new RegExp(`(${DATE})`, "i");
const PRESENT_RE = new RegExp(`^${PRESENT}$`, "i");

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Mar 2022", "2022/3", "2022年3月", "03/2022" → "2022-03"; "2022" → "2022". */
export function normalizeDate(s: string): string | null {
  const t = s.trim().toLowerCase();
  let m = t.match(new RegExp(`^(${MON})\\s*,?\\s*(${YEAR})$`, "i"));
  if (m) {
    const month = MONTHS.indexOf(m[1]!.slice(0, 3)) + 1;
    return `${m[2]}-${String(month).padStart(2, "0")}`;
  }
  m = t.match(new RegExp(`^(${YEAR})\\s*[./\\-年]\\s*(\\d{1,2})\\s*月?$`));
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}`;
  m = t.match(new RegExp(`^(\\d{1,2})\\s*/\\s*(${YEAR})$`));
  if (m) return `${m[2]}-${m[1]!.padStart(2, "0")}`;
  m = t.match(new RegExp(`^(${YEAR})\\s*年?$`));
  return m ? m[1]! : null;
}

interface Dates {
  startDate: string | null;
  endDate: string | null;
  current: boolean;
  /** The text with the dates removed. */
  rest: string;
}

function takeDates(text: string): Dates | null {
  const r = text.match(RANGE_RE);
  if (r) {
    const current = PRESENT_RE.test(r[2]!.trim());
    return {
      startDate: normalizeDate(r[1]!),
      endDate: current ? null : normalizeDate(r[2]!),
      current,
      rest: text.replace(r[0], " "),
    };
  }
  const s = text.match(SINGLE_RE);
  if (s) return { startDate: null, endDate: normalizeDate(s[1]!), current: false, rest: text.replace(s[0], " ") };
  return null;
}

const hasDate = (line: string) => RANGE_RE.test(line) || SINGLE_RE.test(line);

const BULLET_RE = /^\s*(?:[•·●▪◦‣■□►▶✓✔\-–*]|\d+[.)、])\s*/;
const isBullet = (line: string) => BULLET_RE.test(line) && !/^\s*-?\d{4}/.test(line);
const stripBullet = (line: string) => line.replace(BULLET_RE, "").trim();

// Words like "software" or "systems" are left out: they appear in job titles too.
const COMPANY_RE =
  /\b(inc|llc|ltd|limited|co|corp|corporation|company|companies|technologies|labs?|studios?|group|bank|university|hospital|agency|partners|foundation|institute|center|centre|insurance|academia)\b\.?|公司|集團|銀行|科技|有限|大學|醫院|工作室|事務所|研究院|基金會/i;
const TITLE_RE =
  /\b(engineer|developer|manager|intern|analyst|designer|scientist|consultant|specialist|lead|director|architect|assistant|associate|officer|administrator|coordinator|representative|researcher|teacher|programmer|product owner|founder|co-founder|head|vp|president|executive|accountant|marketer|writer|editor|technician|sre|devops|pm)\b|工程師|經理|實習|設計師|專員|助理|主管|分析師|顧問|研究員|業務|總監|組長|老師|講師|副理|協理|主任|專案管理|創辦人|會計|行銷|編輯|技術員/i;
const SCHOOL_RE = /\b(university|college|institute|school|academy|polytechnic)\b|大學|學院|高中|高職|研究所|科大|專科/i;
const DEGREE_RE =
  /(?<![A-Za-z])(Ph\.?\s?D\.?|Doctor(?:ate)?(?: of [A-Z][A-Za-z]*(?: (?:and |& )?[A-Z][A-Za-z]*)*)?|M\.?B\.?A\.?|M\.?S\.?c?\.?|M\.?A\.?|M\.?Eng\.?|Master(?:'s)?(?: of [A-Z][A-Za-z]*(?: (?:and |& )?[A-Z][A-Za-z]*)*)?|B\.?S\.?c?\.?|B\.?A\.?|B\.?Eng\.?|Bachelor(?:'s)?(?: of [A-Z][A-Za-z]*(?: (?:and |& )?[A-Z][A-Za-z]*)*)?|Associate(?:'s)? Degree)(?![A-Za-z])|博士|碩士|學士|副學士/;
const CJK = /[㐀-鿿]/;
const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE_RE =
  /(?:\+?886[\s-]?\(?0?\)?9\d{2}[\s-]?\d{3}[\s-]?\d{3})|(?:\b09\d{2}[\s-]?\d{3}[\s-]?\d{3}\b)|(?:\+886[\s-]?\d{1,2}[\s-]?\d{3,4}[\s-]?\d{4})|(?:(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})/;
const URL_RE =
  /(?:https?:\/\/[^\s|,;]+)|(?:(?:www\.)?(?:linkedin\.com\/in|github\.com|gitlab\.com|behance\.net|dribbble\.com|medium\.com)\/[^\s|,;]+)/gi;

/** Splits a header line into its pieces: "Title | Company — City" → three pieces. */
function pieces(text: string): string[] {
  let parts = text
    .split(/\s*(?:\||｜| — | – | - | · | • |\s@\s|\sat\s)\s*/i)
    .map((p) => p.replace(/^[,，、()（）\s]+|[,，、()（）\s]+$/g, "").trim())
    .filter(Boolean);
  if (parts.length === 1 && CJK.test(parts[0]!) && /\s/.test(parts[0]!)) parts = parts[0]!.split(/\s+/);
  if (parts.length === 1 && /,\s/.test(parts[0]!) && !COMPANY_RE.test(parts[0]!.split(",").slice(1).join(","))) {
    parts = parts[0]!.split(/,\s*/);
  }
  return parts;
}

const SPOKEN_LANGUAGE_RE =
  /\b(english|mandarin|chinese|cantonese|taiwanese|japanese|korean|spanish|french|german|portuguese|italian|vietnamese|thai|indonesian|hindi|arabic|russian|native|fluent|bilingual|conversational|proficient|intermediate|basic)\b|中文|英文|英語|日文|日語|韓文|台語|粵語|母語|流利|精通|中等|TOEIC|IELTS|TOEFL|JLPT|N[1-5]\b/i;

function headingOf(line: string): { key: SectionKey; rest: string } | null {
  const [left, ...right] = line.split(/[:：]/);
  if (left!.length > 40 || (!right.length && line.length > 40)) return null;
  // Letter-spaced headings: "E X P E R I E N C E".
  const candidate = left!
    .replace(/^(?:[A-Za-z] )+[A-Za-z]$/, (m) => m.replace(/ /g, ""))
    .replace(/[\s|]+$/g, "")
    .replace(/^[\s#■●▍|]+/, "")
    .trim();
  for (const [key, re] of HEADINGS) {
    if (re.test(candidate)) return { key, rest: right.join(":").trim() };
  }
  return null;
}

function splitSections(lines: string[]) {
  const header: string[] = [];
  const sections: { key: SectionKey; lines: string[] }[] = [];
  for (const line of lines) {
    const h = headingOf(line);
    const current = sections[sections.length - 1]?.key;
    // "Languages: Go, Python" inside Skills means programming languages, not spoken ones.
    if (h && h.rest && h.key === "languages" && current === "skills" && !SPOKEN_LANGUAGE_RE.test(h.rest)) {
      sections[sections.length - 1]!.lines.push(line);
    } else if (h) {
      sections.push({ key: h.key, lines: h.rest ? [h.rest] : [] });
    } else if (sections.length) {
      sections[sections.length - 1]!.lines.push(line);
    } else {
      header.push(line);
    }
  }
  const get = (key: SectionKey) => sections.filter((s) => s.key === key).flatMap((s) => s.lines);
  return { header, get, found: sections.length > 0 };
}

// ───────────────────────── Basics ─────────────────────────

const COMPOUND_SURNAMES = ["歐陽", "司馬", "諸葛", "上官", "張簡", "范姜", "司徒", "東方", "夏侯", "皇甫"];

function splitName(fullName: string): { firstName: string | null; lastName: string | null } {
  const latin = fullName.match(/[A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*)+/)?.[0];
  if (latin) {
    const words = latin.trim().split(/\s+/);
    return { firstName: words.slice(0, -1).join(" "), lastName: words[words.length - 1]! };
  }
  const cjk = fullName.match(/[㐀-鿿]{2,4}/)?.[0];
  if (cjk) {
    const surname = COMPOUND_SURNAMES.find((s) => cjk.startsWith(s) && cjk.length > 2) ?? cjk[0]!;
    return { lastName: surname, firstName: cjk.slice(surname.length) || null };
  }
  return { firstName: null, lastName: null };
}

function linkLabel(url: string) {
  const host = url.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0]!.toLowerCase();
  const known: Record<string, string> = {
    "linkedin.com": "LinkedIn",
    "github.com": "GitHub",
    "gitlab.com": "GitLab",
    "behance.net": "Behance",
    "dribbble.com": "Dribbble",
    "medium.com": "Medium",
  };
  return known[host] ?? "Website";
}

function parseBasics(header: string[], allLines: string[], pdfLinks: string[]): ResumeData["basics"] {
  const all = allLines.join("\n");
  const email = all.match(EMAIL_RE)?.[0] ?? null;
  const phone = (header.join("\n").match(PHONE_RE) ?? all.match(PHONE_RE))?.[0]?.trim() ?? null;

  const urls = new Map<string, string>();
  const addUrl = (raw: string) => {
    if (/^(mailto|tel):/i.test(raw) || EMAIL_RE.test(raw.replace(/^https?:\/\//, ""))) return;
    const url = raw.replace(/[.)\]]+$/, "");
    const key = url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "").toLowerCase();
    if (!urls.has(key)) urls.set(key, /^https?:\/\//.test(url) ? url : `https://${url}`);
  };
  for (const m of all.matchAll(URL_RE)) addUrl(m[0]);
  for (const l of pdfLinks) if (/^https?:\/\//i.test(l)) addUrl(l);
  const links = [...urls.values()].map((url) => ({ label: linkLabel(url), url }));

  // The name is the first short line that isn't contact details or a title like "Resume".
  const top = (header.length ? header : allLines).slice(0, 6);
  let fullName: string | null = null;
  let nameLine = -1;
  for (const [i, line] of top.entries()) {
    const first = line.split(" | ")[0]!.trim();
    if (!first || first.length > 40 || /\d|@|https?:|www\.|\.com/i.test(first)) continue;
    if (/^(resume|curriculum vitae|cv|履歷|履歷表|個人履歷|簡歷)$/i.test(first)) continue;
    if (TITLE_RE.test(first) && !CJK.test(first)) continue;
    fullName = first.replace(/^(姓名|name)\s*[:：]\s*/i, "");
    nameLine = i;
    break;
  }
  const { firstName, lastName } = fullName ? splitName(fullName) : { firstName: null, lastName: null };

  let city: string | null = null;
  let country: string | null = null;
  for (const [i, line] of top.entries()) {
    if (i === nameLine) continue;
    const loc = parseLocation(line.replace(EMAIL_RE, " ").replace(URL_RE, " "));
    if (loc.city || loc.country) {
      city = loc.city;
      country = loc.country;
      break;
    }
  }

  const headlineLine = top.find(
    (line, i) => i !== nameLine && line.length <= 70 && TITLE_RE.test(line) && !EMAIL_RE.test(line) && !PHONE_RE.test(line),
  );

  return {
    fullName,
    firstName,
    lastName,
    email,
    phone,
    city,
    country,
    headline: headlineLine?.split(" | ")[0]?.trim() ?? null,
    summary: null,
    links,
  };
}

// ───────────────────────── Work ─────────────────────────

/** Ends like a sentence. A final "." alone doesn't count: "Inc." and "Co." end with one too. */
const isSentence = (line: string) => /[。;；]$/.test(line) || (/\.$/.test(line) && line.trim().split(/\s+/).length >= 6);
const isShortHeaderLine = (line: string) => !isBullet(line) && line.length <= 80 && !isSentence(line);

/**
 * Splits a section into entries. Each entry is anchored on a line with a date.
 * Resumes format every entry the same way, so the first entry decides how many
 * header lines sit above the date line (e.g. company above, title + dates
 * below) and later entries follow it. That keeps the last lines of one entry's
 * description from being read as the next entry's company.
 */
function splitEntries(lines: string[]): { header: string[]; body: string[] }[] {
  // When the section has date ranges ("Jun 2020 – Jun 2022"), only ranges start
  // entries: a lone year is then part of a description ("a Head & Neck (2023) paper").
  // Long sentences never start an entry either.
  const useRanges = lines.some((l) => !isBullet(l) && RANGE_RE.test(l));
  const isAnchor = (l: string) => !isBullet(l) && l.length <= 90 && (useRanges ? RANGE_RE.test(l) : hasDate(l));
  const anchors = lines.map((l, i) => (isAnchor(l) ? i : -1)).filter((i) => i >= 0);
  if (!anchors.length) {
    // No dates: each non-bullet line starts an entry.
    const out: { header: string[]; body: string[] }[] = [];
    for (const line of lines) {
      if (isBullet(line) && out.length) out[out.length - 1]!.body.push(line);
      else if (isBullet(line)) out.push({ header: [], body: [line] });
      else out.push({ header: [line], body: [] });
    }
    return out;
  }

  const canHead = (line: string) => isShortHeaderLine(line) && !isAnchor(line);
  // A line above the date line could also be the end of the previous job's
  // description, so it must look like a company, title or place. With bullet
  // marks in the section, a short capitalized name ("Google") also counts,
  // since description lines there are bulleted or wrapped mid-sentence.
  const marked = lines.some(isBullet);
  const looksLikeHeader = (line: string) =>
    pieces(line).length >= 2 ||
    isHeaderPiece(line) ||
    (marked && /^[A-Z\u3400-\u9fff]/.test(line) && !/[.,;:]$/.test(line) && line.split(/\s+/).length <= 4);

  let above = 0;
  while (above < 2 && anchors[0]! - above > 0 && canHead(lines[anchors[0]! - above - 1]!)) above++;

  const starts: number[] = [];
  let prevEnd = 0;
  for (const [k, a] of anchors.entries()) {
    let s = a;
    while (s > prevEnd && a - s < above && canHead(lines[s - 1]!) && (k === 0 || looksLikeHeader(lines[s - 1]!))) s--;
    starts.push(s);
    prevEnd = a + 1;
  }

  return starts.map((s, k) => {
    const end = k + 1 < starts.length ? starts[k + 1]! : lines.length;
    const anchor = anchors[k]!;
    const header = lines.slice(s, anchor + 1);
    let i = anchor + 1;
    // A title or company on the line under the date line, when the header still lacks one.
    while (i < end && header.length < 3 && canHead(lines[i]!) && lines[i]!.length <= 60) {
      const joined = header.join(" | ");
      const have = pieces(takeDates(joined)?.rest ?? joined).filter((p) => !isLocation(p)).length;
      if (have >= 2 && !isHeaderPiece(lines[i]!)) break;
      // When the first job put its header above the dates, lines below are description.
      if (above > 0 && !isHeaderPiece(lines[i]!)) break;
      if (have >= 2 && header.length > 1) break;
      header.push(lines[i]!);
      i++;
    }
    return { header, body: lines.slice(i, end) };
  });
}

/** A short line that names a job title, a company or a place. */
function isHeaderPiece(line: string) {
  return line.length <= 40 && (TITLE_RE.test(line) || COMPANY_RE.test(line) || isLocation(line));
}

/**
 * Bullets become highlights. In a PDF a non-bullet line usually continues the
 * previous one (line wrap); in a DOCX every paragraph stands alone.
 */
function toHighlights(body: string[], mergeWrapped: boolean): string[] {
  const out: string[] = [];
  for (const line of body) {
    if (!mergeWrapped || isBullet(line) || !out.length || /[.。!！]$/.test(out[out.length - 1]!)) out.push(stripBullet(line));
    else out[out.length - 1] += (CJK.test(line[0]!) ? "" : " ") + line.trim();
  }
  return out.filter(Boolean);
}

function isLocation(piece: string) {
  if (piece.length > 40 || COMPANY_RE.test(piece) || TITLE_RE.test(piece)) return false;
  const loc = parseLocation(piece);
  return Boolean(loc.city || loc.country || loc.remoteType);
}

function parseWork(lines: string[], mergeWrapped: boolean): ResumeData["work"] {
  return splitEntries(lines)
    .map(({ header, body }) => {
      const joined = header.join(" | ");
      const dates = takeDates(joined) ?? { startDate: null, endDate: null, current: false, rest: joined };
      let parts = pieces(dates.rest);
      const location = parts.find(isLocation) ?? null;
      parts = parts.filter((p) => p !== location);

      // "Software Engineer, Example Tech Co.": split on commas that don't start a suffix like ", Ltd."
      if (!parts.some((p) => TITLE_RE.test(p) && !COMPANY_RE.test(p))) {
        parts = parts.flatMap((p) => p.split(/,\s+(?!(?:inc|llc|ltd|co|corp|limited)\b)/i));
      }
      let title = parts.find((p) => TITLE_RE.test(p) && !COMPANY_RE.test(p)) ?? null;
      let company = parts.find((p) => p !== title && COMPANY_RE.test(p)) ?? null;
      const others = parts.filter((p) => p !== title && p !== company);
      if (!company) company = others.shift() ?? null;
      if (!title) title = others.shift() ?? null;
      // "Academia Sinica – CKIP Lab": the rest of the company's own line is part of its name.
      if (company) {
        const line = header.find((l) => l.includes(company!));
        const sameLine = line ? pieces(takeDates(line)?.rest ?? line) : [];
        const extra = others.filter((p) => sameLine.includes(p));
        if (extra.length) {
          company = sameLine.filter((p) => p === company || extra.includes(p)).join(" – ");
        }
      }

      return {
        company: company ?? "",
        title: title ?? "",
        location,
        startDate: dates.startDate,
        endDate: dates.endDate,
        current: dates.current,
        highlights: toHighlights(body, mergeWrapped),
      };
    })
    .filter((w) => w.company || w.title);
}

// ───────────────────────── Education ─────────────────────────

function parseEducation(lines: string[]): ResumeData["education"] {
  const entries: string[][] = [];
  for (const line of lines) {
    if (isBullet(line) && entries.length) continue; // coursework, honors
    if (SCHOOL_RE.test(line) || !entries.length) entries.push([line]);
    else entries[entries.length - 1]!.push(line);
  }

  return entries
    .map((entry) => {
      const text = entry.join(" | ");
      const dates = takeDates(text);
      const rest = dates?.rest ?? text;
      const gpa = rest.match(/GPA\s*[:：]?\s*([\d.]+\s*(?:\/\s*[\d.]+)?)/i)?.[1]?.replace(/\s/g, "") ?? null;
      const clean = rest.replace(/GPA\s*[:：]?\s*[\d.]+\s*(?:\/\s*[\d.]+)?/i, " ");
      const parts = pieces(clean);

      let school = parts.find((p) => SCHOOL_RE.test(p)) ?? parts[0] ?? "";
      // "National Taiwan University, B.S. Computer Science": the degree is not part of the school.
      const inSchool = school.match(DEGREE_RE);
      if (inSchool?.index) school = school.slice(0, inSchool.index).replace(/[,，\s]+$/, "");
      let field: string | null = null;
      // "國立臺灣大學資訊工程學系" → school + department.
      const zh = school.match(/^(.*?(?:大學|學院|科大))\s*(.+?(?:學系|系|研究所|學程|學位學程))$/);
      if (zh) {
        school = zh[1]!;
        field = zh[2]!;
      }

      const degreeMatch = clean.match(DEGREE_RE);
      const degree = degreeMatch?.[0]?.trim() ?? null;
      if (!field) {
        const afterDegree = degreeMatch ? clean.slice(clean.indexOf(degreeMatch[0]) + degreeMatch[0].length) : "";
        field =
          afterDegree.match(/^\s*(?:in\b|of\b|,)?\s*([A-Za-z][A-Za-z &/-]+?)(?=\s*(?:\||,|$))/)?.[1]?.trim() ??
          parts.find((p) => p !== school && /(學系|系|研究所|學程)$/.test(p)) ??
          null;
      }

      // "Master of Computer Science" names its field too.
      if (!field && degree && !/^(Master|Bachelor|Doctor)\w*(?:'s)? of (Science|Arts)$/i.test(degree)) {
        field = degree.match(/ of (.+)$/)?.[1] ?? null;
      }
      return { school: school.trim(), degree, field, startDate: dates?.startDate ?? null, endDate: dates?.endDate ?? null, gpa };
    })
    .filter((e) => e.school);
}

// ───────────────────────── Lists ─────────────────────────

function parseSkills(lines: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of lines) {
    // Drop category labels: "Frontend: React, Vue".
    const line = stripBullet(raw).replace(/^[^:：]{1,25}[:：]\s*/, "");
    for (const item of line.split(/[,，、;；|•·]|\s{2,}/)) {
      const s = item.trim().replace(/[.。]$/, "");
      if (!s || s.length > 40 || seen.has(s.toLowerCase())) continue;
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out;
}

function parseLanguages(lines: string[]): ResumeData["languages"] {
  return lines
    .flatMap((l) => stripBullet(l).split(/[,，、;；|]/))
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.match(/^(.+?)\s*[(（:：\-–]\s*(.+?)[)）]?$/);
      return m ? { language: m[1]!.trim(), proficiency: m[2]!.trim() } : { language: s, proficiency: null };
    });
}

function parseCertifications(lines: string[]): ResumeData["certifications"] {
  return lines
    .map(stripBullet)
    .filter(Boolean)
    .map((line) => {
      const dates = takeDates(line);
      const [name, issuer] = pieces(dates?.rest ?? line);
      return { name: name ?? line, issuer: issuer ?? null, date: dates?.endDate ?? dates?.startDate ?? null };
    });
}

export function parseResumeText({ lines, links, kind = "pdf" }: ResumeText): ResumeData {
  const { header, get, found } = splitSections(lines);
  const basics = parseBasics(found ? header : lines.slice(0, 6), lines, links);
  const summary = get("summary").join(" ").trim();
  return {
    basics: { ...basics, summary: summary || null },
    work: parseWork(get("work"), kind === "pdf"),
    education: parseEducation(get("education")),
    skills: parseSkills(get("skills")),
    languages: parseLanguages(get("languages")),
    certifications: parseCertifications(get("certifications")),
  };
}
