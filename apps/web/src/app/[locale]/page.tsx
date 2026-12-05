import { Link } from "@/i18n/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("home");
  return (
    <section className="py-16">
      <h1 className="max-w-2xl text-3xl font-bold leading-tight tracking-tight">{t("title")}</h1>
      <p className="mt-4 max-w-2xl text-stone-600">{t("body")}</p>
      <Link href="/jobs" className="mt-8 inline-block rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
        {t("cta")}
      </Link>
    </section>
  );
}
