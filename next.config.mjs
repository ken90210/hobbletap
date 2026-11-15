/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Photo/logo uploads and ledger receipts go through server actions
    serverActions: { bodySizeLimit: "5mb" },
  },
  async rewrites() {
    return {
      // Serve the existing marketing page unchanged as the homepage
      beforeFiles: [{ source: "/", destination: "/index.html" }],
    };
  },
};

export default nextConfig;
