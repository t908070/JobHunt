import { describe, expect, it } from "vitest";
import { normalizeDate, parseResumeText } from "./rules";

const parse = (text: string, links: string[] = []) =>
  parseResumeText({ lines: text.split("\n").map((l) => l.trim()).filter(Boolean), links });

describe("normalizeDate", () => {
  it.each([
    ["Mar 2022", "2022-03"],
    ["September 2021", "2021-09"],
    ["2022/3", "2022-03"],
    ["2022.03", "2022-03"],
    ["2022年3月", "2022-03"],
    ["03/2022", "2022-03"],
    ["2018", "2018"],
  ])("%s → %s", (input, out) => expect(normalizeDate(input)).toBe(out));
});

describe("English resume (PDF-style lines)", () => {
  const r = parse(
    `Jordan Lee
    Software Engineer
    San Francisco, CA | jordan.lee@example.com | (415) 555-0134 | linkedin.com/in/jordanlee
    SUMMARY
    Backend engineer with 5 years of experience building payment systems.
    EXPERIENCE
    Example Payments Inc. | San Francisco, CA
    Senior Software Engineer | Jan 2022 – Present
    • Led migration of the billing service to Go, cutting p99 latency by 40%
    • Designed an idempotent retry system for card payments that handles
    10M requests a day.
    Sample Labs | Software Engineer Intern | Jun 2020 - Aug 2020
    - Built internal dashboards in React
    EDUCATION
    University of California, Berkeley | B.S. in Computer Science | 2016 - 2020 | GPA: 3.8/4.0
    SKILLS
    Languages: Go, TypeScript, Python
    Tools: PostgreSQL, Kafka, Docker, CI/CD
    CERTIFICATIONS
    AWS Certified Solutions Architect - Amazon Web Services - 2023
    LANGUAGES
    English (Native), Spanish (Conversational)`,
    ["https://github.com/jordanlee", "mailto:jordan.lee@example.com"],
  );

  it("reads contact details", () => {
    expect(r.basics).toMatchObject({
      fullName: "Jordan Lee",
      firstName: "Jordan",
      lastName: "Lee",
      email: "jordan.lee@example.com",
      phone: "(415) 555-0134",
      city: "San Francisco",
      country: "US",
      headline: "Software Engineer",
    });
    expect(r.basics.links).toEqual([
      { label: "LinkedIn", url: "https://linkedin.com/in/jordanlee" },
      { label: "GitHub", url: "https://github.com/jordanlee" },
    ]);
    expect(r.basics.summary).toMatch(/^Backend engineer/);
  });

  it("reads work history with wrapped bullets", () => {
    expect(r.work).toHaveLength(2);
    expect(r.work[0]).toMatchObject({
      company: "Example Payments Inc.",
      title: "Senior Software Engineer",
      location: "San Francisco, CA",
      startDate: "2022-01",
      endDate: null,
      current: true,
    });
    expect(r.work[0]!.highlights).toEqual([
      "Led migration of the billing service to Go, cutting p99 latency by 40%",
      "Designed an idempotent retry system for card payments that handles 10M requests a day.",
    ]);
    expect(r.work[1]).toMatchObject({ company: "Sample Labs", title: "Software Engineer Intern", startDate: "2020-06", endDate: "2020-08" });
  });

  it("reads education, skills, certifications, languages", () => {
    expect(r.education).toEqual([
      { school: "University of California, Berkeley", degree: "B.S.", field: "Computer Science", startDate: "2016", endDate: "2020", gpa: "3.8/4.0" },
    ]);
    expect(r.skills).toEqual(["Go", "TypeScript", "Python", "PostgreSQL", "Kafka", "Docker", "CI/CD"]);
    expect(r.certifications).toEqual([{ name: "AWS Certified Solutions Architect", issuer: "Amazon Web Services", date: "2023" }]);
    expect(r.languages).toEqual([
      { language: "English", proficiency: "Native" },
      { language: "Spanish", proficiency: "Conversational" },
    ]);
  });
});

