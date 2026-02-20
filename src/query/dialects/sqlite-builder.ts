import type { EntityMetadata } from "../../entity/types.js";
import { compileFilter, mapPropertyToColumn, softDeleteFilter } from "../common.js";
import type { BuiltQuery, DialectBuilder, Filter, QueryOptions } from "../types.js";

export class SqliteBuilder implements DialectBuilder {
  readonly dialect = "sqlite" as const;

  buildSelect(meta: EntityMetadata, filter?: Filter, options?: QueryOptions): BuiltQuery {
    const params: unknown[] = [];
    const ctx = {
      params,
      next(value: unknown): string {
        params.push(value);
        return "?";
      },
    };

    const baseFilter = softDeleteFilter(options?.includeDeleted);
    const fullFilter = combineFilters(baseFilter, filter);
    const where = compileFilter(meta, fullFilter, ctx, sqliteOps);
    const selectColumns = Object.values(meta.columns).map((column) => `"${column.column}"`).join(", ");

    let sql = `SELECT ${selectColumns} FROM "${meta.table}" WHERE ${where}`;
    if (options?.limit !== undefined) {
      sql += ` LIMIT ${Math.max(1, options.limit)}`;
    }

    return { sql, params };
  }

  buildInsert(meta: EntityMetadata, data: Record<string, unknown>): BuiltQuery {
    const params: unknown[] = [];
    const columns: string[] = [];
    const placeholders: string[] = [];

    for (const [property, value] of Object.entries(data)) {
      const column = mapPropertyToColumn(meta, property);
      columns.push(`"${column}"`);
      params.push(value);
      placeholders.push("?");
    }

    return {
      sql: `INSERT INTO "${meta.table}" (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
      params,
    };
  }

  buildUpdate(meta: EntityMetadata, data: Record<string, unknown>, filter: Filter): BuiltQuery {
    const params: unknown[] = [];
    const set: string[] = [];

    for (const [property, value] of Object.entries(data)) {
      const column = mapPropertyToColumn(meta, property);
      params.push(value);
      set.push(`"${column}" = ?`);
    }

    const ctx = {
      params,
      next(value: unknown): string {
        params.push(value);
        return "?";
      },
    };

    const where = compileFilter(meta, filter, ctx, sqliteOps);
    return {
      sql: `UPDATE "${meta.table}" SET ${set.join(", ")} WHERE ${where}`,
      params,
    };
  }

  buildSoftDelete(meta: EntityMetadata, filter: Filter): BuiltQuery {
    return this.buildUpdate(meta, { deletedAt: new Date().toISOString() }, filter);
  }

  buildHardDelete(meta: EntityMetadata, filter: Filter): BuiltQuery {
    const params: unknown[] = [];
    const ctx = {
      params,
      next(value: unknown): string {
        params.push(value);
        return "?";
      },
    };

    const where = compileFilter(meta, filter, ctx, sqliteOps);
    return {
      sql: `DELETE FROM "${meta.table}" WHERE ${where}`,
      params,
    };
  }
}

const sqliteOps = {
  equals: (column: string, placeholder: string) => `"${column}" = ${placeholder}`,
  notEquals: (column: string, placeholder: string) => `"${column}" <> ${placeholder}`,
  gt: (column: string, placeholder: string) => `"${column}" > ${placeholder}`,
  gte: (column: string, placeholder: string) => `"${column}" >= ${placeholder}`,
  lt: (column: string, placeholder: string) => `"${column}" < ${placeholder}`,
  lte: (column: string, placeholder: string) => `"${column}" <= ${placeholder}`,
  like: (column: string, placeholder: string) => `"${column}" LIKE ${placeholder}`,
  inList: (column: string, placeholders: string[]) => {
    if (placeholders.length === 0) {
      throw new Error("Invalid IN filter: list cannot be empty");
    }
    return `"${column}" IN (${placeholders.join(", ")})`;
  },
  isNull: (column: string, yes: boolean) => `"${column}" IS ${yes ? "" : "NOT "}NULL`,
  jsonPathEq: (column: string, path: string, placeholder: string) => {
    if (!path.startsWith("$.")) {
      throw new Error("Invalid jsonPathEq path for SQLite: must start with '$.'");
    }
    return `json_extract("${column}", '${path}') = ${placeholder}`;
  },
};

function combineFilters(base: Filter | undefined, extra: Filter | undefined): Filter | undefined {
  if (!base) return extra;
  if (!extra) return base;
  return { and: [base, extra] };
}
