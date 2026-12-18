const origin = process.env.API_ORIGIN || "http://127.0.0.1:4000";
export default {
  compiler: { styledComponents: true },
  poweredByHeader: false,
  experimental: { cpus: 2 },
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: origin + "/api/v1/:path*" },
    ];
  },
  async headers() {
    return [
      {
        source: "/demo.html",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "sandbox allow-scripts; default-src 'none'; font-src data:; media-src blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

