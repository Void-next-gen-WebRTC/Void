import { toIdentifier } from './naming.js';
import type { TsDeclaration, TsKeywordType, TsProperty, TsType } from './types/ast.type.js';
import type { ConvertContext, ConvertOptions } from './types/options.type.js';
import type { JsonSchema, JsonSchemaObject, JsonSchemaTypeName, JsonValue } from './types/schema.type.js';

/** Raised for schemas the generator cannot represent; `path` is a JSON Pointer into the input. */
export class SchemaError extends Error {
    constructor(readonly path: string, message: string) {
        super(`${path}: ${message}`);
        this.name = 'SchemaError';
    }
}

const TYPE_KEYWORDS = [
    'type', '$ref', 'const', 'enum', 'properties', 'additionalProperties',
    'items', 'prefixItems', 'oneOf', 'anyOf', 'allOf',
] as const;

/**
 * Converts a schema document into declarations: the root type (if the root
 * schema describes a value) followed by every `$defs` entry, sorted by name.
 */
export function convertDocument(document: JsonSchema, options: ConvertOptions = {}): TsDeclaration[] {
    const root: JsonSchemaObject = typeof document === 'object' ? document : {};
    const definitions = { ...root.definitions, ...root.$defs };
    const names = buildNames(definitions);
    const rawRootName = root.title ?? options.rootName;
    const ctx: ConvertContext = { names, rootName: rawRootName === undefined ? undefined : toIdentifier(rawRootName) };
    const declarations: TsDeclaration[] = [];

    if (describesValue(document)) {
        if (ctx.rootName === undefined) {
            throw new SchemaError('#', 'the root schema has no `title`; provide a root name');
        }
        if ([...names.values()].includes(ctx.rootName)) {
            throw new SchemaError('#', `root name '${ctx.rootName}' collides with a definition`);
        }
        const { description, ...rootType } = root;
        declarations.push({
            name: ctx.rootName,
            type: convert(typeof document === 'boolean' ? document : rootType, '#', ctx),
            description,
            path: '#',
        });
    }

    const keys = Object.keys(definitions).sort((a, b) => compare(names.get(a) as string, names.get(b) as string));
    for (const key of keys) {
        const schema = definitions[key] as JsonSchema;
        const path = `#/$defs/${escapePointer(key)}`;
        declarations.push({
            name: names.get(key) as string,
            type: convert(schema, path, ctx),
            description: typeof schema === 'object' ? schema.description : undefined,
            path,
        });
    }
    return declarations;
}

function describesValue(schema: JsonSchema): boolean {
    return typeof schema === 'boolean' || TYPE_KEYWORDS.some((keyword) => keyword in schema);
}

function buildNames(definitions: Record<string, JsonSchema>): Map<string, string> {
    const names = new Map<string, string>();
    const owners = new Map<string, string>();
    for (const key of Object.keys(definitions)) {
        const name = toIdentifier(key);
        const owner = owners.get(name);
        if (owner !== undefined) {
            throw new SchemaError('#/$defs', `definitions '${owner}' and '${key}' both map to '${name}'`);
        }
        owners.set(name, key);
        names.set(key, name);
    }
    return names;
}

function convert(schema: JsonSchema, path: string, ctx: ConvertContext): TsType {
    if (schema === true) return keyword('unknown');
    if (schema === false) return keyword('never');

    const parts: TsType[] = [];
    const base = convertBase(schema, path, ctx);
    const hasCombinator = schema.oneOf !== undefined || schema.anyOf !== undefined || schema.allOf !== undefined;
    // `{ type: 'object', oneOf: [...] }` would otherwise add a useless `Record<string, unknown> &`.
    if (base && !(hasCombinator && isOpenEmptyObject(base))) parts.push(base);
    if (schema.oneOf) parts.push(union(schema.oneOf.map((s, i) => convert(s, `${path}/oneOf/${i}`, ctx))));
    if (schema.anyOf) parts.push(union(schema.anyOf.map((s, i) => convert(s, `${path}/anyOf/${i}`, ctx))));
    if (schema.allOf) parts.push(...schema.allOf.map((s, i) => convert(s, `${path}/allOf/${i}`, ctx)));

    const type = parts.length === 0 ? keyword('unknown') : intersection(parts);
    return schema.description === undefined ? type : { ...type, description: schema.description };
}

function convertBase(schema: JsonSchemaObject, path: string, ctx: ConvertContext): TsType | undefined {
    if (schema.$ref !== undefined) return { kind: 'ref', name: resolveRef(schema.$ref, path, ctx) };
    if ('const' in schema) return literal(schema.const as JsonValue, `${path}/const`);
    if (schema.enum) return union(schema.enum.map((value, i) => literal(value, `${path}/enum/${i}`)));

    const types = schema.type === undefined
        ? inferTypes(schema)
        : Array.isArray(schema.type) ? schema.type : [schema.type];
    if (types.length === 0) return undefined;
    return union(types.map((type) => convertTyped(type, schema, path, ctx)));
}

function inferTypes(schema: JsonSchemaObject): JsonSchemaTypeName[] {
    if (schema.properties !== undefined || schema.additionalProperties !== undefined) return ['object'];
    if (schema.items !== undefined || schema.prefixItems !== undefined) return ['array'];
    return [];
}

