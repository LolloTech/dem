import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { GenericContainer, Wait } from "testcontainers";
import sql, { type ConnectionPool } from "mssql";

import { BaseEntity, Column, Entity, MssqlAdapter, MssqlBuilder, PrimaryKey, createRepository } from "../src/index.js";
import type { Filter } from "../src/query/types.js";

@Entity({ table: "dogs" })
class DogIntegrationMs extends BaseEntity {
  @PrimaryKey({ type: "string" })
  id!: string;

  @Column({ type: "string" })
  name!: string;

  @Column({ type: "integer", nullable: true })
  age!: number | null;

  @Column({ type: "object", name: "profile_json", dbType: "json", nullable: true })
  profile!: Record<string, unknown> | null;
}

let pool: ConnectionPool;
let stopContainer: (() => Promise<unknown>) | undefined;
let repo: ReturnType<typeof createRepository<DogIntegrationMs>>;
let skipReason: string | null = null;

before(async () => {
  try {
    const container = await new GenericContainer("mcr.microsoft.com/mssql/server:2022-latest")
      .withEnvironment({
        ACCEPT_EULA: "Y",
        MSSQL_SA_PASSWORD: "StrongPassw0rd!",
      })
      .withExposedPorts(1433)
      // MSSQL images can vary log output across versions; wait for open port and then retry login.
      .withWaitStrategy(Wait.forListeningPorts())
      .withStartupTimeout(180000)
      .start();

    stopContainer = () => container.stop();

    pool = await connectMssqlWithRetry({
      server: container.getHost(),
      port: container.getMappedPort(1433),
      user: "sa",
      password: "StrongPassw0rd!",
      database: "master",
      options: {
        encrypt: false,
        trustServerCertificate: true,
      },
    });

    const adapter = new MssqlAdapter(pool);
    repo = createRepository(DogIntegrationMs, {
      adapter,
      builder: new MssqlBuilder(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (isContainerRuntimeUnavailable(message)) {
      skipReason = `Skipping MSSQL integration tests: Docker runtime unavailable. Original error: ${message}`;
      console.warn(skipReason);
      return;
    }
    throw new Error(`Failed to start MSSQL integration test environment. Original error: ${message}`);
  }
});

after(async () => {
  if (pool) await pool.close();
  if (stopContainer) await stopContainer();
});

beforeEach(async () => {
  if (skipReason) return;

  await pool.request().query(`
    IF OBJECT_ID('dbo.dogs', 'U') IS NOT NULL
      DROP TABLE dbo.dogs;

    CREATE TABLE dbo.dogs (
      id NVARCHAR(128) NOT NULL PRIMARY KEY,
      name NVARCHAR(255) NOT NULL,
      age INT NULL,
      profile_json NVARCHAR(MAX) NULL,
      created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
      updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
      deleted_at DATETIME2 NULL
    );
  `);

  await pool.request().query(`
    INSERT INTO dbo.dogs (id, name, age, profile_json)
    VALUES
      ('d1', 'Rex', 4, '{"chipId":"c1"}'),
      ('d2', 'Milo', 2, '{"chipId":"c2"}'),
      ('d3', 'Ghost', 7, '{"chipId":"c3"}');
  `);
});

test("integration mssql: insert executes and persists row", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const res = await repo.insert({
    id: "d4",
    name: "Bolt",
    age: 1,
    profile: { chipId: "c4" },
  });

  assert.equal(res.rowCount, 1);

  const stored = await pool.request().input("id", "d4").query("SELECT id, name, age, profile_json FROM dbo.dogs WHERE id = @id");
  assert.equal(stored.recordset[0]?.id, "d4");
  assert.equal(stored.recordset[0]?.name, "Bolt");
  assert.equal(stored.recordset[0]?.age, 1);
  assert.equal(JSON.parse(stored.recordset[0]?.profile_json ?? "{}").chipId, "c4");
});

test("integration mssql: get and getWhere return expected active rows", async (t) => {
  if (skipReason) return t.skip(skipReason);

  await pool.request().query("UPDATE dbo.dogs SET deleted_at = SYSUTCDATETIME() WHERE id = 'd3'");

  const all = await repo.get();
  assert.equal(all.rows.length, 2);

  const filtered = await repo.getWhere({ name: { eq: "Rex" } });
  assert.equal(filtered.rows.length, 1);
  assert.equal((filtered.rows[0] as { name: string }).name, "Rex");
});

test("integration mssql: getOne and getWhereOne return single row", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const byId = await repo.getOne("d1");
  assert.equal(byId.rows.length, 1);
  assert.equal((byId.rows[0] as { id: string }).id, "d1");

  const byFilter = await repo.getWhereOne({ name: { like: "Mi%" } });
  assert.equal(byFilter.rows.length, 1);
  assert.equal((byFilter.rows[0] as { name: string }).name, "Milo");
});

test("integration mssql: update and updateWhere mutate data", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const updateRes = await repo.update("d1", { name: "Rex Prime" });
  assert.equal(updateRes.rowCount, 1);

  const updated = await pool.request().input("id", "d1").query("SELECT name FROM dbo.dogs WHERE id = @id");
  assert.equal(updated.recordset[0]?.name, "Rex Prime");

  const whereFilter: Filter = { name: { like: "Mi%" } };
  const updateWhereRes = await repo.updateWhere(whereFilter, { age: 10 });
  assert.equal(updateWhereRes.rowCount, 1);

  const updatedWhere = await pool.request().input("id", "d2").query("SELECT age FROM dbo.dogs WHERE id = @id");
  assert.equal(updatedWhere.recordset[0]?.age, 10);
});

