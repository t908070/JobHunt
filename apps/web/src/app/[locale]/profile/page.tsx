import { eq, profiles, resumes } from "@jobhunt/db";
import { emptyProfile, profileDataSchema } from "@jobhunt/shared";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProfileEditor } from "@/components/profile-editor";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "profile" });
  return { title: t("title") };
}

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await getSession();
  if (!session) return redirect({ href: "/login", locale });

  const [row] = await getDb()
    .select({ data: profiles.data, fileName: resumes.originalFileName })
    .from(profiles)
    .leftJoin(resumes, eq(resumes.id, profiles.sourceResumeId))
    .where(eq(profiles.userId, session.user.id));

  // Fill in fields added to the schema after this profile was saved.
  const stored = row ? profileDataSchema.safeParse({ ...emptyProfile(), ...row.data }) : null;
  const initial = stored?.success ? stored.data : emptyProfile();
  if (!row) initial.basics.email = session.user.email;

  return <ProfileEditor initial={initial} resumeFileName={row?.fileName ?? null} />;
}
