import type { ColumnOptions, EntityOptions } from "./types.js";
import { registerColumn, registerEntity } from "./registry.js";

export function Entity(options: EntityOptions): ClassDecorator {
  return (target) => {
    registerEntity(target as Function, options);
  };
}

export function Column(options: ColumnOptions): PropertyDecorator {
  return (target, propertyKey) => {
    registerColumn(target, String(propertyKey), options, false);
  };
}

export function PrimaryKey(options: Omit<ColumnOptions, "nullable">): PropertyDecorator {
  return (target, propertyKey) => {
    registerColumn(target, String(propertyKey), { ...options, nullable: false }, true);
  };
}
