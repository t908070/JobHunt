import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const config: NextConfig = {
  transpilePackages: ["@jobhunt/db", "@jobhunt/shared", "@jobhunt/agent"],
  serverExternalPackages: ["mammoth", "unpdf"],
};

export default createNextIntlPlugin("./src/i18n/request.ts")(config);
