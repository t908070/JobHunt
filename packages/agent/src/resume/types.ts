export const RESUME_MIME_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;
export type ResumeMimeType = (typeof RESUME_MIME_TYPES)[keyof typeof RESUME_MIME_TYPES];

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** Checks the file's leading bytes, not just the name or the type the browser sent. */
export function detectResumeType(bytes: Uint8Array): ResumeMimeType | null {
  const head = String.fromCharCode(...bytes.subarray(0, 5));
  if (head === "%PDF-") return RESUME_MIME_TYPES.pdf;
  // DOCX is a ZIP archive.
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return RESUME_MIME_TYPES.docx;
  return null;
}

export class ResumeParseError extends Error {
  constructor(
    public code: "not_configured" | "unreadable" | "no_text" | "failed",
    message: string,
  ) {
    super(message);
  }
}

/**
 * The resume's text as lines, top to bottom. Within a line, a wide horizontal
 * gap (or a tab in DOCX) becomes PIECE_SEP, because resumes often put the date
 * or place at the right edge of the same line as the title.
 */
export interface ResumeText {
  lines: string[];
  /** Hyperlink targets, which often hide behind text like "LinkedIn". */
  links: string[];
  /**
   * PDF lines wrap, so a line can continue the one above; DOCX lines are whole
   * paragraphs. Defaults to "pdf".
   */
  kind?: "pdf" | "docx";
}

export const PIECE_SEP = " | ";
