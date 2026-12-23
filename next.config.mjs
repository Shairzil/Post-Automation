/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // dev mode er niche-kona "N" chinho lukano
  devIndicators: false,
  serverExternalPackages: ["@prisma/client", "ffmpeg-static"],
};

export default nextConfig;
