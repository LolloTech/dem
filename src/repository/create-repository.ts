import { getEntityMetadata } from "../entity/registry.js";
import type { GummyConfig } from "../entity/types.js";
import type { DbAdapter } from "../db/adapter.js";
import type { DialectBuilder, Filter, QueryOptions } from "../query/types.js";
import { ValidationManager } from "../validation/manager.js";

interface RepositoryContext {
  adapter: DbAdapter;
  builder: DialectBuilder;
  config?: GummyConfig;
}

export function createRepository<T extends object>(entity: new () => T, context: RepositoryContext) {
  const meta = getEntityMetadata(entity);
  const validation = new ValidationManager(context.config);
  validation.prepare([entity]);

  return {
    async get(options?: QueryOptions) {
      const query = context.builder.buildSelect(meta, undefined, options);
      return context.adapter.query(query.sql, query.params);
    },

    async getWhere(filter: Filter, options?: QueryOptions) {
      const query = context.builder.buildSelect(meta, filter, options);
      return context.adapter.query(query.sql, query.params);
    },

    async getOne(idOrFilter: unknown, options?: QueryOptions) {
      const filter = buildSingleFilter(meta.primaryKey ?? "id", idOrFilter);
      const query = context.builder.buildSelect(meta, filter, { ...options, limit: 1 });
      return context.adapter.query(query.sql, query.params);
    },

    async getWhereOne(filter: Filter, options?: QueryOptions) {
      const query = context.builder.buildSelect(meta, filter, { ...options, limit: 1 });
      return context.adapter.query(query.sql, query.params);
    },

    async insert(payload: Record<string, unknown>) {
      validation.validateInput(entity, payload);
      const query = context.builder.buildInsert(meta, payload);
      return context.adapter.query(query.sql, query.params);
    },

    async update(id: unknown, payload: Record<string, unknown>) {
      validation.validateInput(entity, payload);
      const filter = buildSingleFilter(meta.primaryKey ?? "id", id);
      const query = context.builder.buildUpdate(meta, payload, filter);
      return context.adapter.query(query.sql, query.params);
    },

    async updateWhere(filter: Filter, payload: Record<string, unknown>) {
      validation.validateInput(entity, payload);
      const query = context.builder.buildUpdate(meta, payload, filter);
      return context.adapter.query(query.sql, query.params);
    },

    async delete(id: unknown) {
      const filter = buildSingleFilter(meta.primaryKey ?? "id", id);
      const query = context.builder.buildSoftDelete(meta, filter);
      return context.adapter.query(query.sql, query.params);
    },

    async deleteWhere(filter: Filter) {
      const query = context.builder.buildSoftDelete(meta, filter);
      return context.adapter.query(query.sql, query.params);
    },

    async hardDelete(id: unknown) {
      const filter = buildSingleFilter(meta.primaryKey ?? "id", id);
      const query = context.builder.buildHardDelete(meta, filter);
      return context.adapter.query(query.sql, query.params);
    },

    async hardDeleteWhere(filter: Filter) {
      const query = context.builder.buildHardDelete(meta, filter);
      return context.adapter.query(query.sql, query.params);
    },

    async executeRaw(sql: string, params: unknown[]) {
      if (!Array.isArray(params)) {
        throw new Error("executeRaw requires parameter array");
      }
      return context.adapter.query(sql, params);
    },
  };
}

function buildSingleFilter(field: string, value: unknown): Filter {
  return {
    [field]: { eq: value as string | number | boolean | null },
  };
}
