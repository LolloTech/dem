export interface VirtualField {
  alias: string;
  expression: string;
}

export interface VirtualSource {
  entity: string;
  alias: string;
  joinOn?: {
    left: string;
    right: string;
    type: "inner" | "left";
  };
}

export interface VirtualEntityDefinition {
  name: string;
  sources: VirtualSource[];
  fields: VirtualField[];
  readOnly: true;
}

export interface VirtualEntityCompiler {
  compile(definition: VirtualEntityDefinition): string;
}
