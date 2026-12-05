import { AuthForm } from "@/components/auth-form";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth";
import { setRequestLocale } from "next-intl/server";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (await getSession()) redirect({ href: "/jobs", locale });
  return <AuthForm mode="signup" googleEnabled={Boolean(process.env.GOOGLE_CLIENT_ID)} />;
}
