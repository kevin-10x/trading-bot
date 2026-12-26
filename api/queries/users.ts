import { eq } from "drizzle-orm";
import * as schema from "@db/schema";
import type { InsertUser, User } from "@db/schema";
import { getDb } from "./connection";
import { env } from "../lib/env";

// MOCKED — in-memory fallback when MySQL is unavailable
const mockUsers = new Map<string, User>();
let nextMockId = 1;

export async function findUserByUnionId(unionId: string) {
  const db = getDb();
  if (!db) {
    return mockUsers.get(unionId);
  }
  try {
    const rows = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.unionId, unionId))
      .limit(1);
    return rows.at(0);
  } catch (err) {
    console.warn("[AI Studio] DB query failed — falling back to mock user store", err);
    return mockUsers.get(unionId);
  }
}

export async function upsertUser(data: InsertUser) {
  const values = { ...data };
  const updateSet: Partial<InsertUser> = {
    lastSignInAt: new Date(),
    ...data,
  };

  if (
    values.role === undefined &&
    values.unionId &&
    values.unionId === env.ownerUnionId
  ) {
    values.role = "admin";
    updateSet.role = "admin";
  }

  const db = getDb();
  if (!db) {
    const existing = mockUsers.get(values.unionId);
    const now = new Date();
    mockUsers.set(values.unionId, {
      id: existing?.id ?? nextMockId++,
      unionId: values.unionId,
      name: values.name ?? existing?.name ?? null,
      email: values.email ?? existing?.email ?? null,
      avatar: values.avatar ?? existing?.avatar ?? null,
      role: values.role ?? existing?.role ?? "user",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      lastSignInAt: values.lastSignInAt ?? now,
    });
    return;
  }

  await db
    .insert(schema.users)
    .values(values)
    .onDuplicateKeyUpdate({ set: updateSet });
}
