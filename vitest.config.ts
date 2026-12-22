import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // jsdom has no layout, focuses disabled buttons and doesn't shadow form properties by name:
    // focus, layout and clobbering behaviour is checked in real browsers (e2e/, Playwright).
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    setupFiles: ['test/setup-element-internals.ts'],
    globals: false,
    coverage: { provider: 'v8', include: ['src/**/*.ts'], exclude: ['src/**/*.test.ts'] },
  },
});
