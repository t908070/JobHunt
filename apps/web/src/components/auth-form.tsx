"use client";

import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import type { Locale } from "@jobhunt/shared";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

export function AuthForm({ mode, googleEnabled }: { mode: "login" | "signup"; googleEnabled: boolean }) {
  const t = useTranslations("auth");
  const locale = useLocale() as Locale;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const res =
      mode === "signup"
        ? // New accounts keep the language they signed up in.
          await authClient.signUp.email({ email, password, name: String(form.get("name") ?? ""), locale })
        : await authClient.signIn.email({ email, password });
    if (res.error) {
      setPending(false);
      setError(res.error.status === 401 ? t("invalidCredentials") : (res.error.message ?? t("genericError")));
      return;
    }
    // The server switches to the language saved on the account (see /api/after-sign-in).
    window.location.assign("/api/after-sign-in");
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-bold tracking-tight">{t(mode === "login" ? "loginTitle" : "signupTitle")}</h1>
      <form onSubmit={onSubmit} className="mt-6 space-y-3">
        {mode === "signup" && (
          <input name="name" required placeholder={t("name")} className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm" />
        )}
        <input name="email" type="email" required autoComplete="email" placeholder={t("email")} className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm" />
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          placeholder={t("password")}
          className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={pending} className="w-full rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50">
          {t(mode === "login" ? "loginButton" : "signupButton")}
        </button>
      </form>
      {googleEnabled && (
        <button
          onClick={() => authClient.signIn.social({ provider: "google", callbackURL: "/api/after-sign-in" })}
          className="mt-3 w-full rounded-md border border-stone-300 bg-white px-4 py-2 text-sm hover:bg-stone-100"
        >
          {t("google")}
        </button>
      )}
      <p className="mt-6 text-sm text-stone-600">
        {mode === "login" ? (
          <Link href="/signup" className="underline">{t("toSignup")}</Link>
        ) : (
          <Link href="/login" className="underline">{t("toLogin")}</Link>
        )}
      </p>
    </div>
  );
}
