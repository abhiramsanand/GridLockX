import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const pkg = (name: string) => fileURLToPath(new URL(`../../packages/${name}/src/index.ts`, import.meta.url));
export default defineConfig({
  resolve: { alias: { '@gridlockx/engine': pkg('engine'), '@gridlockx/protocol': pkg('protocol') } },
  test: { include: ['*.test.ts'], testTimeout: 30_000, hookTimeout: 60_000 },
});
