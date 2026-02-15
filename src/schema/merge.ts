import type { JsonSchemaLike } from "../entity/types.js";

export function deepMerge<T extends JsonSchemaLike>(base: T, override?: JsonSchemaLike): T {
  if (!override) return base;
  const result: JsonSchemaLike = { ...base };

  for (const [key, value] of Object.entries(override)) {
    const current = result[key];
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      current &&
      typeof current === "object" &&
      !Array.isArray(current)
    ) {
      result[key] = deepMerge(current as JsonSchemaLike, value as JsonSchemaLike);
    } else {
      result[key] = value;
    }
  }

  return result as T;
}
