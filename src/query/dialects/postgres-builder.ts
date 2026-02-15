import type { EntityMetadata } from "../../entity/types.js";
import { compileFilter, mapPropertyToColumn, softDeleteFilter } from "../common.js";
import type { BuiltQuery, DialectBuilder, Filter, QueryOptions } from "../types.js";

export class PostgresBuilder implements DialectBuilder {
  readonly dialect = "postgres" as const;

  buildSelect(meta: EntityMetadata, filter?: Filter, options?: QueryOptions): BuiltQuery {
    const params: unknown[] = [];
    const ctx = {
      params,
      next(value: unknown): string {
        params.push(value);
        return `$${params.length}`;
      },
    };

    const baseFilter = softDeleteFilter(options?.includeDeleted);
    const fullFilter = combineFilters(baseFilter, filter);
    const where = compileFilter(meta, fullFilter, ctx, pgOps);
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
      placeholders.push(`$${params.length}`);
    }

    const sql = `INSERT INTO "${meta.table}" (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`;
    return { sql, params };
  }

  buildUpdate(meta: EntityMetadata, data: Record<string, unknown>, filter: Filter): BuiltQuery {
    const params: unknown[] = [];
    const set: string[] = [];

    for (const [property, value] of Object.entries(data)) {
      const column = mapPropertyToColumn(meta, property);
      params.push(value);
      set.push(`"${column}" = $${params.length}`);
    }

    const ctx = {
      params,
      next(value: unknown): string {
        params.push(value);
        return `$${params.length}`;
      },
    };

    const where = compileFilter(meta, filter, ctx, pgOps);
    const sql = `UPDATE "${meta.table}" SET ${set.join(", ")} WHERE ${where}`;
    return { sql, params };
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
        return `$${params.length}`;
      },
    };
    const where = compileFilter(meta, filter, ctx, pgOps);
    return {
      sql: `DELETE FROM "${meta.table}" WHERE ${where}`,
      params,
    };
  }
}

const pgOps = {
  equals: (column: string, placeholder: string) => `"${column}" = ${placeholder}`,
  notEquals: (column: string, placeholder: string) => `"${column}" <> ${placeholder}`,
  gt: (column: string, placeholder: string) => `"${column}" > ${placeholder}`,
  gte: (column: string, placeholder: string) => `"${column}" >= ${placeholder}`,
  lt: (column: string, placeholder: string) => `"${column}" < ${placeholder}`,
  lte: (column: string, placeholder: string) => `"${column}" <= ${placeholder}`,
  like: (column: string, placeholder: string) => `"${column}" LIKE ${placeholder}`,
  inList: (column: string, placeholders: string[]) => `"${column}" IN (${placeholders.join(", ")})`,
  isNull: (column: string, yes: boolean) => `"${column}" IS ${yes ? "" : "NOT "}NULL`,
  jsonPathEq: (column: string, path: string, placeholder: string) => {
    const cleaned = path.replace(/^\$\./, "").split(".").join(",");
    return `"${column}" #>> '{${cleaned}}' = ${placeholder}`;
  },
};

function combineFilters(base: Filter | undefined, extra: Filter | undefined): Filter | undefined {
  if (!base) return extra;
  if (!extra) return base;
  return { and: [base, extra] };
}
