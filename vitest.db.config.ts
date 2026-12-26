import { defineConfig } from "vitest/config";

// Tests des migrations de l'app sur un Postgres jetable (npm run test:db)
export default defineConfig({
  test: { include: ["tests/db/**/*.db.test.ts"], environment: "node", testTimeout: 60_000, hookTimeout: 180_000 },
});
