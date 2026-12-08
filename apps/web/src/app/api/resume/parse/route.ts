import { resumes } from "@jobhunt/db";
import { detectResumeType, MAX_RESUME_BYTES, parseResume, ResumeParseError } from "@jobhunt/agent";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { putFile } from "@/lib/storage";

// Rule-based parsing is quick; the optional Claude parser takes several seconds.
export const maxDuration = 60;

/**
 * Upload a resume, keep the original, and return the parsed fields. Nothing is
 * written to the profile here: the user reviews the result and saves it.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "no_file" }, { status: 400 });
  if (file.size > MAX_RESUME_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectResumeType(bytes);
  if (!mimeType) return NextResponse.json({ error: "unsupported_type" }, { status: 415 });

  const userId = session.user.id;
  const ext = mimeType === "application/pdf" ? "pdf" : "docx";
  const key = `resumes/${userId}/${randomUUID()}.${ext}`;
  await putFile(key, bytes, mimeType);
  const [resume] = await getDb()
    .insert(resumes)
    .values({
      userId,
      title: file.name.slice(0, 200) || "Resume",
      originalFileKey: key,
      originalFileName: file.name.slice(0, 200),
      originalMimeType: mimeType,
    })
    .returning({ id: resumes.id });

  try {
    const data = await parseResume(bytes, mimeType);
    return NextResponse.json({ resumeId: resume!.id, data });
  } catch (err) {
    const code = err instanceof ResumeParseError ? err.code : "failed";
    console.error("resume parse failed:", err instanceof Error ? err.message : err);
    const status = code === "not_configured" ? 503 : code === "unreadable" || code === "no_text" ? 422 : 502;
    return NextResponse.json({ error: code, resumeId: resume!.id }, { status });
  }
}
