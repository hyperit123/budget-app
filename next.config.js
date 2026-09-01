/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins:['158.36.56.69']
};

module.exports = nextConfig;

// Enables Cloudflare bindings (like D1) when running `next dev` locally.
import("@opennextjs/cloudflare").then(({ initOpenNextCloudflareForDev }) => {
  initOpenNextCloudflareForDev();
});
