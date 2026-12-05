import { LOCALES, type Locale } from "@jobhunt/shared";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

/** Visitor's country from the hosting platform (Vercel or Cloudflare). Absent locally. */
const COUNTRY_LOCALE: Record<string, Locale> = { TW: "zh-TW", US: "en" };

/**
 * Picks the language for a URL without one ("/", "/jobs"), in this order:
 *  1. NEXT_LOCALE cookie: the user's choice, or their account setting applied at sign-in
 *  2. Visitor country: Taiwan → 繁中, US → English
 *  3. Browser language (Accept-Language), handled by next-intl
 * A URL that already has a language (/en/jobs) is always respected, so shared links work.
 */
export default function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const hasLocale = LOCALES.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (!hasLocale && !req.cookies.has("NEXT_LOCALE")) {
    const country = req.headers.get("x-vercel-ip-country") ?? req.headers.get("cf-ipcountry");
    const locale = country ? COUNTRY_LOCALE[country.toUpperCase()] : undefined;
    if (locale) {
      const url = req.nextUrl.clone();
      url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
      url.search = search;
      return NextResponse.redirect(url);
    }
  }
  return intl(req);
}

export const config = { matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"] };
