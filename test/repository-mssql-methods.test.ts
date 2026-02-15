import test from "node:test";
import assert from "node:assert/strict";

import { BaseEntity, Column, Entity, PrimaryKey, createRepository } from "../src/index.js";
import type { DbAdapter } from "../src/db/adapter.js";
import { MssqlBuilder } from "../src/query/dialects/mssql-builder.js";

@Entity({ table: "dogs" })
class DogMs extends BaseEntity {
  @PrimaryKey({ type: "string" })
  id!: string;

  @Column({ type: "string" })
  name!: string;

  @Column({ type: "object", name: "profile_json", dbType: "json", nullable: true })
  profile!: Record<string, unknown> | null;
}

class CaptureAdapter implements DbAdapter {
  public readonly seen: Array<{ sql: string; params: unknown[] }> = [];

  async query<T = unknown>(sql: string, params: unknown[]) {
    this.seen.push({ sql, params });
    return { rows: [] as T[], rowCount: 0 };
  }
}

function setup() {
  const adapter = new CaptureAdapter();
  const repo = createRepository(DogMs, {
    adapter,
    builder: new MssqlBuilder(),
  });
  return { adapter, repo };
}

test("mssql: get generates SELECT with default soft-delete filter", async () => {
  const { adapter, repo } = setup();
  await repo.get();

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^SELECT .* FROM \[dogs\] WHERE \[deleted_at\] IS NULL$/);
  assert.deepEqual(call?.params, []);
});

test("mssql: getWhere generates SELECT with provided filter", async () => {
  const { adapter, repo } = setup();
  await repo.getWhere({ name: { eq: "Rex" } });

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^SELECT .* FROM \[dogs\] WHERE \(\[deleted_at\] IS NULL AND \[name\] = @p1\)$/);
  assert.deepEqual(call?.params, ["Rex"]);
});

test("mssql: getOne generates SELECT by id with TOP (1)", async () => {
  const { adapter, repo } = setup();
  await repo.getOne("d1");

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^SELECT TOP \(1\) .* FROM \[dogs\] WHERE \(\[deleted_at\] IS NULL AND \[id\] = @p1\)$/);
  assert.deepEqual(call?.params, ["d1"]);
});

test("mssql: getWhereOne generates SELECT by filter with TOP (1)", async () => {
  const { adapter, repo } = setup();
  await repo.getWhereOne({ name: { like: "R%" } });

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^SELECT TOP \(1\) .* FROM \[dogs\] WHERE \(\[deleted_at\] IS NULL AND \[name\] LIKE @p1\)$/);
  assert.deepEqual(call?.params, ["R%"]);
});

test("mssql: insert generates INSERT", async () => {
  const { adapter, repo } = setup();
  await repo.insert({ id: "d1", name: "Rex", profile: { chipId: "c1" } });

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^INSERT INTO \[dogs\] \(\[id\], \[name\], \[profile_json\]\) VALUES \(@p1, @p2, @p3\)$/);
  assert.deepEqual(call?.params, ["d1", "Rex", { chipId: "c1" }]);
});

test("mssql: update generates UPDATE by id", async () => {
  const { adapter, repo } = setup();
  await repo.update("d1", { name: "Rex 2" });

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^UPDATE \[dogs\] SET \[name\] = @p1 WHERE \[id\] = @p2$/);
  assert.deepEqual(call?.params, ["Rex 2", "d1"]);
});

test("mssql: updateWhere generates UPDATE with filter", async () => {
  const { adapter, repo } = setup();
  await repo.updateWhere({ name: { like: "R%" } }, { profile: { chipId: "c2" } });

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^UPDATE \[dogs\] SET \[profile_json\] = @p1 WHERE \[name\] LIKE @p2$/);
  assert.deepEqual(call?.params, [{ chipId: "c2" }, "R%"]);
});

test("mssql: delete generates soft-delete UPDATE by id", async () => {
  const { adapter, repo } = setup();
  await repo.delete("d1");

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^UPDATE \[dogs\] SET \[deleted_at\] = @p1 WHERE \[id\] = @p2$/);
  assert.equal(typeof call?.params[0], "string");
  assert.equal(call?.params[1], "d1");
});

test("mssql: deleteWhere generates soft-delete UPDATE with filter", async () => {
  const { adapter, repo } = setup();
  await repo.deleteWhere({ name: { eq: "Rex" } });

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^UPDATE \[dogs\] SET \[deleted_at\] = @p1 WHERE \[name\] = @p2$/);
  assert.equal(typeof call?.params[0], "string");
  assert.equal(call?.params[1], "Rex");
});

test("mssql: hardDelete generates DELETE by id", async () => {
  const { adapter, repo } = setup();
  await repo.hardDelete("d1");

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^DELETE FROM \[dogs\] WHERE \[id\] = @p1$/);
  assert.deepEqual(call?.params, ["d1"]);
});

test("mssql: hardDeleteWhere generates DELETE with filter", async () => {
  const { adapter, repo } = setup();
  await repo.hardDeleteWhere({ name: { eq: "Rex" } });

  const call = adapter.seen[0];
  assert.match(call?.sql ?? "", /^DELETE FROM \[dogs\] WHERE \[name\] = @p1$/);
  assert.deepEqual(call?.params, ["Rex"]);
});

test("mssql: executeRaw passes SQL and params through adapter", async () => {
  const { adapter, repo } = setup();
  await repo.executeRaw("SELECT 1 WHERE id = @p1", ["d1"]);

  const call = adapter.seen[0];
  assert.equal(call?.sql, "SELECT 1 WHERE id = @p1");
  assert.deepEqual(call?.params, ["d1"]);
});
