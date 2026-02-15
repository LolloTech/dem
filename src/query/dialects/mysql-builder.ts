import type { EntityMetadata } from "../../entity/types.js";
import type { BuiltQuery, DialectBuilder, Filter, QueryOptions } from "../types.js";

// Predesigned placeholder for MySQL support in a future phase.
export class MysqlBuilder implements DialectBuilder {
  readonly dialect = "mysql" as const;

  buildSelect(_meta: EntityMetadata, _filter?: Filter, _options?: QueryOptions): BuiltQuery {
    throw new Error("MySQL builder is predesigned but not implemented in this release");
  }

  buildInsert(_meta: EntityMetadata, _data: Record<string, unknown>): BuiltQuery {
    throw new Error("MySQL builder is predesigned but not implemented in this release");
  }

  buildUpdate(_meta: EntityMetadata, _data: Record<string, unknown>, _filter: Filter): BuiltQuery {
    throw new Error("MySQL builder is predesigned but not implemented in this release");
  }

  buildSoftDelete(_meta: EntityMetadata, _filter: Filter): BuiltQuery {
    throw new Error("MySQL builder is predesigned but not implemented in this release");
  }

  buildHardDelete(_meta: EntityMetadata, _filter: Filter): BuiltQuery {
    throw new Error("MySQL builder is predesigned but not implemented in this release");
  }
}
