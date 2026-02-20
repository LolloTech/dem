import type { Database } from "sqlite";
import type { DbAdapter, QueryResult } from "./adapter.js";

export class SqliteAdapter implements DbAdapter {
  constructor(private readonly db: Database) {}

  async query<T = unknown>(sql: string, params: unknown[]): Promise<QueryResult<T>> {
    const normalizedParams = params.map((param) => normalizeParam(param));
    const trimmed = sql.trim().toUpperCase();

    if (trimmed.startsWith("SELECT")) {
      const rows = await this.db.all<T[]>(sql, normalizedParams);
      return {
        rows: rows as unknown as T[],
        rowCount: Array.isArray(rows) ? rows.length : 0,
      };
    }

    const result = await this.db.run(sql, normalizedParams);
    return {
      rows: [],
      rowCount: result.changes ?? 0,
    };
  }
}

function normalizeParam(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return JSON.stringify(value);
  if (typeof value === "object") return JSON.stringify(value);
  return value;
}
