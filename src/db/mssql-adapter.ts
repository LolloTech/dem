import type { ConnectionPool } from "mssql";
import type { DbAdapter, QueryResult } from "./adapter.js";

export class MssqlAdapter implements DbAdapter {
  constructor(private readonly pool: ConnectionPool) {}

  async query<T = unknown>(sql: string, params: unknown[]): Promise<QueryResult<T>> {
    const request = this.pool.request();

    params.forEach((value, index) => {
      request.input(`p${index + 1}`, normalizeParam(value));
    });

    const result = await request.query(sql);
    const rowCount = result.rowsAffected?.reduce((total: number, count: number) => total + count, 0) ?? 0;

    return {
      rows: (result.recordset ?? []) as T[],
      rowCount,
    };
  }
}

function normalizeParam(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return JSON.stringify(value);
  if (typeof value === "object") return JSON.stringify(value);
  return value;
}
