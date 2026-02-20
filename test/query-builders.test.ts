import test from "node:test";
import assert from "node:assert/strict";

import { BaseEntity, Column, Entity, PrimaryKey } from "../src/index.js";
import { getEntityMetadata } from "../src/entity/registry.js";
import { PostgresBuilder } from "../src/query/dialects/postgres-builder.js";
import { MssqlBuilder } from "../src/query/dialects/mssql-builder.js";
import { SqliteBuilder } from "../src/query/dialects/sqlite-builder.js";

@Entity({ table: "dogs" })
class Dog extends BaseEntity {
  @PrimaryKey({ type: "string" })
  id!: string;

  @Column({ type: "string" })
  name!: string;

  @Column({ type: "object", name: "profile_json", dbType: "json", nullable: true })
  profile!: Record<string, unknown> | null;
}

test("postgres builds JSON path query with postgres syntax", () => {
  const meta = getEntityMetadata(Dog);
  const builder = new PostgresBuilder();

  const built = builder.buildSelect(meta, {
    profile: { jsonPathEq: ["$.chipId", "abc"] },
  });

  assert.match(built.sql, /#>> '\{chipId\}' = \$1/);
  assert.deepEqual(built.params, ["abc"]);
});

test("mssql builds JSON path query with JSON_VALUE syntax", () => {
  const meta = getEntityMetadata(Dog);
  const builder = new MssqlBuilder();

  const built = builder.buildSelect(meta, {
    profile: { jsonPathEq: ["$.chipId", "abc"] },
  });

  assert.match(built.sql, /JSON_VALUE\(\[profile_json\], '\$\.chipId'\) = @p1/);
  assert.deepEqual(built.params, ["abc"]);
});

test("placeholder style differs between postgres and mssql", () => {
  const meta = getEntityMetadata(Dog);
  const pg = new PostgresBuilder();
  const ms = new MssqlBuilder();

  const pgUpdate = pg.buildUpdate(meta, { name: "Rex" }, { id: { eq: "1" } });
  const msUpdate = ms.buildUpdate(meta, { name: "Rex" }, { id: { eq: "1" } });

  assert.match(pgUpdate.sql, /\$1/);
  assert.match(pgUpdate.sql, /\$2/);
  assert.match(msUpdate.sql, /@p1/);
  assert.match(msUpdate.sql, /@p2/);
});

test("sqlite builds JSON path query with json_extract syntax", () => {
  const meta = getEntityMetadata(Dog);
  const builder = new SqliteBuilder();

  const built = builder.buildSelect(meta, {
    profile: { jsonPathEq: ["$.chipId", "abc"] },
  });

  assert.match(built.sql, /json_extract\("profile_json", '\$\.chipId'\) = \?/);
  assert.deepEqual(built.params, ["abc"]);
});

test("placeholder style includes sqlite positional placeholders", () => {
  const meta = getEntityMetadata(Dog);
  const sqlite = new SqliteBuilder();

  const sqliteUpdate = sqlite.buildUpdate(meta, { name: "Rex" }, { id: { eq: "1" } });

  assert.equal((sqliteUpdate.sql.match(/\?/g) ?? []).length, 2);
  assert.deepEqual(sqliteUpdate.params, ["Rex", "1"]);
});
