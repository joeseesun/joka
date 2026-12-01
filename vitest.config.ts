/**
 * [INPUT]: depends on defineConfig from vitest/config
 * [OUTPUT]: exports the Vitest config for tests/
 * [POS]: runs the poster engine's pure-logic tests in Node, without a webview. Go tests run with `go test ./...`.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
