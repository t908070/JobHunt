"use client";

import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { setLocale } from "@/lib/locale-actions";
import type { Locale } from "@jobhunt/shared";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";

export function UserMenu({ userName }: { userName: string | null }) {
  const t = useTranslations("nav");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const other: Locale = locale === "zh-TW" ? "en" : "zh-TW";

  return (
    <div className="ml-auto flex items-center gap-4 text-sm">
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            await setLocale(other); // saved to the account when signed in
            router.replace(pathname, { locale: other });
          })
        }
        className="text-stone-500 hover:text-stone-900"
      >
        {t("language")}
      </button>
      {userName !== null ? (
        <>
          <span className="text-stone-700">{userName}</span>
          <button
            onClick={async () => {
              await authClient.signOut();
              router.refresh();
            }}
            className="text-stone-500 hover:text-stone-900"
          >
            {t("logout")}
          </button>
        </>
      ) : (
        <Link href="/login" className="rounded-md bg-stone-900 px-3 py-1.5 text-white hover:bg-stone-700">
          {t("login")}
        </Link>
      )}
    </div>
  );
}
