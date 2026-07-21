// Next.js configuration
const nextConfig = {
  // Allow images from any domain (scraped images)
  images: { unoptimized: true },
  // Serve ./output directory as /output
  async rewrites() {
    return [
      {
        source: "/output/:path*",
        destination: "/api/file/:path*",
      },
    ];
  },
};

export default nextConfig;
