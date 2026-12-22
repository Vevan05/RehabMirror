const config = {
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
export default config;
