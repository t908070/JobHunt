import { describe, expect, it } from "vitest";
import { classifyTitle } from "./classify";

const cases: [string, string, string][] = [
  // title, function, seniority
  ["Software Engineer Intern (Summer 2027)", "software", "intern"],
  ["Software Engineer, New Grad", "software", "entry"],
  ["Senior Backend Engineer", "software", "senior"],
  ["Staff Machine Learning Engineer, Financial Connections", "data_ai", "lead"],
  ["Software Engineer - Machine Learning", "software", "mid"],
  ["Senior Engineering Manager, Cloudflare Network Interconnect", "software", "manager"],
  ["Manager, Software Engineering - External Platform", "software", "manager"],
  ["Engineering Manager, Data Center Operations", "software", "manager"],
  ["Director, Data Science", "data_ai", "director"],
  ["PhD Intern, Data Science (2027)", "data_ai", "intern"],
  ["Analytics Engineer", "data_ai", "mid"],
  ["Hardware Systems Engineer, Hardware Tools / Firmware", "hardware", "mid"],
  ["Staff Product Designer, Risk", "design", "lead"],
  ["Director of User Experience (UX) Research", "design", "director"],
  ["Senior Product Manager - Zero-Day Protection", "product", "senior"],
  ["Product Manager: New Grad Accelerator", "product", "entry"],
  ["Staff Technical Program Manager, Security + IT", "program", "lead"],
  ["Supply Chain Program Manager - Rack Integration", "program", "mid"],
  ["Product Marketing, Data Products", "marketing", "mid"],
  ["Platform Partner Marketing Manager", "marketing", "mid"],
  ["Digital Marketing Manager", "marketing", "mid"],
  ["Principal Growth Marketing Manager", "marketing", "lead"],
  ["Senior Majors Account Executive - Wisconsin", "sales", "senior"],
  ["Business Development Representative (BDR), LATAM Spanish Speaking", "sales", "entry"],
  ["Senior Solutions Engineer, Cloudflare One (SASE/SSE) - Brazil", "sales", "senior"],
  ["Director, Growth Sales (AI & Digital Natives)", "sales", "director"],
  ["Manager, Customer Success - Figma Weave (New York, United States)", "customer", "manager"],
  ["Technical Support Engineer, Developer Platform", "customer", "mid"],
  ["Equity and Reporting Accounting", "finance", "mid"],
  ["Internal Audit Manager", "finance", "manager"],
  ["People Partner", "hr", "mid"],
  ["Recruiting Scheduler", "hr", "mid"],
  ["Commercial Counsel, Bridge", "legal", "mid"],
  ["Operations Manager, Strategic Partnerships", "operations", "manager"],
  ["Head of Private Equity and Advisory Partnerships", "sales", "director"],
  ["Software Engineer II, Payments", "software", "mid"],
  ["Data Analyst I", "data_ai", "entry"],
  ["Software Engineer III", "software", "senior"],
  // Chinese titles
  ["資深後端工程師", "software", "senior"],
  ["韌體工程師", "hardware", "mid"],
  ["Supplier Quality Engineer", "hardware", "mid"],
  ["Software Quality Assurance Engineer", "software", "mid"],
  ["數位IC設計工程師", "hardware", "mid"],
  ["UI/UX 設計師", "design", "mid"],
  ["AI 演算法工程師", "data_ai", "mid"],
  ["產品經理", "product", "mid"],
  ["業務經理", "sales", "mid"],
  ["研發部經理", "other", "manager"],
  ["行銷企劃實習生", "marketing", "intern"],
  ["人資專員", "hr", "mid"],
  ["財務長", "finance", "director"],
  ["軟體技術組長", "software", "lead"],
  ["儲備幹部", "other", "entry"],
];

describe("classifyTitle", () => {
  it.each(cases)("%s → %s / %s", (title, fn, level) => {
    expect(classifyTitle(title)).toEqual({ jobFunction: fn, seniority: level });
  });

  it("doesn't read English words as AI or PM", () => {
    expect(classifyTitle("Account Executive, Taipei").jobFunction).toBe("sales");
    expect(classifyTitle("Retail Development Lead").jobFunction).not.toBe("data_ai");
  });
});
