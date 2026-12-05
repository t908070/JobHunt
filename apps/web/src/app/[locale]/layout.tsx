import { routing } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import "../globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "site" });
  return { title: { default: t("name"), template: `%s · ${t("name")}` }, description: t("tagline") };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("nav");
  const other = locale === "zh-TW" ? "en" : "zh-TW";

  return (
    <html lang={locale}>
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        <NextIntlClientProvider>
          <header className="border-b border-stone-200 bg-white">
            <nav className="mx-auto flex max-w-4xl items-center gap-6 px-4 py-3">
              <Link href="/" className="font-semibold tracking-tight">JobHunt</Link>
              <Link href="/jobs" className="text-sm text-stone-600 hover:text-stone-900">{t("jobs")}</Link>
              <Link href="/jobs" locale={other} className="ml-auto text-sm text-stone-500 hover:text-stone-900">{t("language")}</Link>
            </nav>
          </header>
          <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
