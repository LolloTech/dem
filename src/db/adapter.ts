export interface QueryResult<T = unknown> {
  rows: T[];
  rowCount: number;
  meta?: Record<string, unknown>;
}

export interface DbAdapter {
  query<T = unknown>(sql: string, params: unknown[]): Promise<QueryResult<T>>;
}
