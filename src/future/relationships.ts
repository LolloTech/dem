export type RelationKind = "belongsTo" | "hasOne" | "hasMany";

export interface RelationDefinition {
  kind: RelationKind;
  sourceEntity: string;
  targetEntity: string;
  sourceKey: string;
  targetKey: string;
  alias?: string;
}

export interface RelationQueryHint {
  relation: string;
  strategy: "join" | "separate";
}

export interface RelationshipPlanner {
  register(definition: RelationDefinition): void;
  listForEntity(entityName: string): RelationDefinition[];
}
