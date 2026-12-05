import type { ResumeData } from "@jobhunt/shared";
import { parseResumeWithClaude } from "./claude";
import { extractResumeText } from "./extract";
import { parseResumeText } from "./rules";
import type { ResumeMimeType } from "./types";

export * from "./types";
export { extractResumeText } from "./extract";
export { normalizeDate, parseResumeText } from "./rules";
export { parseResumeWithClaude } from "./claude";

/**
 * Parses an uploaded resume. Free rule-based parsing by default; set
 * RESUME_PARSER=claude to use the Claude API instead (more accurate, paid).
 */
export async function parseResume(bytes: Uint8Array, mimeType: ResumeMimeType): Promise<ResumeData> {
  if (process.env.RESUME_PARSER === "claude") return parseResumeWithClaude(bytes, mimeType);
  return parseResumeText(await extractResumeText(bytes, mimeType));
}
