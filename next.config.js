// Static export: the UI is plain HTML/JS served by Cloudflare Pages, and the API
// lives in functions/ (Pages Functions) -- the same layout as jackknife-app.
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  images: { unoptimized: true },
};

module.exports = nextConfig;
