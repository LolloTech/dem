import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { GenericContainer, Wait } from "testcontainers";
import { Pool } from "pg";

import { BaseEntity, Column, Entity, PostgresBuilder, PostgresAdapter, PrimaryKey, createRepository } from "../src/index.js";
import type { Filter } from "../src/query/types.js";

@Entity({ table: "dogs" })
class DogIntegration extends BaseEntity {
  @PrimaryKey({ type: "string" })
  id!: string;

  @Column({ type: "string" })
  name!: string;

  @Column({ type: "integer", nullable: true })
  age!: number | null;

  @Column({ type: "object", name: "profile_json", dbType: "json", nullable: true })
  profile!: Record<string, unknown> | null;
}

let pool: Pool;
let stopContainer: (() => Promise<unknown>) | undefined;
let repo: ReturnType<typeof createRepository<DogIntegration>>;
let skipReason: string | null = null;

before(async () => {
  try {
    const container = await new GenericContainer("postgres:16-alpine")
      .withEnvironment({
        POSTGRES_DB: "gummy_test",
        POSTGRES_USER: "gummy",
        POSTGRES_PASSWORD: "gummy",
      })
      .withExposedPorts(5432)
      // Postgres emits this twice during init+final startup; wait for the final ready state.
      .withWaitStrategy(Wait.forLogMessage("database system is ready to accept connections", 2))
      .start();

    stopContainer = () => container.stop();

    pool = new Pool({
      host: container.getHost(),
      port: container.getMappedPort(5432),
      database: "gummy_test",
      user: "gummy",
      password: "gummy",
    });

    const adapter = new PostgresAdapter(pool);
    repo = createRepository(DogIntegration, {
      adapter,
      builder: new PostgresBuilder(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    skipReason = `Skipping PostgreSQL integration tests: Docker runtime unavailable. Original error: ${message}`;
    console.warn(skipReason);
  }
});

after(async () => {
  if (pool) await pool.end();
  if (stopContainer) await stopContainer();
});

beforeEach(async () => {
  if (skipReason) return;

  await pool.query("DROP TABLE IF EXISTS dogs");
  await pool.query(`
    CREATE TABLE dogs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      age INTEGER NULL,
      profile_json JSONB NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at TIMESTAMPTZ NULL
    )
  `);

  await pool.query(
    `INSERT INTO dogs (id, name, age, profile_json) VALUES
      ('d1', 'Rex', 4, '{"chipId":"c1"}'),
      ('d2', 'Milo', 2, '{"chipId":"c2"}'),
      ('d3', 'Ghost', 7, '{"chipId":"c3"}')`,
  );
});

test("integration: insert executes and persists row", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const res = await repo.insert({
    id: "d4",
    name: "Bolt",
    age: 1,
    profile: { chipId: "c4" },
  });

  assert.equal(res.rowCount, 1);

  const stored = await pool.query("SELECT id, name, age, profile_json FROM dogs WHERE id = $1", ["d4"]);
  assert.equal(stored.rows[0]?.id, "d4");
  assert.equal(stored.rows[0]?.name, "Bolt");
  assert.equal(stored.rows[0]?.age, 1);
  assert.equal(stored.rows[0]?.profile_json.chipId, "c4");
});

test("integration: get and getWhere return expected active rows", async (t) => {
  if (skipReason) return t.skip(skipReason);

  await pool.query("UPDATE dogs SET deleted_at = NOW() WHERE id = 'd3'");

  const all = await repo.get();
  assert.equal(all.rows.length, 2);

  const filtered = await repo.getWhere({ name: { eq: "Rex" } });
  assert.equal(filtered.rows.length, 1);
  assert.equal((filtered.rows[0] as { name: string }).name, "Rex");
});

test("integration: getOne and getWhereOne return single row", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const byId = await repo.getOne("d1");
  assert.equal(byId.rows.length, 1);
  assert.equal((byId.rows[0] as { id: string }).id, "d1");

  const byFilter = await repo.getWhereOne({ name: { like: "Mi%" } });
  assert.equal(byFilter.rows.length, 1);
  assert.equal((byFilter.rows[0] as { name: string }).name, "Milo");
});

test("integration: update and updateWhere mutate data", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const updateRes = await repo.update("d1", { name: "Rex Prime" });
  assert.equal(updateRes.rowCount, 1);

  const updated = await pool.query("SELECT name FROM dogs WHERE id = $1", ["d1"]);
  assert.equal(updated.rows[0]?.name, "Rex Prime");

  const whereFilter: Filter = { name: { like: "Mi%" } };
  const updateWhereRes = await repo.updateWhere(whereFilter, { age: 10 });
  assert.equal(updateWhereRes.rowCount, 1);

  const updatedWhere = await pool.query("SELECT age FROM dogs WHERE id = $1", ["d2"]);
  assert.equal(updatedWhere.rows[0]?.age, 10);
});

test("integration: delete and deleteWhere perform soft delete", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const deleteRes = await repo.delete("d1");
  assert.equal(deleteRes.rowCount, 1);

  const deleted = await pool.query("SELECT deleted_at FROM dogs WHERE id = $1", ["d1"]);
  assert.ok(deleted.rows[0]?.deleted_at);

  const deleteWhereRes = await repo.deleteWhere({ name: { eq: "Milo" } });
  assert.equal(deleteWhereRes.rowCount, 1);

  const getRes = await repo.get();
  assert.equal(getRes.rows.length, 1);
  assert.equal((getRes.rows[0] as { id: string }).id, "d3");
});

test("integration: hardDelete and hardDeleteWhere remove rows", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const hardDeleteRes = await repo.hardDelete("d1");
  assert.equal(hardDeleteRes.rowCount, 1);

  const rowAfterHardDelete = await pool.query("SELECT id FROM dogs WHERE id = $1", ["d1"]);
  assert.equal(rowAfterHardDelete.rows.length, 0);

  const hardDeleteWhereRes = await repo.hardDeleteWhere({ name: { like: "Mi%" } });
  assert.equal(hardDeleteWhereRes.rowCount, 1);

  const remaining = await pool.query("SELECT id FROM dogs ORDER BY id");
  assert.deepEqual(
    remaining.rows.map((row: { id: string }) => row.id),
    ["d3"],
  );
});

test("integration: executeRaw runs parameterized SQL", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const rawRes = await repo.executeRaw("SELECT id, name FROM dogs WHERE id = $1", ["d2"]);
  assert.equal(rawRes.rows.length, 1);
  assert.equal((rawRes.rows[0] as { id: string }).id, "d2");
  assert.equal((rawRes.rows[0] as { name: string }).name, "Milo");
});
