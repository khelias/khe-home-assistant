import { defineConfig } from '@playwright/test';

// `npm run test:browser`: the built demo (.demo-build/, written first by the script) in Chromium
// and WebKit, through WebGL2 (on SwiftShader in Chromium, so a machine without a GPU draws it too).
const PORT = 4397;
// python's http.server listens with a backlog of 5, which a Foto page's burst of texture requests
// overflows: serve with a deep one
const SERVE = `python3 -c "import functools, http.server as h; h.ThreadingHTTPServer.request_queue_size = 128; h.test(functools.partial(h.SimpleHTTPRequestHandler, directory='.demo-build'), port=${PORT})"`;

export default defineConfig({
  testDir: 'tests/browser',
  // SwiftShader compiles a Foto scene's shaders slowly
  timeout: 180_000,
  expect: { timeout: 90_000 },
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: { command: SERVE, url: `http://localhost:${PORT}/index.html`, reuseExistingServer: false, stdout: 'ignore', stderr: 'ignore' },
});
