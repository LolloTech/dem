export type PrimitiveType = "string" | "number" | "integer" | "boolean" | "object" | "array" | "null";

export interface JsonSchemaLike {
  [key: string]: unknown;
}

export interface EntityOptions {
  table: string;
  schemaOverride?: JsonSchemaLike;
}

export interface ColumnOptions {
  type: PrimitiveType;
  name?: string;
  dbType?: string;
  nullable?: boolean;
  format?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  items?: JsonSchemaLike;
  properties?: Record<string, JsonSchemaLike>;
  additionalProperties?: boolean;
  default?: unknown;
}

export interface ColumnMetadata extends ColumnOptions {
  property: string;
  column: string;
  primaryKey?: boolean;
}

export interface EntityMetadata {
  name: string;
  target: Function;
  table: string;
  schemaOverride?: JsonSchemaLike;
  primaryKey?: string;
  columns: Record<string, ColumnMetadata>;
}

export interface GummyConfig {
  validationMode?: "none" | "startup" | "runtime";
}
