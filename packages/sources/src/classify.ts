import type { JobFunction, Seniority } from "@jobhunt/shared";

/**
 * Job function and seniority from the job title, by keyword rules in English
 * and Chinese. Titles are short and formulaic, so rules get most of them right;
 * a title no rule matches is "other" / "mid".
 */
export function classifyTitle(title: string): { jobFunction: JobFunction; seniority: Seniority } {
  const t = title.normalize("NFKC").replace(/\s+/g, " ").trim();
  return { jobFunction: jobFunction(t), seniority: seniority(t) };
}

// ───────────────────────── Function ─────────────────────────

// The first matching rule wins, so the order matters: "Technical Program Manager"
// is program before it is product or software, "Sales Engineer" is sales.
const FUNCTION_RULES: [JobFunction, RegExp][] = [
  ["legal", /\b(legal|counsel|attorney|lawyer|paralegal|compliance|privacy officer|government relations|government affairs|public affairs|public policy|policy)\b|法務|律師|法遵|專利|政策/i],
  ["hr", /\b(recruit\w*|talent acquisition|sourcer|human resources|hr|hrbp|people|payroll|compensation|benefits|l&d|learning and development)\b|人資|人力資源|招募|招聘/i],
  ["finance", /\b(financ\w*|fp&a|accounting|accountant|accounts (payable|receivable)|tax|audit\w*|treasury|controller|bookkeep\w*|billing analyst|revenue accountant|investor relations)\b|財務|會計|稅務|稽核|出納/i],
  ["hardware", /\b(hardware|firmware|asic|fpga|rtl|vlsi|soc|silicon|chip|analog|mixed[- ]signal|circuit|electrical|pcb|layout engineer|physical design|design verification|dft|semiconductor|process engineer|equipment engineer|yield|lithography|etch|thin film|packaging engineer|supplier quality|quality engineer|manufacturing|npi engineer|mechanical|thermal|optical|rf engineer|embedded)\b|硬體|韌體|晶片|電路|半導體|製程|設備工程|IC ?設計|類比|數位IC|佈局|封裝|良率|機構|電子工程|嵌入式/i],
  ["design", /\b(designer|design (intern|manager|lead|director)|product design|ux|user experience|user research\w*|ux research\w*|visual design|graphic design|motion design|brand design|illustrator|creative director)\b|設計|美術|視覺/i],
  ["marketing", /\bproduct marketing\b/i],
  ["program", /\b(program manager|project manager|programme manager|tpm|pmo|program management|project management|scrum master|delivery manager)\b|專案經理|專案管理/i],
  ["product", /\b(product manager|product owner|product management|product lead|head of product|vp,? product|product director|director,? product|group product|chief product)\b|產品經理|產品企劃|產品管理/i],
  ["operations", /\bdata cent(er|re)s?\b/i],
  ["data_ai", /\b(data scien\w*|data analy\w*|data engineer\w*|analytics|machine learning|ml|ai|deep learning|computer vision|nlp|llm|research scientist|applied scientist|statistic\w*|quantitative|quant|business intelligence|bi (analyst|engineer|developer)|data platform|data warehouse|data research\w*)\b|資料|數據|演算法|機器學習|人工智慧|深度學習|大數據|(?<![A-Za-z])AI(?![A-Za-z])/i],
  // Said outright, marketing beats the sales words: "Partner Marketing Manager".
  ["marketing", /\bmarketing\b|行銷/i],
  ["customer", /\b(customer success|customer support|technical support|support engineer|support specialist|customer service|customer experience|escalation|helpdesk|help desk|service desk|implementation (manager|specialist|consultant)|onboarding specialist|renewals?|client services|professional services|technical account manage\w*|support)\b|客服|客戶服務|客戶成功|技術支援/i],
  ["sales", /\b(sales\w*|account executive|account manager|ae|business development|bdr|sdr|partnerships?|channel|solutions? (engineer|architect\w*|consult\w*)|alliances?|partner (development|manager)|industry lead|proposal|rfp|commercial|sales engineer|pre[- ]?sales|customer engineer|deal (desk|strategist)|go[- ]to[- ]market|gtm|revenue|territory)\b|業務|銷售|商務開發|通路|售前/i],
  ["software", /\b(software|developer|programmer|front[- ]?end|back[- ]?end|full[- ]?stack|web|mobile|ios|android|sre|site reliability|devops|dev ops|platform engineer\w*|infrastructure|cloud engineer|systems engineer|distributed systems|security engineer|security|vulnerabilit\w*|application security|qa|quality assurance|sdet|test engineer|automation engineer|engineering manager|forward deployed|member of technical staff|mts|it|business systems|integration specialist|erp|epm|oracle|workday|salesforce (admin\w*|developer)|network engineer|database|dba|game|blockchain|smart contract|app)\b|軟體|前端|後端|全端|系統工程|網路工程|資安|資訊安全|測試工程|維運|雲端|程式|網頁|資訊工程|(?<![A-Za-z])APP(?![A-Za-z])/i],
  ["marketing", /\b(marketing|marketer|brand|growth|content|seo|sem|social media|communications?|public relations|pr|copywriter|community|analyst relations|storytelling|advoca\w*|lead management|events?|demand gen\w*|lifecycle|campaign\w*|editor|writer)\b|行銷|公關|品牌|社群|文案|企劃|編輯/i],
  ["operations", /\b(operations?|ops|supply chain|procurement|purchasing|buyer|logistics|vendor|sourcing|strategy|strategist|business analyst|planner|planning|fulfillment|warehouse|facilities|workplace|office manager|administrat\w*|executive assistant|chief of staff|bizops|program operations|trust (&|and) safety|fraud|risk|abuse|threat|investigat\w*|data cent(er|re)|real estate|food|assistant|pricing|cost analyst)\b|營運|供應鏈|採購|物流|行政|總務|助理|生管|倉儲|策略/i],
  // A plain "Engineer" with no other hint is most often a software role.
  ["software", /\bengineer(ing)?\b|工程師/i],
];

