/** TypeScript type expression produced from a schema, before printing. */
export type TsType =
    | TsKeywordType
    | TsLiteralType
    | TsRefType
    | TsArrayType
    | TsTupleType
    | TsObjectType
    | TsUnionType
    | TsIntersectionType;

/** Fields shared by every type node. */
export interface TsTypeBase {
    /** Documentation carried over from the schema `description`. */
    description?: string;
}

/** A built-in TypeScript type keyword. */
export interface TsKeywordType extends TsTypeBase {
    kind: 'keyword';
    name: 'string' | 'number' | 'boolean' | 'null' | 'unknown' | 'never';
}

/** A literal type, from `const` or one `enum` entry. */
export interface TsLiteralType extends TsTypeBase {
    kind: 'literal';
    value: string | number | boolean | null;
}

/** A reference to another exported declaration. */
export interface TsRefType extends TsTypeBase {
    kind: 'ref';
    name: string;
}

/** `element[]`. */
export interface TsArrayType extends TsTypeBase {
    kind: 'array';
    element: TsType;
}

/** `[a, b, ...rest[]]`. */
export interface TsTupleType extends TsTypeBase {
    kind: 'tuple';
    elements: TsType[];
    rest?: TsType;
}

/** An object type: named properties plus an optional string index signature. */
export interface TsObjectType extends TsTypeBase {
    kind: 'object';
    properties: TsProperty[];
    indexSignature?: TsType;
}

/** `a | b`. */
export interface TsUnionType extends TsTypeBase {
    kind: 'union';
    members: TsType[];
}

/** `a & b`. */
export interface TsIntersectionType extends TsTypeBase {
    kind: 'intersection';
    members: TsType[];
}

/** One property of an object type. */
export interface TsProperty {
    name: string;
    type: TsType;
    optional: boolean;
    description?: string;
}

/** A named, exported declaration (`export interface` or `export type`). */
export interface TsDeclaration {
    name: string;
    type: TsType;
    description?: string;
    /** JSON Pointer of the schema the declaration comes from, for error messages. */
    path: string;
}
