import { defineConfig } from '@playwright/test';

// `npm run test:browser`: the built demo (.demo-build/, written first by the script) in Chromium
// and WebKit, through WebGL2. Chromium draws on a Mac's GPU, elsewhere on SwiftShader, so a machine
// without a GPU draws it too, but takes minutes over the 3D house.
const PORT = 4397;
// python's http.server listens with a backlog of 5, which a Foto page's burst of texture requests
// overflows: serve with a deep one. It looks its own name up at start, which hangs on GitHub's Mac, and
// full Chromium asks for an icon, whose 404 is a console error.
const SERVE = `touch .demo-build/favicon.ico && python3 -c "import functools, socket, http.server as h; socket.getfqdn = lambda *a: 'localhost'; h.ThreadingHTTPServer.request_queue_size = 128; h.test(functools.partial(h.SimpleHTTPRequestHandler, directory='.demo-build'), port=${PORT})"`;

const CHROMIUM = process.platform === 'darwin'
  ? { channel: 'chromium', launchOptions: { args: ['--use-angle=metal', '--ignore-gpu-blocklist'] } }
  : { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } };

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
    { name: 'chromium', use: { browserName: 'chromium', ...CHROMIUM } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: { command: SERVE, url: `http://localhost:${PORT}/index.html`, reuseExistingServer: false, stdout: 'ignore', stderr: 'ignore' },
});
