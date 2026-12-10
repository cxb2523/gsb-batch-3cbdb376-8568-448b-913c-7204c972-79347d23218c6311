import { defineConfig } from '@playwright/test'

// Local-only override:
// 1) reuseExistingServer keeps the fixture server under our own PID control,
//    since Playwright's spawned cmd wrapper orphans it between repeated runs here;
// 2) --use-angle=d3d11 exposes a real Dawn/WebGPU adapter on this GPU-less VM
//    (baseline Chromium 153 returns requestAdapter() === null and Three silently
//    falls back to the WebGL2 backend, making every native-webgpu assertion fail).
// 3) workers=1 plus a generous timeout keeps consecutive full runs stable on this
//    shared, CPU-constrained host; parallel workers starved WebGPU tests past the
//    30s default even though each passes in well under a second unloaded.
export default defineConfig({
  testDir: './tests/track',
  workers: 1,
  timeout: 120_000,
  use: {
    browserName: 'chromium',
    viewport: { width: 1000, height: 800 },
    launchOptions: {
      args: ['--enable-unsafe-webgpu', '--use-angle=d3d11'],
    },
  },
  webServer: {
    command: 'node tests/track/serve.mjs',
    url: 'http://127.0.0.1:3181/tests/track/fixtures/',
    reuseExistingServer: true,
  },
})