function convertTyped(type: JsonSchemaTypeName, schema: JsonSchemaObject, path: string, ctx: ConvertContext): TsType {
    switch (type) {
        case 'string': return keyword('string');
        case 'number':
        case 'integer': return keyword('number');
        case 'boolean': return keyword('boolean');
        case 'null': return keyword('null');
        case 'array': return convertArray(schema, path, ctx);
        case 'object': return convertObject(schema, path, ctx);
        default: throw new SchemaError(`${path}/type`, `unknown type '${String(type)}'`);
    }
}

function convertArray(schema: JsonSchemaObject, path: string, ctx: ConvertContext): TsType {
    const items: unknown = schema.items;
    // draft-07 tuples: `items: [a, b]`.
    const tupleItems = schema.prefixItems ?? (Array.isArray(items) ? (items as JsonSchema[]) : undefined);
    if (tupleItems !== undefined) {
        const itemsKey = schema.prefixItems ? 'prefixItems' : 'items';
        const elements = tupleItems.map((s, i) => convert(s, `${path}/${itemsKey}/${i}`, ctx));
        const rest = schema.prefixItems && schema.items !== undefined && schema.items !== false
            ? convert(schema.items, `${path}/items`, ctx)
            : undefined;
        return { kind: 'tuple', elements, rest };
    }
    const element = schema.items === undefined ? keyword('unknown') : convert(schema.items, `${path}/items`, ctx);
    return { kind: 'array', element };
}

function convertObject(schema: JsonSchemaObject, path: string, ctx: ConvertContext): TsType {
    const props = schema.properties ?? {};
    const required = new Set((schema.required ?? []).filter((key) => key in props));
    // Required keys in `required` order (schemars keeps declaration order
    // there, with the serde tag first), then optional keys in schema order.
    const keys = [...required, ...Object.keys(props).filter((key) => !required.has(key))];

    const properties: TsProperty[] = keys.map((name) => {
        const propSchema = props[name] as JsonSchema;
        return {
            name,
            type: convert(propSchema, `${path}/properties/${escapePointer(name)}`, ctx),
            optional: !required.has(name),
            description: typeof propSchema === 'object' ? propSchema.description : undefined,
        };
    });

    const additional = schema.additionalProperties;
    let indexSignature: TsType | undefined;
    if (additional !== undefined && additional !== false) {
        indexSignature = convert(additional, `${path}/additionalProperties`, ctx);
    } else if (additional === undefined && properties.length === 0) {
        indexSignature = keyword('unknown');
    }
    return { kind: 'object', properties, indexSignature };
}

function resolveRef(ref: string, path: string, ctx: ConvertContext): string {
    if (ref === '#') {
        if (ctx.rootName === undefined) throw new SchemaError(path, "'$ref: #' needs a root name");
        return ctx.rootName;
    }
    const match = /^#\/(?:\$defs|definitions)\/(.+)$/.exec(ref);
    if (!match) {
        throw new SchemaError(path, `unsupported $ref '${ref}' (only local '#/$defs/...' references are supported)`);
    }
    const name = ctx.names.get(unescapePointer(decodeURIComponent(match[1] as string)));
    if (name === undefined) throw new SchemaError(path, `$ref '${ref}' points to a missing definition`);
    return name;
}

function literal(value: JsonValue, path: string): TsType {
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return { kind: 'literal', value };
    }
    throw new SchemaError(path, 'only primitive values are supported in const/enum');
}

function keyword(name: TsKeywordType['name']): TsType {
    return { kind: 'keyword', name };
}

function union(members: TsType[]): TsType {
    const flat = members.flatMap((m) => (m.kind === 'union' && m.description === undefined ? m.members : [m]));
    if (flat.some((m) => m.kind === 'keyword' && m.name === 'unknown')) return keyword('unknown');
    const unique = dedupe(flat.filter((m) => !(m.kind === 'keyword' && m.name === 'never')));
    if (unique.length === 0) return keyword('never');
    return unique.length === 1 ? (unique[0] as TsType) : { kind: 'union', members: unique };
}

function intersection(members: TsType[]): TsType {
    const flat = members.flatMap((m) => (m.kind === 'intersection' && m.description === undefined ? m.members : [m]));
    if (flat.some((m) => m.kind === 'keyword' && m.name === 'never')) return keyword('never');
    const unique = dedupe(flat.filter((m) => !(m.kind === 'keyword' && m.name === 'unknown')));
    if (unique.length === 0) return keyword('unknown');
    return unique.length === 1 ? (unique[0] as TsType) : { kind: 'intersection', members: unique };
}

function dedupe(types: TsType[]): TsType[] {
    const seen = new Set<string>();
    return types.filter((t) => {
        const key = JSON.stringify(t, (k, v: unknown) => (k === 'description' ? undefined : v));
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function isOpenEmptyObject(type: TsType): boolean {
    return type.kind === 'object'
        && type.properties.length === 0
        && type.indexSignature?.kind === 'keyword'
        && type.indexSignature.name === 'unknown';
}

/** Code-unit comparison: stable across locales, unlike `localeCompare`. */
function compare(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

function escapePointer(segment: string): string {
    return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

function unescapePointer(segment: string): string {
    return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}