describe("Chinese resume", () => {
  const r = parse(`王小明
    台北市 | 0912-345-678 | ming@example.com
    自我介紹
    三年前端開發經驗，熟悉 React 與 TypeScript。
    工作經歷
    範例科技股份有限公司 | 前端工程師 | 2022/03 - 至今
    • 負責電商後台開發，服務 2,000 家店家
    • 導入自動化測試，減少 30% 的錯誤回報
    樣本數位有限公司 軟體工程實習生 2021年7月 ~ 2021年9月
    • 撰寫資料清理程式
    學歷
    國立臺灣大學資訊工程學系 | 學士 | 2018 - 2022
    專長
    React、TypeScript、Node.js、SQL
    語言能力
    中文（母語）、英文（TOEIC 900）`);

  it("reads contact details and splits the Chinese name", () => {
    expect(r.basics).toMatchObject({
      fullName: "王小明",
      lastName: "王",
      firstName: "小明",
      phone: "0912-345-678",
      email: "ming@example.com",
      city: "Taipei",
      country: "TW",
    });
    expect(r.basics.summary).toContain("三年前端開發經驗");
  });

  it("reads work history", () => {
    expect(r.work).toHaveLength(2);
    expect(r.work[0]).toMatchObject({ company: "範例科技股份有限公司", title: "前端工程師", startDate: "2022-03", current: true });
    expect(r.work[0]!.highlights).toHaveLength(2);
    expect(r.work[1]).toMatchObject({ company: "樣本數位有限公司", title: "軟體工程實習生", startDate: "2021-07", endDate: "2021-09" });
  });

  it("splits school and department", () => {
    expect(r.education[0]).toMatchObject({ school: "國立臺灣大學", field: "資訊工程學系", degree: "學士", startDate: "2018", endDate: "2022" });
  });

  it("reads skills and languages", () => {
    expect(r.skills).toEqual(["React", "TypeScript", "Node.js", "SQL"]);
    expect(r.languages).toEqual([
      { language: "中文", proficiency: "母語" },
      { language: "英文", proficiency: "TOEIC 900" },
    ]);
  });
});

describe("edge cases", () => {
  it("handles letter-spaced and inline headings", () => {
    const r = parse(`Alex Kim
      alex@example.com
      S K I L L S
      Figma, Sketch
      Languages: Korean (Native)`);
    expect(r.skills).toEqual(["Figma", "Sketch"]);
    expect(r.languages).toEqual([{ language: "Korean", proficiency: "Native" }]);
  });

  it("returns empty lists when sections are missing", () => {
    const r = parse(`Sam Doe\nsam@example.com\nJust some text about me.`);
    expect(r.basics.fullName).toBe("Sam Doe");
    expect(r.work).toEqual([]);
    expect(r.education).toEqual([]);
  });
});

describe("title and company order", () => {
  it.each([
    ["Software Engineer, Example Tech Co. | 2022-03 to Present", "Example Tech Co.", "Software Engineer"],
    ["Example Systems Inc. | Systems Engineer | 2020 - 2022", "Example Systems Inc.", "Systems Engineer"],
    ["Tech Lead at Acme | 2019 - 2021", "Acme", "Tech Lead"],
  ])("%s", (line, company, title) => {
    const r = parse(`Pat Doe\nEXPERIENCE\n${line}`);
    expect(r.work[0]).toMatchObject({ company, title });
  });
});

