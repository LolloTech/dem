import type { JsonSchemaLike } from "../entity/types.js";

export interface SchemaValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateGeneratedSchema(schema: JsonSchemaLike): SchemaValidationResult {
  const errors: string[] = [];

  if (schema.type !== "object") {
    errors.push("Schema root type must be object");
  }

  const properties = schema.properties;
  if (!properties || typeof properties !== "object" || Array.isArray(properties)) {
    errors.push("Schema properties must be an object");
  }

  const required = schema.required;
  if (required !== undefined && !Array.isArray(required)) {
    errors.push("Schema required must be an array when present");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
