import type { NextConfig } from 'next';

const config: NextConfig = {
  /** The build time names the offline copy, so a new version replaces the old one on every device. */
  env: { BUILD: String(Date.now()) },
  /** Hosts that copy only what a route needs do not need these big files. */
  outputFileTracingExcludes: { '/*': ['./server-voice/files/**', './data/**'] },
  /** Uploads go through `proxy.ts`, which cuts a request after 10 MB unless it is told otherwise. This fits MAX_UPLOAD_MB. */
  experimental: { proxyClientMaxBodySize: '16mb' },
  /** Lets the free voice use more than one processor core in Chrome and Edge, so it speaks sooner on fast computers. Other browsers ignore it. */
  headers: async () => [{ source: '/:path*', headers: [{ key: 'Document-Isolation-Policy', value: 'isolate-and-credentialless' }] }],
};
export default config;
