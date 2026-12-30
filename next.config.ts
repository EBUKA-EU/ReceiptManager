import type { NextConfig } from 'next';
import { buildContentSecurityPolicy } from './lib/security/content-security-policy';

const contentSecurityPolicy = buildContentSecurityPolicy({
  isProduction: process.env.NODE_ENV === 'production',
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
});

// Baseline security headers applied to all routes.
const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: contentSecurityPolicy,
  },
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
];

const nextConfig: NextConfig = {
  // Attach security headers globally so every route benefits from the same defaults.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
