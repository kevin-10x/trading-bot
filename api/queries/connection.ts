import { drizzle } from "drizzle-orm/mysql2";
import { env } from "../lib/env";
import * as schema from "@db/schema";
import * as relations from "@db/relations";

const fullSchema = { ...schema, ...relations };

type DbInstance = ReturnType<typeof drizzle<typeof fullSchema>>;

let instance: DbInstance | null = null;
let mockWarned = false;

export function getDb(): DbInstance | null {
  if (instance) return instance;

  if (!env.databaseUrl) {
    if (!mockWarned) {
      console.warn(
        "[AI Studio] Database not configured (DATABASE_URL missing) — using in-memory mock",
      );
      mockWarned = true;
    }
    return null;
  }

  try {
    instance = drizzle(env.databaseUrl, {
      mode: "planetscale",
      schema: fullSchema,
    });
    return instance;
  } catch (err) {
    if (!mockWarned) {
      console.warn(
        "[AI Studio] Database not connected — using in-memory mock",
        err,
      );
      mockWarned = true;
    }
    return null;
  }
}
