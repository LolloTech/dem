import type { Pool } from "pg";
import type { DbAdapter, QueryResult } from "./adapter.js";

export class PostgresAdapter implements DbAdapter {
  constructor(private readonly pool: Pool) {}

  async query<T = unknown>(sql: string, params: unknown[]): Promise<QueryResult<T>> {
    const result = await this.pool.query<T[]>(sql, params);
    return {
      rows: result.rows as unknown as T[],
      rowCount: result.rowCount ?? 0,
    };
  }
}
