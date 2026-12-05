import { z } from "zod";

/**
 * A user's profile: what we parse out of a resume, plus answers that resumes
 * don't contain but application forms ask for. The web app edits it, and the
 * autofill extension reads it to fill application forms.
 *
 * Every field is nullable or a list so a parse can leave out what the resume
 * doesn't say. The same schema is sent to Claude as the structured output
 * format, so it must stay within what structured outputs support: no recursion,
 * no length or number limits.
 */

/** "YYYY-MM", "YYYY", or null. Kept as text because resumes are rarely more precise. */
const partialDate = z.string().nullable();

export const resumeDataSchema = z.object({
  basics: z.object({
    fullName: z.string().nullable(),
    firstName: z.string().nullable(),
    lastName: z.string().nullable(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    city: z.string().nullable(),
    /** ISO 3166-1 alpha-2, e.g. "TW", "US". */
    country: z.string().nullable(),
    headline: z.string().nullable(),
    summary: z.string().nullable(),
    links: z.array(z.object({ label: z.string(), url: z.string() })),
  }),
  work: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      location: z.string().nullable(),
      startDate: partialDate,
      endDate: partialDate,
      current: z.boolean(),
      highlights: z.array(z.string()),
    }),
  ),
  education: z.array(
    z.object({
      school: z.string(),
      degree: z.string().nullable(),
      field: z.string().nullable(),
      startDate: partialDate,
      endDate: partialDate,
      gpa: z.string().nullable(),
    }),
  ),
  skills: z.array(z.string()),
  languages: z.array(z.object({ language: z.string(), proficiency: z.string().nullable() })),
  certifications: z.array(z.object({ name: z.string(), issuer: z.string().nullable(), date: partialDate })),
});
export type ResumeData = z.infer<typeof resumeDataSchema>;

/**
 * Answers application forms ask for that a resume doesn't contain. Filled in by
 * the user only, never by the parser. Voluntary EEO questions (gender, race,
 * veteran status) are left out on purpose: the user answers them per form.
 */
export const applicationAnswersSchema = z.object({
  /** Legally allowed to work in the US without restrictions. */
  usWorkAuthorized: z.boolean().nullable(),
  /** Will need visa sponsorship now or in the future. */
  needsSponsorship: z.boolean().nullable(),
  /** e.g. "2 weeks", "1 個月". */
  noticePeriod: z.string().nullable(),
  /** Free text so it can carry currency and period, e.g. "NT$80,000/月". */
  expectedSalary: z.string().nullable(),
});
export type ApplicationAnswers = z.infer<typeof applicationAnswersSchema>;

export const profileDataSchema = resumeDataSchema.extend({ answers: applicationAnswersSchema });
export type ProfileData = z.infer<typeof profileDataSchema>;

export function emptyProfile(): ProfileData {
  return {
    basics: {
      fullName: null,
      firstName: null,
      lastName: null,
      email: null,
      phone: null,
      city: null,
      country: null,
      headline: null,
      summary: null,
      links: [],
    },
    work: [],
    education: [],
    skills: [],
    languages: [],
    certifications: [],
    answers: { usWorkAuthorized: null, needsSponsorship: null, noticePeriod: null, expectedSalary: null },
  };
}
