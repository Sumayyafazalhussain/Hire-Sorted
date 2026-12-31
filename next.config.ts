import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // Hide the Next.js button in the corner while developing: on a phone it
  // covers the Home tab. Errors still show.
  devIndicators: false,
  // While developing, Next.js prints what each server action was sent, which
  // would put typed passwords in the terminal and its log. Keep that off.
  logging: { serverFunctions: false },
  // The packages that talk to mail servers use Node's own network code, so
  // they run as they are instead of being bundled.
  serverExternalPackages: ["imapflow", "nodemailer"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
