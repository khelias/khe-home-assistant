import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/house3d/**/*.test.{ts,mjs}'],
    // the dashboard cards and the demo are browser modules served as they are, loading their parts
    // with a ?v= query: Node loads them, not Vite
    server: { deps: { external: [/\/(cards|demo)\/[^/]+\.js/, /\/cards\/parts\//] } },
    // the demo and recorder tests run the Python generator and the package's CLI
    testTimeout: 30_000,
  },
});
