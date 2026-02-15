import type { GummyConfig, JsonSchemaLike } from "../entity/types.js";
import { buildSchema } from "../schema/build-schema.js";
import { validateGeneratedSchema } from "./schema-check.js";

export type ValidationMode = "none" | "startup" | "runtime";

export class ValidationManager {
  private readonly mode: ValidationMode;
  private readonly schemaCache = new Map<Function, JsonSchemaLike>();

  constructor(config?: GummyConfig) {
    this.mode = config?.validationMode ?? "startup";
  }

  getMode(): ValidationMode {
    return this.mode;
  }

  prepare(entities: Function[]): void {
    if (this.mode === "none") return;

    for (const entity of entities) {
      const schema = buildSchema(entity);
      const result = validateGeneratedSchema(schema);
      if (!result.valid) {
        throw new Error(`Invalid schema for ${entity.name}: ${result.errors.join("; ")}`);
      }
      this.schemaCache.set(entity, schema);
    }
  }

  validateInput(entity: Function, value: unknown): void {
    if (this.mode !== "runtime") return;
    const schema = this.schemaCache.get(entity) ?? buildSchema(entity);
    this.schemaCache.set(entity, schema);

    if (!isObject(value)) {
      throw new Error(`Validation failed for ${entity.name}: payload must be an object`);
    }

    const properties = (schema.properties ?? {}) as Record<string, JsonSchemaLike>;
    const required = (schema.required ?? []) as string[];

    for (const prop of required) {
      if (!(prop in value)) {
        throw new Error(`Validation failed for ${entity.name}: missing required property ${prop}`);
      }
    }

    for (const [key, propSchema] of Object.entries(properties)) {
      if (!(key in value)) continue;
      validatePropertyType(entity.name, key, (value as Record<string, unknown>)[key], propSchema);
    }
  }
}

function validatePropertyType(entityName: string, key: string, input: unknown, schema: JsonSchemaLike): void {
  const schemaType = schema.type;
  const acceptedTypes = Array.isArray(schemaType) ? schemaType : [schemaType];

  const ok = acceptedTypes.some((type) => {
    if (type === "null") return input === null;
    if (type === "string") return typeof input === "string";
    if (type === "number") return typeof input === "number";
    if (type === "integer") return Number.isInteger(input);
    if (type === "boolean") return typeof input === "boolean";
    if (type === "array") return Array.isArray(input);
    if (type === "object") return isObject(input);
    return true;
  });

  if (!ok) {
    throw new Error(`Validation failed for ${entityName}.${key}: invalid type`);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
