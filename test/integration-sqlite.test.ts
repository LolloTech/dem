import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { open, type Database } from "sqlite";
import sqlite3 from "sqlite3";

import { BaseEntity, Column, Entity, PrimaryKey, SqliteAdapter, SqliteBuilder, createRepository } from "../src/index.js";
import type { Filter } from "../src/query/types.js";

@Entity({ table: "dogs" })
class DogIntegrationSqlite extends BaseEntity {
  @PrimaryKey({ type: "string" })
  id!: string;

  @Column({ type: "string" })
  name!: string;

  @Column({ type: "integer", nullable: true })
  age!: number | null;

  @Column({ type: "object", name: "profile_json", dbType: "json", nullable: true })
  profile!: Record<string, unknown> | null;
}

let db: Database;
let repo: ReturnType<typeof createRepository<DogIntegrationSqlite>>;
let skipJsonReason: string | null = null;

before(async () => {
  db = await open({
    filename: ":memory:",
    driver: sqlite3.Database,
  });

  const adapter = new SqliteAdapter(db);
  repo = createRepository(DogIntegrationSqlite, {
    adapter,
    builder: new SqliteBuilder(),
  });

  try {
    await db.get("SELECT json_extract('{\"chipId\":\"c1\"}', '$.chipId') AS chip");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    skipJsonReason = `Skipping SQLite JSON-path test: JSON1 extension unavailable. ${message}`;
  }
});

after(async () => {
  if (db) {
    await db.close();
  }
});

beforeEach(async () => {
  await db.exec(`
    DROP TABLE IF EXISTS dogs;

    CREATE TABLE dogs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      age INTEGER NULL,
      profile_json TEXT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT NULL
    );
  `);

  await db.exec(`
    INSERT INTO dogs (id, name, age, profile_json)
    VALUES
      ('d1', 'Rex', 4, '{"chipId":"c1"}'),
      ('d2', 'Milo', 2, '{"chipId":"c2"}'),
      ('d3', 'Ghost', 7, '{"chipId":"c3"}');
  `);
});

test("integration sqlite: insert executes and persists row", async () => {
  const res = await repo.insert({
    id: "d4",
    name: "Bolt",
    age: 1,
    profile: { chipId: "c4" },
  });

  assert.equal(res.rowCount, 1);

  const stored = await db.get<{ id: string; name: string; age: number; profile_json: string }>(
    "SELECT id, name, age, profile_json FROM dogs WHERE id = ?",
    ["d4"],
  );

  assert.equal(stored?.id, "d4");
  assert.equal(stored?.name, "Bolt");
  assert.equal(stored?.age, 1);
  assert.equal(JSON.parse(stored?.profile_json ?? "{}").chipId, "c4");
});

test("integration sqlite: get and getWhere return expected active rows", async () => {
  await db.run("UPDATE dogs SET deleted_at = datetime('now') WHERE id = ?", ["d3"]);

  const all = await repo.get();
  assert.equal(all.rows.length, 2);

  const filtered = await repo.getWhere({ name: { eq: "Rex" } });
  assert.equal(filtered.rows.length, 1);
  assert.equal((filtered.rows[0] as { name: string }).name, "Rex");
});

test("integration sqlite: getOne and getWhereOne return single row", async () => {
  const byId = await repo.getOne("d1");
  assert.equal(byId.rows.length, 1);
  assert.equal((byId.rows[0] as { id: string }).id, "d1");

  const byFilter = await repo.getWhereOne({ name: { like: "Mi%" } });
  assert.equal(byFilter.rows.length, 1);
  assert.equal((byFilter.rows[0] as { name: string }).name, "Milo");
});

test("integration sqlite: update and updateWhere mutate data", async () => {
  const updateRes = await repo.update("d1", { name: "Rex Prime" });
  assert.equal(updateRes.rowCount, 1);

  const updated = await db.get<{ name: string }>("SELECT name FROM dogs WHERE id = ?", ["d1"]);
  assert.equal(updated?.name, "Rex Prime");

  const whereFilter: Filter = { name: { like: "Mi%" } };
  const updateWhereRes = await repo.updateWhere(whereFilter, { age: 10 });
  assert.equal(updateWhereRes.rowCount, 1);

  const updatedWhere = await db.get<{ age: number }>("SELECT age FROM dogs WHERE id = ?", ["d2"]);
  assert.equal(updatedWhere?.age, 10);
});

test("integration sqlite: delete and deleteWhere perform soft delete", async () => {
  const deleteRes = await repo.delete("d1");
  assert.equal(deleteRes.rowCount, 1);

  const deleted = await db.get<{ deleted_at: string | null }>("SELECT deleted_at FROM dogs WHERE id = ?", ["d1"]);
  assert.ok(deleted?.deleted_at);

  const deleteWhereRes = await repo.deleteWhere({ name: { eq: "Milo" } });
  assert.equal(deleteWhereRes.rowCount, 1);

  const getRes = await repo.get();
  assert.equal(getRes.rows.length, 1);
  assert.equal((getRes.rows[0] as { id: string }).id, "d3");
});

test("integration sqlite: hardDelete and hardDeleteWhere remove rows", async () => {
  const hardDeleteRes = await repo.hardDelete("d1");
  assert.equal(hardDeleteRes.rowCount, 1);

  const rowAfterHardDelete = await db.get("SELECT id FROM dogs WHERE id = ?", ["d1"]);
  assert.equal(rowAfterHardDelete, undefined);

  const hardDeleteWhereRes = await repo.hardDeleteWhere({ name: { like: "Mi%" } });
  assert.equal(hardDeleteWhereRes.rowCount, 1);

  const remaining = await db.all<Array<{ id: string }>>("SELECT id FROM dogs ORDER BY id");
  assert.deepEqual(
    remaining.map((row: { id: string }) => row.id),
    ["d3"],
  );
});

test("integration sqlite: executeRaw runs parameterized SQL", async () => {
  const rawRes = await repo.executeRaw("SELECT id, name FROM dogs WHERE id = ?", ["d2"]);
  assert.equal(rawRes.rows.length, 1);
  assert.equal((rawRes.rows[0] as { id: string }).id, "d2");
  assert.equal((rawRes.rows[0] as { name: string }).name, "Milo");
});

test("integration sqlite: jsonPathEq works when JSON1 is available", async (t) => {
  if (skipJsonReason) return t.skip(skipJsonReason);

  const res = await repo.getWhere({ profile: { jsonPathEq: ["$.chipId", "c2"] } });
  assert.equal(res.rows.length, 1);
  assert.equal((res.rows[0] as { id: string }).id, "d2");
});
