/** @type {import('next').NextConfig} */
const isStatic = process.env.BUILD_STATIC === '1';
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['127.0.0.1', 'localhost', '*.space-z.ai', 'preview-*.space-z.ai'],
  ...(isStatic
    ? {
        output: 'export',
        trailingSlash: true,
        images: { unoptimized: true },
        ...(basePath ? { basePath } : {}),
      }
    : {}),
};

export default nextConfig;