// Regression: the last description lines of one job were read as the next job's company.
describe("description lines stay with their own job", () => {
  const parseKind = (text: string, kind: "pdf" | "docx") =>
    parseResumeText({ lines: text.split("\n").map((l) => l.trim()).filter(Boolean), links: [], kind });

  it("dates on the company line, no bullet marks", () => {
    const r = parseKind(
      `Lin Chen
      工作經歷
      範例科技股份有限公司 | 後端工程師 | 2022/03 - 至今
      負責訂單系統 API 開發
      導入 Redis 快取
      帶領兩位新人
      樣本數位有限公司 | 軟體工程師 | 2019/07 - 2022/02
      維護會員系統
      撰寫單元測試
      測試網路股份有限公司 | 實習生 | 2018/07 - 2018/09
      整理測試資料`,
      "docx",
    );
    expect(r.work.map((w) => [w.company, w.title, w.highlights])).toEqual([
      ["範例科技股份有限公司", "後端工程師", ["負責訂單系統 API 開發", "導入 Redis 快取", "帶領兩位新人"]],
      ["樣本數位有限公司", "軟體工程師", ["維護會員系統", "撰寫單元測試"]],
      ["測試網路股份有限公司", "實習生", ["整理測試資料"]],
    ]);
  });

  it("company on its own line above the dates, no bullet marks", () => {
    const r = parseKind(
      `Pat Doe
      EXPERIENCE
      Example Payments Inc.
      Senior Engineer | 2021 - Present
      Built the ledger service
      Mentored three engineers
      Acme Labs
      Engineer | 2018 - 2021
      Shipped the mobile app`,
      "docx",
    );
    expect(r.work.map((w) => [w.company, w.title, w.highlights])).toEqual([
      ["Example Payments Inc.", "Senior Engineer", ["Built the ledger service", "Mentored three engineers"]],
      ["Acme Labs", "Engineer", ["Shipped the mobile app"]],
    ]);
  });

  it("bulleted PDF with title under the date line", () => {
    const r = parseKind(
      `Pat Doe
      EXPERIENCE
      Sample Studio | Jul 2018 – Feb 2021
      UI Designer
      • Designed apps for 20+ clients
      • Ran usability tests
      Other Co. | Mar 2016 – Jun 2018
      Junior Designer
      • Made icons`,
      "pdf",
    );
    expect(r.work.map((w) => [w.company, w.title, w.highlights])).toEqual([
      ["Sample Studio", "UI Designer", ["Designed apps for 20+ clients", "Ran usability tests"]],
      ["Other Co.", "Junior Designer", ["Made icons"]],
    ]);
  });

  it("Chinese, company above the dates, no bullet marks", () => {
    const r = parseKind(
      `王小明
      工作經歷
      範例科技股份有限公司
      前端工程師 | 2022/03 - 至今
      開發後台系統
      優化載入速度
      樣本數位有限公司
      實習生 | 2021/07 - 2021/09
      撰寫測試`,
      "docx",
    );
    expect(r.work.map((w) => [w.company, w.title, w.highlights])).toEqual([
      ["範例科技股份有限公司", "前端工程師", ["開發後台系統", "優化載入速度"]],
      ["樣本數位有限公司", "實習生", ["撰寫測試"]],
    ]);
  });

  it("a paragraph description before the next job", () => {
    const r = parseKind(
      `Pat Doe
      EXPERIENCE
      Example Payments Inc. | Engineer | 2021 - Present
      Owned the payments API and its on-call rotation for two years.
      Acme Labs | Intern | 2020 - 2020
      Wrote tests`,
      "docx",
    );
    expect(r.work.map((w) => [w.company, w.title, w.highlights])).toEqual([
      ["Example Payments Inc.", "Engineer", ["Owned the payments API and its on-call rotation for two years."]],
      ["Acme Labs", "Intern", ["Wrote tests"]],
    ]);
  });
});

describe("education degrees", () => {
  it.each([
    ["Rice University | Houston, TX\nMaster of Computer Science | Aug 2025 – Dec 2026", "Master of Computer Science", "Computer Science"],
    ["Yuan Ze University | Taiwan\nB.Sc. in Computer Science & Engineering | Sep 2020 – Jun 2024", "B.Sc.", "Computer Science & Engineering"],
    ["Example University\nMaster of Science in Data Science | 2019 - 2021", "Master of Science", "Data Science"],
  ])("%s", (lines, degree, field) => {
    const r = parse(`Pat Doe\nEDUCATION\n${lines}`);
    expect(r.education[0]).toMatchObject({ degree, field });
  });
});

// Regression: a year inside a description, e.g. "a Head & Neck (2023) paper", started a new job.
it("a year inside a description line doesn't start a new job", () => {
  const r = parse(`Pat Doe
    WORK EXPERIENCE
    Nan Shan Life Insurance | Taipei, Taiwan
    Software Engineer Intern | Jun 2022 – Sep 2022
    Developed an internal leave management tool in ABAP on SAP ERP.
    Koo Foundation Sun Yat-Sen Cancer Center | Taipei, Taiwan
    AI Research Intern | Jun 2020 – Jun 2022
    Co-authored a Head & Neck (2023) paper on how throat bacteria relate to painful mouth sores during cancer
    treatment; co-led analysis of bacterial DNA data from 42 patients in Python and R.
    Co-authored a Head & Neck (2025) paper on a custom mouthpiece that helps cancer survivors open their mouths;
    co-led data collection and statistical analysis of 30 patients over 5 years.
    Academia Sinica – CKIP Lab | Taipei, Taiwan
    Research Intern | Jul 2019 – Dec 2019
    Fine-tuned BERT-WWM for NER.`);
  expect(r.work.map((w) => [w.company, w.title, w.highlights.length])).toEqual([
    ["Nan Shan Life Insurance", "Software Engineer Intern", 1],
    ["Koo Foundation Sun Yat-Sen Cancer Center", "AI Research Intern", 2],
    ["Academia Sinica – CKIP Lab", "Research Intern", 1],
  ]);
  expect(r.work[1]!.highlights[0]).toContain("(2023) paper");
});