/**
 * Each part of the title in order, then the title whole. The first part names
 * the role ("Engineering Manager, Payments"); when it is only a level
 * ("Manager, Software Engineering - AI Tools") the next part does.
 */
function parts(t: string) {
  const segments = t
    .replace(/\(.*?\)|（.*?）|\[.*?\]/g, " ")
    .split(/\s[-–—|]\s|\s?[-–—]\s|,|:|;/)
    .map((x) => x.trim())
    .filter(Boolean);
  return [...segments, t];
}

function jobFunction(t: string): JobFunction {
  for (const text of parts(t)) {
    for (const [fn, re] of FUNCTION_RULES) if (re.test(text)) return fn;
  }
  return "other";
}

// ───────────────────────── Seniority ─────────────────────────

const INTERN_RE = /\b(intern|internship|co-?op|apprentice|working student)\b|實習|工讀/i;
const DIRECTOR_RE =
  /\b(director|head of|vp|svp|evp|vice president|chief|cto|ceo|cfo|coo|cmo|ciso|cpo|general manager|president)\b|協理|處長|總監|副總|總經理|執行長|技術長|財務長|營運長/i;
/** "X Manager" where X is the work, not the team: these are individual-contributor roles. */
const IC_MANAGER_RE =
  /\b(product|program|programme|project|account|accounts|success|marketing|partner|partnerships|community|territory|vendor|relationship|channel|category|brand|content|events?|campaign|social media|solutions?|technical account|delivery|release|launch|implementation|case|lifecycle|growth)\s+manager\b/i;
const MANAGER_RE = /\b(manager|management lead|supervisor)\b|經理|主管|主任(?!工程師)|課長|副理|襄理/i;
const IC_MANAGER_ZH_RE = /(產品|專案|業務|客戶|行銷|品牌|專櫃|門市)經理/;
const LEAD_RE = /\b(staff|principal|lead|leader|distinguished|fellow)\b|首席|組長|技術主管|主任工程師/i;
const SENIOR_RE = /\b(senior|sr\.?|snr)(?=\s|\b)|資深|高級/i;
const ENTRY_RE =
  /\b(junior|jr\.?|entry[- ]level|new grad\w*|graduate|early career|associate(?! (director|manager|principal|partner|general counsel))|trainee|sdr|bdr|sales development|business development representative)\b|初階|新鮮人|儲備|助理|新人|應屆/i;
/** Level numbers after the role: "Engineer II", "Analyst 3", "Software Engineer III, Payments". */
const LEVEL_NUMBER_RE = /\b(?:I{1,3}|IV|V|[1-5])\b(?=\s*$|\s*[,\-–(:|])/;

function seniority(t: string): Seniority {
  if (INTERN_RE.test(t)) return "intern";
  if (DIRECTOR_RE.test(t)) return "director";
  if ((MANAGER_RE.test(t) && !IC_MANAGER_RE.test(t) && !IC_MANAGER_ZH_RE.test(t)) || /^manager\b/i.test(t)) {
    return "manager";
  }
  if (LEAD_RE.test(t)) return "lead";
  if (SENIOR_RE.test(t)) return "senior";
  if (ENTRY_RE.test(t)) return "entry";
  const level = t.match(LEVEL_NUMBER_RE)?.[0];
  if (level) {
    const n = { I: 1, II: 2, III: 3, IV: 4, V: 5 }[level as "I"] ?? Number(level);
    return n <= 1 ? "entry" : n === 2 ? "mid" : n === 3 ? "senior" : "lead";
  }
  return "mid";
}
