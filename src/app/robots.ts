import type { MetadataRoute } from 'next';

// Block crawlers entirely on staging / preview deployments. On the
// production Vercel project we set `VERCEL_ENV=production` (default)
// which falls through to the permissive rule.
export default function robots(): MetadataRoute.Robots {
  const env = process.env.VERCEL_ENV ?? process.env.NODE_ENV;
  if (env !== 'production') {
    return { rules: [{ userAgent: '*', disallow: '/' }] };
  }
  return {
    rules: [
      { userAgent: '*', disallow: ['/api/', '/dashboard/', '/login'] },
    ],
  };
}
