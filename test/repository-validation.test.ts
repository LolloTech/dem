import test from "node:test";
import assert from "node:assert/strict";

import { BaseEntity, Column, Entity, PrimaryKey, createRepository } from "../src/index.js";
import type { DbAdapter } from "../src/db/adapter.js";
import { PostgresBuilder } from "../src/query/dialects/postgres-builder.js";
import { ValidationManager } from "../src/validation/manager.js";

@Entity({ table: "dogs" })
class Dog extends BaseEntity {
  @PrimaryKey({ type: "string" })
  id!: string;

  @Column({ type: "string" })
  name!: string;
}

class CaptureAdapter implements DbAdapter {
  public readonly seen: Array<{ sql: string; params: unknown[] }> = [];

  async query<T = unknown>(sql: string, params: unknown[]) {
    this.seen.push({ sql, params });
    return { rows: [] as T[], rowCount: 0 };
  }
}

test("validation mode defaults to startup", () => {
  const manager = new ValidationManager();
  assert.equal(manager.getMode(), "startup");
});

test("executeRaw enforces parameter array and passes through", async () => {
  const adapter = new CaptureAdapter();
  const repo = createRepository(Dog, {
    adapter,
    builder: new PostgresBuilder(),
  });

  await repo.executeRaw("SELECT 1 WHERE id = $1", ["123"]);
  assert.equal(adapter.seen.length, 1);
  assert.equal(adapter.seen[0]?.sql, "SELECT 1 WHERE id = $1");

  await assert.rejects(async () => {
    await repo.executeRaw("SELECT 1", null as unknown as unknown[]);
  }, /requires parameter array/);
});
