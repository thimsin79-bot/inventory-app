import type { NextConfig } from "next";

// The app is a single page: every screen lives on "/" and is chosen by the URL
// hash (see lib/screens.ts). The old per-screen routes redirect there so
// bookmarks and shared links keep working.
const SCREEN_PATHS = [
  'inventory',
  'stock-in',
  'stock-out',
  'purchases',
  'requests',
  'maintenance',
  'reports',
  'import-export',
  'categories',
  'suppliers',
  'departments',
  'users',
  'settings',
]

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.2.254'],
  // Logo uploads (up to 5 MB) go through a server action; the default cap is 1 MB.
  experimental: {
    serverActions: { bodySizeLimit: '6mb' },
  },
  async redirects() {
    return SCREEN_PATHS.map((id) => ({
      source: `/${id}`,
      destination: `/#${id}`,
      permanent: false,
    }))
  },
};

export default nextConfig;
