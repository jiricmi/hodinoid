import { defineConfig } from 'vitest/config';

// A fixed zone: the core turns the clock into local Days
process.env.TZ = 'Europe/Prague';

export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
