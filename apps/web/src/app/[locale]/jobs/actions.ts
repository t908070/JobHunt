"use server";

import { applications, userCompanyBlocks, userJobStates } from "@jobhunt/db";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

async function requireUserId(): Promise<string> {
  const session = await getSession();
  if (!session) throw new Error("Not signed in");
  return session.user.id;
}

/**
 * State is stored on the canonical job, so when the company reposts it,
 * the repost is matched to this job and stays hidden.
 */
export async function markApplied(jobId: string) {
  const userId = await requireUserId();
  const db = getDb();
  await db
    .insert(userJobStates)
    .values({ userId, jobId, state: "applied" })
    .onConflictDoUpdate({ target: [userJobStates.userId, userJobStates.jobId], set: { state: "applied" } });
  // Also starts tracking: this is the row Gmail tracking will update later.
  await db.insert(applications).values({ userId, jobId }).onConflictDoNothing();
  revalidatePath("/[locale]/jobs", "page");
}

export async function hideJob(jobId: string) {
  const userId = await requireUserId();
  await getDb()
    .insert(userJobStates)
    .values({ userId, jobId, state: "hidden" })
    .onConflictDoUpdate({ target: [userJobStates.userId, userJobStates.jobId], set: { state: "hidden" } });
  revalidatePath("/[locale]/jobs", "page");
}

export async function blockCompany(companyId: string) {
  const userId = await requireUserId();
  await getDb().insert(userCompanyBlocks).values({ userId, companyId }).onConflictDoNothing();
  revalidatePath("/[locale]/jobs", "page");
}