test("integration mssql: delete and deleteWhere perform soft delete", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const deleteRes = await repo.delete("d1");
  assert.equal(deleteRes.rowCount, 1);

  const deleted = await pool.request().input("id", "d1").query("SELECT deleted_at FROM dbo.dogs WHERE id = @id");
  assert.ok(deleted.recordset[0]?.deleted_at);

  const deleteWhereRes = await repo.deleteWhere({ name: { eq: "Milo" } });
  assert.equal(deleteWhereRes.rowCount, 1);

  const getRes = await repo.get();
  assert.equal(getRes.rows.length, 1);
  assert.equal((getRes.rows[0] as { id: string }).id, "d3");
});

test("integration mssql: hardDelete and hardDeleteWhere remove rows", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const hardDeleteRes = await repo.hardDelete("d1");
  assert.equal(hardDeleteRes.rowCount, 1);

  const rowAfterHardDelete = await pool.request().input("id", "d1").query("SELECT id FROM dbo.dogs WHERE id = @id");
  assert.equal(rowAfterHardDelete.recordset.length, 0);

  const hardDeleteWhereRes = await repo.hardDeleteWhere({ name: { like: "Mi%" } });
  assert.equal(hardDeleteWhereRes.rowCount, 1);

  const remaining = await pool.request().query("SELECT id FROM dbo.dogs ORDER BY id");
  assert.deepEqual(
    remaining.recordset.map((row: { id: string }) => row.id),
    ["d3"],
  );
});

test("integration mssql: executeRaw runs parameterized SQL", async (t) => {
  if (skipReason) return t.skip(skipReason);

  const rawRes = await repo.executeRaw("SELECT id, name FROM dbo.dogs WHERE id = @p1", ["d2"]);
  assert.equal(rawRes.rows.length, 1);
  assert.equal((rawRes.rows[0] as { id: string }).id, "d2");
  assert.equal((rawRes.rows[0] as { name: string }).name, "Milo");
});

function isContainerRuntimeUnavailable(message: string): boolean {
  return message.includes("Could not find a working container runtime strategy");
}

async function connectMssqlWithRetry(config: sql.config, retries = 12, delayMs = 5000): Promise<ConnectionPool> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      return await new sql.ConnectionPool(config).connect();
    } catch (error) {
      lastError = error;
      if (attempt === retries) {
        break;
      }
      await sleep(delayMs);
    }
  }

  const message = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`MSSQL connection failed after retries: ${message}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
