/** @type {import('next').NextConfig} */
const nextConfig = {
  // This site has a form, so it needs a small server to send it:
  // `pnpm run build && node .next/standalone/server.js`.
  output: 'standalone',
  trailingSlash: true,
};

export default nextConfig;
