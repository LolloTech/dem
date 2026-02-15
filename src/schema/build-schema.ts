import type { EntityMetadata, JsonSchemaLike } from "../entity/types.js";
import { getEntityMetadata } from "../entity/registry.js";
import { deepMerge } from "./merge.js";

function columnToSchema(column: EntityMetadata["columns"][string]): JsonSchemaLike {
  const schema: JsonSchemaLike = {
    type: column.type,
  };

  if (column.format) schema.format = column.format;
  if (column.minLength !== undefined) schema.minLength = column.minLength;
  if (column.maxLength !== undefined) schema.maxLength = column.maxLength;
  if (column.minimum !== undefined) schema.minimum = column.minimum;
  if (column.maximum !== undefined) schema.maximum = column.maximum;
  if (column.items !== undefined) schema.items = column.items;
  if (column.properties !== undefined) schema.properties = column.properties;
  if (column.additionalProperties !== undefined) schema.additionalProperties = column.additionalProperties;
  if (column.default !== undefined) schema.default = column.default;

  if (column.nullable) {
    schema.type = [column.type, "null"];
  }

  return schema;
}

export function buildSchema(target: Function): JsonSchemaLike {
  const meta = getEntityMetadata(target);

  const properties: Record<string, JsonSchemaLike> = {};
  const required: string[] = [];

  for (const [property, column] of Object.entries(meta.columns)) {
    properties[property] = columnToSchema(column);
    if (!column.nullable && column.default === undefined) {
      required.push(property);
    }
  }

  const schema: JsonSchemaLike = {
    $id: meta.name,
    type: "object",
    properties,
    required,
    additionalProperties: false,
  };

  return deepMerge(schema, meta.schemaOverride);
}
