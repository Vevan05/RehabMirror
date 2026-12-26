import { PHASE_PRODUCTION_BUILD } from "next/constants.js";
import { checkBuildConfiguration } from "./src/lib/server/configuration.mjs";

const config = {
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
      ],
    }];
  },
  devIndicators: false,
  // Supabase may fall back to the configured Site URL instead of the callback URL.
  async redirects() {
    return ["code", "error_code"].map(key => ({
      source: "/",
      has: [{ type: "query", key }],
      destination: "/api/account/callback",
      permanent: false,
    }));
  },
};
export default function nextConfig(phase) {
  if (phase === PHASE_PRODUCTION_BUILD) checkBuildConfiguration(process.env);
  return config;
}
