import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { BaseEntity, Column, Entity, PrimaryKey } from "../src/index.js";
import { generateSchemas } from "../src/cli/commands/generate-schemas.js";

@Entity({ table: "dogs" })
class Dog extends BaseEntity {
  @PrimaryKey({ type: "string", format: "uuid" })
  id!: string;

  @Column({ type: "string", minLength: 1 })
  name!: string;

  @Column({ type: "object", dbType: "json", name: "profile_json", nullable: true })
  profile!: Record<string, unknown> | null;
}

test("generateSchemas writes to <root>/db/schemas by default", async () => {
  const root = await mkdtemp(join(tmpdir(), "gummy-cli-default-"));
  const result = await generateSchemas(root, { clean: false, format: "pretty" });

  assert.equal(result.outDir, join(root, "db", "schemas"));

  const index = JSON.parse(await readFile(join(result.outDir, "index.json"), "utf8")) as Record<string, string>;
  assert.equal(index.Dog, "Dog.schema.json");

  const dogSchema = JSON.parse(await readFile(join(result.outDir, "Dog.schema.json"), "utf8")) as Record<string, unknown>;
  assert.equal(dogSchema.$id, "Dog");
});

test("generateSchemas supports relative and absolute out paths", async () => {
  const root = await mkdtemp(join(tmpdir(), "gummy-cli-out-"));

  const relative = await generateSchemas(root, { out: "custom/schemas", clean: false, format: "compact" });
  assert.equal(relative.outDir, join(root, "custom", "schemas"));

  const absoluteDir = await mkdtemp(join(tmpdir(), "gummy-cli-abs-"));
  const absolute = await generateSchemas(root, { out: absoluteDir, clean: false, format: "pretty" });
  assert.equal(absolute.outDir, absoluteDir);
});

test("generateSchemas supports --clean behavior", async () => {
  const root = await mkdtemp(join(tmpdir(), "gummy-cli-clean-"));
  const outDir = join(root, "db", "schemas");
  await generateSchemas(root, { clean: false, format: "pretty" });
  await writeFile(join(outDir, "stale.tmp"), "stale", "utf8");

  await generateSchemas(root, { clean: true, format: "pretty" });

  await assert.rejects(readFile(join(outDir, "stale.tmp"), "utf8"));
});

test("generateSchemas fails for invalid schema structure", async () => {
  @Entity({ table: "bad", schemaOverride: { type: "array" } })
  class BadEntity extends BaseEntity {
    @PrimaryKey({ type: "string" })
    id!: string;
  }

  const root = await mkdtemp(join(tmpdir(), "gummy-cli-invalid-"));

  await assert.rejects(
    generateSchemas(root, { clean: false, format: "pretty" }),
    /Schema generation failed for BadEntity/,
  );
});

test("generateSchemas fails if output path is an existing file", async () => {
  @Entity({ table: "dogs" })
  class MinimalDog extends BaseEntity {
    @PrimaryKey({ type: "string" })
    id!: string;
  }

  const root = await mkdtemp(join(tmpdir(), "gummy-cli-path-file-"));
  const outFile = join(root, "already-a-file");
  await writeFile(outFile, "content", "utf8");

  await assert.rejects(generateSchemas(root, { out: outFile, clean: false, format: "pretty" }));
});
