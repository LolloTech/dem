import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import { buildSchema } from "../../schema/build-schema.js";
import { listEntityMetadata } from "../../entity/registry.js";
import { validateGeneratedSchema } from "../../validation/schema-check.js";
import { loadProjectConfig } from "../load-config.js";
import type { GenerateSchemasArgs } from "../args.js";

export interface GenerateSchemasResult {
  outDir: string;
  filesWritten: number;
}

export async function generateSchemas(projectRoot: string, args: GenerateSchemasArgs): Promise<GenerateSchemasResult> {
  const config = await loadProjectConfig(projectRoot);
  if (config?.register) {
    await config.register();
  }

  const entities = config?.entities ?? listEntityMetadata().map((meta) => meta.target);
  if (!entities || entities.length === 0) {
    throw new Error("No entities found. Export entities in gummy.config.* or register them before running the CLI");
  }

  const outDir = resolveOutDir(projectRoot, args.out);
  await mkdir(outDir, { recursive: true });

  if (args.clean) {
    const entries = await readdir(outDir);
    await Promise.all(entries.map((entry) => rm(join(outDir, entry), { recursive: true, force: true })));
  }

  const manifest: Record<string, string> = {};
  let filesWritten = 0;

  for (const entity of entities) {
    const schema = buildSchema(entity);
    const validation = validateGeneratedSchema(schema);
    if (!validation.valid) {
      throw new Error(`Schema generation failed for ${entity.name}: ${validation.errors.join("; ")}`);
    }

    const filename = `${entity.name}.schema.json`;
    const filepath = join(outDir, filename);
    const payload = args.format === "compact" ? JSON.stringify(schema) : `${JSON.stringify(schema, null, 2)}\n`;
    await writeFile(filepath, payload, "utf8");
    manifest[entity.name] = filename;
    filesWritten += 1;
  }

  const indexFile = join(outDir, "index.json");
  const indexPayload = args.format === "compact" ? JSON.stringify(manifest) : `${JSON.stringify(manifest, null, 2)}\n`;
  await writeFile(indexFile, indexPayload, "utf8");

  return {
    outDir,
    filesWritten,
  };
}

function resolveOutDir(projectRoot: string, out: string | undefined): string {
  if (!out) return resolve(projectRoot, "db", "schemas");
  if (isAbsolute(out)) return out;
  return resolve(projectRoot, out);
}

export async function readGeneratedSchema(pathname: string): Promise<Record<string, unknown>> {
  const raw = await readFile(pathname, "utf8");
  return JSON.parse(raw) as Record<string, unknown>;
}
