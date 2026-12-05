"use server";

import { and, eq, profiles, resumes } from "@jobhunt/db";
import { profileDataSchema } from "@jobhunt/shared";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function saveProfile(input: unknown, sourceResumeId: string | null) {
  const session = await getSession();
  if (!session) return { ok: false as const, error: "unauthorized" };
  const parsed = profileDataSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "invalid" };

  const userId = session.user.id;
  const db = getDb();
  // Only link a resume the user owns.
  let resumeId: string | null = null;
  if (sourceResumeId) {
    const [own] = await db
      .select({ id: resumes.id })
      .from(resumes)
      .where(and(eq(resumes.id, sourceResumeId), eq(resumes.userId, userId)));
    resumeId = own?.id ?? null;
  }

  await db
    .insert(profiles)
    .values({ userId, data: parsed.data, sourceResumeId: resumeId })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: { data: parsed.data, ...(resumeId ? { sourceResumeId: resumeId } : {}), updatedAt: new Date() },
    });
  return { ok: true as const };
}
