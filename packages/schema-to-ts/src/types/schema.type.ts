/** A JSON Schema: `true` accepts anything, `false` nothing, an object constrains the value. */
export type JsonSchema = boolean | JsonSchemaObject;

/** Primitive type names allowed in the `type` keyword. */
export type JsonSchemaTypeName =
    | 'string'
    | 'number'
    | 'integer'
    | 'boolean'
    | 'null'
    | 'array'
    | 'object';

/** Any JSON value, as found in `const` and `enum`. */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** Subset of JSON Schema (draft 2020-12 / draft-07) understood by the generator. */
export interface JsonSchemaObject {
    $schema?: string;
    $ref?: string;
    $defs?: Record<string, JsonSchema>;
    /** Pre-2019 spelling of `$defs`. */
    definitions?: Record<string, JsonSchema>;
    title?: string;
    description?: string;
    type?: JsonSchemaTypeName | JsonSchemaTypeName[];
    const?: JsonValue;
    enum?: JsonValue[];
    format?: string;
    properties?: Record<string, JsonSchema>;
    required?: string[];
    additionalProperties?: JsonSchema;
    items?: JsonSchema;
    prefixItems?: JsonSchema[];
    oneOf?: JsonSchema[];
    anyOf?: JsonSchema[];
    allOf?: JsonSchema[];
    /** Keywords the generator ignores (validation-only: `minimum`, `pattern`, ...). */
    [keyword: string]: unknown;
}
