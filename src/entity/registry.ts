import { camelToSnake } from "./utils.js";
import type { ColumnMetadata, ColumnOptions, EntityMetadata, EntityOptions } from "./types.js";

const registry = new Map<Function, EntityMetadata>();

function ensureEntity(target: Function): EntityMetadata {
  const existing = registry.get(target);
  if (existing) return existing;

  const created: EntityMetadata = {
    name: target.name,
    target,
    table: camelToSnake(target.name),
    columns: {
      createdAt: {
        property: "createdAt",
        column: "created_at",
        type: "string",
        format: "date-time",
        nullable: false,
      },
      updatedAt: {
        property: "updatedAt",
        column: "updated_at",
        type: "string",
        format: "date-time",
        nullable: false,
      },
      deletedAt: {
        property: "deletedAt",
        column: "deleted_at",
        type: "string",
        format: "date-time",
        nullable: true,
      },
    },
  };

  registry.set(target, created);
  return created;
}

export function registerEntity(target: Function, options: EntityOptions): void {
  const meta = ensureEntity(target);
  meta.table = options.table;
  meta.schemaOverride = options.schemaOverride;
}

export function registerColumn(target: object, property: string, options: ColumnOptions, primaryKey = false): void {
  const ctor = (target as { constructor: Function }).constructor;
  const meta = ensureEntity(ctor);

  const column: ColumnMetadata = {
    property,
    column: options.name ?? camelToSnake(property),
    ...options,
    primaryKey,
  };

  meta.columns[property] = column;
  if (primaryKey) {
    meta.primaryKey = property;
    meta.columns[property].nullable = false;
  }
}

export function getEntityMetadata(target: Function): EntityMetadata {
  const found = registry.get(target);
  if (!found) {
    throw new Error(`Entity metadata not found for ${target.name}`);
  }
  return found;
}

export function listEntityMetadata(): EntityMetadata[] {
  return Array.from(registry.values());
}

export function clearRegistry(): void {
  registry.clear();
}
