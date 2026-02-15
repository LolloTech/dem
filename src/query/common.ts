import type { EntityMetadata } from "../entity/types.js";
import type { FieldOperator, Filter, Primitive } from "./types.js";

export interface PlaceholderContext {
  params: unknown[];
  next(value: unknown): string;
}

export function mapPropertyToColumn(meta: EntityMetadata, property: string): string {
  const column = meta.columns[property];
  if (!column) {
    throw new Error(`Unknown property ${property} for entity ${meta.name}`);
  }
  return column.column;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFieldOperator(value: unknown): value is FieldOperator {
  if (!isPlainObject(value)) return false;
  const opKeys = ["eq", "ne", "gt", "gte", "lt", "lte", "in", "like", "isNull", "jsonPathEq"];
  return Object.keys(value).some((key) => opKeys.includes(key));
}

export function compileFilter(
  meta: EntityMetadata,
  filter: Filter | undefined,
  ctx: PlaceholderContext,
  operators: {
    equals: (column: string, placeholder: string) => string;
    notEquals: (column: string, placeholder: string) => string;
    gt: (column: string, placeholder: string) => string;
    gte: (column: string, placeholder: string) => string;
    lt: (column: string, placeholder: string) => string;
    lte: (column: string, placeholder: string) => string;
    like: (column: string, placeholder: string) => string;
    inList: (column: string, placeholders: string[]) => string;
    isNull: (column: string, yes: boolean) => string;
    jsonPathEq: (column: string, path: string, placeholder: string) => string;
  },
): string {
  if (!filter) return "1=1";

  const clauses: string[] = [];

  if (filter.and) {
    clauses.push(`(${filter.and.map((item: Filter) => compileFilter(meta, item, ctx, operators)).join(" AND ")})`);
  }
  if (filter.or) {
    clauses.push(`(${filter.or.map((item: Filter) => compileFilter(meta, item, ctx, operators)).join(" OR ")})`);
  }
  if (filter.not) {
    clauses.push(`NOT (${compileFilter(meta, filter.not, ctx, operators)})`);
  }

  for (const [property, rawValue] of Object.entries(filter)) {
    if (property === "and" || property === "or" || property === "not") continue;
    if (rawValue === undefined) continue;

    const column = mapPropertyToColumn(meta, property);

    if (isFieldOperator(rawValue)) {
      const op = rawValue;
      if (op.eq !== undefined) clauses.push(operators.equals(column, ctx.next(op.eq)));
      if (op.ne !== undefined) clauses.push(operators.notEquals(column, ctx.next(op.ne)));
      if (op.gt !== undefined) clauses.push(operators.gt(column, ctx.next(op.gt)));
      if (op.gte !== undefined) clauses.push(operators.gte(column, ctx.next(op.gte)));
      if (op.lt !== undefined) clauses.push(operators.lt(column, ctx.next(op.lt)));
      if (op.lte !== undefined) clauses.push(operators.lte(column, ctx.next(op.lte)));
      if (op.like !== undefined) clauses.push(operators.like(column, ctx.next(op.like)));
      if (op.isNull !== undefined) clauses.push(operators.isNull(column, op.isNull));
      if (op.in !== undefined) {
        const placeholders = op.in.map((value) => ctx.next(value));
        clauses.push(operators.inList(column, placeholders));
      }
      if (op.jsonPathEq !== undefined) {
        const [path, value] = op.jsonPathEq;
        clauses.push(operators.jsonPathEq(column, path, ctx.next(value)));
      }
      continue;
    }

    if (isPlainObject(rawValue) || Array.isArray(rawValue)) {
      const placeholder = ctx.next(JSON.stringify(rawValue));
      clauses.push(operators.equals(column, placeholder));
      continue;
    }

    clauses.push(operators.equals(column, ctx.next(rawValue as Primitive)));
  }

  return clauses.length > 0 ? clauses.join(" AND ") : "1=1";
}

export function softDeleteFilter(includeDeleted: boolean | undefined): Filter | undefined {
  if (includeDeleted) return undefined;
  return {
    deletedAt: { isNull: true },
  };
}
