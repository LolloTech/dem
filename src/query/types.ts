import type { EntityMetadata } from "../entity/types.js";

export type Primitive = string | number | boolean | null;

export type FieldOperator = {
  eq?: Primitive;
  ne?: Primitive;
  gt?: Primitive;
  gte?: Primitive;
  lt?: Primitive;
  lte?: Primitive;
  in?: Primitive[];
  like?: string;
  isNull?: boolean;
  jsonPathEq?: [string, Primitive];
};

export interface Filter {
  and?: Filter[];
  or?: Filter[];
  not?: Filter;
  [field: string]: Primitive | FieldOperator | Filter[] | Filter | undefined;
}

export interface QueryOptions {
  includeDeleted?: boolean;
  limit?: number;
}

export interface BuiltQuery {
  sql: string;
  params: unknown[];
}

export interface DialectBuilder {
  readonly dialect: "postgres" | "mssql" | "mysql" | "sqlite";
  buildSelect(meta: EntityMetadata, filter?: Filter, options?: QueryOptions): BuiltQuery;
  buildInsert(meta: EntityMetadata, data: Record<string, unknown>): BuiltQuery;
  buildUpdate(meta: EntityMetadata, data: Record<string, unknown>, filter: Filter): BuiltQuery;
  buildSoftDelete(meta: EntityMetadata, filter: Filter): BuiltQuery;
  buildHardDelete(meta: EntityMetadata, filter: Filter): BuiltQuery;
}
