/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@zod/neon-db'],
  async rewrites() {
    // Clean routes map to the preserved static page documents.
    const pages = ['index', 'flow', 'glass', 'pools', 'boards', 'audit', 'sources', 'system'];
    return pages.map((p) => ({
      source: p === 'index' ? '/' : `/${p}`,
      destination: `/${p}.html`,
    }));
  },
};

export default nextConfig;
