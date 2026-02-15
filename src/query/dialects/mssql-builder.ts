import type { EntityMetadata } from "../../entity/types.js";
import { compileFilter, mapPropertyToColumn, softDeleteFilter } from "../common.js";
import type { BuiltQuery, DialectBuilder, Filter, QueryOptions } from "../types.js";

export class MssqlBuilder implements DialectBuilder {
  readonly dialect = "mssql" as const;

  buildSelect(meta: EntityMetadata, filter?: Filter, options?: QueryOptions): BuiltQuery {
    const params: unknown[] = [];
    const ctx = {
      params,
      next(value: unknown): string {
        params.push(value);
        return `@p${params.length}`;
      },
    };

    const baseFilter = softDeleteFilter(options?.includeDeleted);
    const fullFilter = combineFilters(baseFilter, filter);
    const where = compileFilter(meta, fullFilter, ctx, mssqlOps);
    const selectColumns = Object.values(meta.columns).map((column) => `[${column.column}]`).join(", ");

    const topClause = options?.limit !== undefined ? `TOP (${Math.max(1, options.limit)}) ` : "";
    const sql = `SELECT ${topClause}${selectColumns} FROM [${meta.table}] WHERE ${where}`;
    return { sql, params };
  }

  buildInsert(meta: EntityMetadata, data: Record<string, unknown>): BuiltQuery {
    const params: unknown[] = [];
    const columns: string[] = [];
    const placeholders: string[] = [];

    for (const [property, value] of Object.entries(data)) {
      const column = mapPropertyToColumn(meta, property);
      columns.push(`[${column}]`);
      params.push(value);
      placeholders.push(`@p${params.length}`);
    }

    const sql = `INSERT INTO [${meta.table}] (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`;
    return { sql, params };
  }

  buildUpdate(meta: EntityMetadata, data: Record<string, unknown>, filter: Filter): BuiltQuery {
    const params: unknown[] = [];
    const set: string[] = [];

    for (const [property, value] of Object.entries(data)) {
      const column = mapPropertyToColumn(meta, property);
      params.push(value);
      set.push(`[${column}] = @p${params.length}`);
    }

    const ctx = {
      params,
      next(value: unknown): string {
        params.push(value);
        return `@p${params.length}`;
      },
    };

    const where = compileFilter(meta, filter, ctx, mssqlOps);
    const sql = `UPDATE [${meta.table}] SET ${set.join(", ")} WHERE ${where}`;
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
        return `@p${params.length}`;
      },
    };
    const where = compileFilter(meta, filter, ctx, mssqlOps);
    return {
      sql: `DELETE FROM [${meta.table}] WHERE ${where}`,
      params,
    };
  }
}

const mssqlOps = {
  equals: (column: string, placeholder: string) => `[${column}] = ${placeholder}`,
  notEquals: (column: string, placeholder: string) => `[${column}] <> ${placeholder}`,
  gt: (column: string, placeholder: string) => `[${column}] > ${placeholder}`,
  gte: (column: string, placeholder: string) => `[${column}] >= ${placeholder}`,
  lt: (column: string, placeholder: string) => `[${column}] < ${placeholder}`,
  lte: (column: string, placeholder: string) => `[${column}] <= ${placeholder}`,
  like: (column: string, placeholder: string) => `[${column}] LIKE ${placeholder}`,
  inList: (column: string, placeholders: string[]) => `[${column}] IN (${placeholders.join(", ")})`,
  isNull: (column: string, yes: boolean) => `[${column}] IS ${yes ? "" : "NOT "}NULL`,
  jsonPathEq: (column: string, path: string, placeholder: string) => `JSON_VALUE([${column}], '${path}') = ${placeholder}`,
};

function combineFilters(base: Filter | undefined, extra: Filter | undefined): Filter | undefined {
  if (!base) return extra;
  if (!extra) return base;
  return { and: [base, extra] };
}
