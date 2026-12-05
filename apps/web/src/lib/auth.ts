import "server-only";
import { accounts, sessions, users, verifications } from "@jobhunt/db";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@jobhunt/shared";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "./db";

function createAuth() {
  const google =
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } }
      : {};

  return betterAuth({
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    advanced: { database: { generateId: "uuid" } },
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    socialProviders: google,
    user: {
      additionalFields: {
        // Sent by the sign-up form: the language the visitor was browsing in.
        locale: { type: "string", required: false, defaultValue: DEFAULT_LOCALE, input: true },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, locale: LOCALES.includes(user.locale as Locale) ? user.locale : DEFAULT_LOCALE },
          }),
        },
      },
    },
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

// Created on first use, so `next build` works without a database.
const g = globalThis as unknown as { __auth?: Auth };
export function getAuth(): Auth {
  return (g.__auth ??= createAuth());
}

export async function getSession() {
  const { headers } = await import("next/headers");
  return getAuth().api.getSession({ headers: await headers() });
}
