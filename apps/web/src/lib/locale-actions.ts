"use server";

import { users } from "@jobhunt/db";
import { LOCALES, type Locale } from "@jobhunt/shared";
import { eq } from "@jobhunt/db";
import { cookies } from "next/headers";
import { getSession } from "./auth";
import { getDb } from "./db";

const ONE_YEAR = 60 * 60 * 24 * 365;

async function rememberLocale(locale: Locale) {
  // next-intl reads this cookie when someone opens "/" without a language in the URL.
  (await cookies()).set("NEXT_LOCALE", locale, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
}

/** Language switcher: remember the choice, and save it to the account when signed in. */
export async function setLocale(locale: Locale): Promise<void> {
  if (!LOCALES.includes(locale)) return;
  await rememberLocale(locale);
  const session = await getSession();
  if (session) await getDb().update(users).set({ locale }).where(eq(users.id, session.user.id));
}
