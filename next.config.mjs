/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Photo/logo uploads and ledger receipts go through server actions
    serverActions: { bodySizeLimit: "5mb" },
  },
  async redirects() {
    // Card sales are paused: these pages sold printed cards. Temporary, so they can come back.
    // /order/thanks stays up for people with an existing order.
    return [
      { source: "/order", destination: "/#sticker", permanent: false },
      { source: "/how-it-works", destination: "/#how", permanent: false },
    ];
  },
  async rewrites() {
    return {
      // Serve the existing marketing page unchanged as the homepage
      beforeFiles: [{ source: "/", destination: "/index.html" }],
    };
  },
};

export default nextConfig;
