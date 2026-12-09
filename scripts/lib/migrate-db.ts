import type { Db } from "../../src/server/db/connect";

export async function migrateDb(db: Db, kind: "pglite" | "neon"): Promise<void> {
  const { migrate } =
    kind === "pglite"
      ? await import("drizzle-orm/pglite/migrator")
      : await import("drizzle-orm/neon-serverless/migrator");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- los dos migradores esperan su propio tipo de db
  await migrate(db as any, { migrationsFolder: "./drizzle" });
}
