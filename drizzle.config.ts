import { defineConfig } from "drizzle-kit";

// Solo se usa para generar migraciones (no necesita conexión).
// Para aplicarlas: npm run db:migrate
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  casing: "snake_case",
  strict: true,
});
