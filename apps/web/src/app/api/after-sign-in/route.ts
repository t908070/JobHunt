import { DEFAULT_LOCALE, LOCALES, type Locale } from "@jobhunt/shared";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Every sign-in (email or Google) ends here. We switch to the language saved on
 * the account, so a US user who signs in from the 繁中 page lands in English,
 * and remember it in NEXT_LOCALE for later visits to "/".
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url));
  const saved = session.user.locale as Locale;
  const locale = LOCALES.includes(saved) ? saved : DEFAULT_LOCALE;
  const res = NextResponse.redirect(new URL(`/${locale}/jobs`, req.url));
  res.cookies.set("NEXT_LOCALE", locale, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
  return res;
}
