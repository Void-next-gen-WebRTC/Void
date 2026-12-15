import type { TsDeclaration, TsProperty, TsType } from './types/ast.type.js';

const INDENT = '    ';
const MAX_INLINE_OBJECT = 100;
const MAX_INLINE_UNION = 80;
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Prints declarations separated by a blank line, ending with a newline. */
export function printDeclarations(declarations: TsDeclaration[]): string {
    return declarations.map(printDeclaration).join('\n\n') + (declarations.length > 0 ? '\n' : '');
}

/** Prints one declaration: `export interface` for plain objects, `export type` otherwise. */
export function printDeclaration(declaration: TsDeclaration): string {
    const doc = docComment(declaration.description, '');
    const { type } = declaration;
    if (type.kind === 'object' && type.indexSignature === undefined) {
        return `${doc}export interface ${declaration.name} ${printObjectBlock(type.properties, undefined, '')}`;
    }
    return `${doc}export type ${declaration.name} =${spaced(printType(type, '', false))};`;
}

/** Multi-line unions start with a line break: no space before them. */
function spaced(printed: string): string {
    return printed.startsWith('\n') ? printed : ` ${printed}`;
}

/**
 * Prints a type expression. `indent` is the indentation of the line the
 * expression starts on; `inline` forbids line breaks (used where a
 * multi-line union would need extra parentheses).
 */
export function printType(type: TsType, indent: string, inline: boolean): string {
    switch (type.kind) {
        case 'keyword': return type.name;
        case 'literal': return printLiteral(type.value);
        case 'ref': return type.name;
        case 'array': return `${wrap(type.element, indent)}[]`;
        case 'tuple': {
            const elements = type.elements.map((e) => printType(e, indent, true));
            if (type.rest) elements.push(`...${wrap(type.rest, indent)}[]`);
            return `[${elements.join(', ')}]`;
        }
        case 'object': return printObject(type.properties, type.indexSignature, indent, inline);
        case 'union': return printUnion(type.members, indent, inline);
        case 'intersection':
            return type.members
                .map((m) => (m.kind === 'union' ? `(${printType(m, indent, true)})` : printType(m, indent, true)))
                .join(' & ');
    }
}

function wrap(type: TsType, indent: string): string {
    const printed = printType(type, indent, true);
    return type.kind === 'union' || type.kind === 'intersection' ? `(${printed})` : printed;
}

function printUnion(members: TsType[], indent: string, inline: boolean): string {
    const inlineMembers = members.map((m) => printType(m, indent, true));
    const oneLine = inlineMembers.join(' | ');
    const needsLines = members.some((m) => m.description !== undefined || m.kind === 'object')
        || oneLine.length > MAX_INLINE_UNION;
    if (inline || !needsLines) return oneLine;

    const memberIndent = indent + INDENT;
    return members
        .map((m) => `\n${docComment(m.description, memberIndent)}${memberIndent}| ${printType(m, memberIndent, false)}`)
        .join('');
}

function printObject(properties: TsProperty[], index: TsType | undefined, indent: string, inline: boolean): string {
    if (properties.length === 0 && index !== undefined) return `Record<string, ${printType(index, indent, true)}>`;
    if (properties.length === 0) return '{}';

    const parts = properties.map((p) => `${printKey(p)}: ${printType(p.type, indent, true)}`);
    if (index !== undefined) parts.push(`[key: string]: ${printType(index, indent, true)}`);
    const oneLine = `{ ${parts.join('; ')} }`;
    const fitsOneLine = properties.every((p) => p.description === undefined) && oneLine.length <= MAX_INLINE_OBJECT;
    return inline || fitsOneLine ? oneLine : printObjectBlock(properties, index, indent);
}

function printObjectBlock(properties: TsProperty[], index: TsType | undefined, indent: string): string {
    const inner = indent + INDENT;
    const lines = properties.map((p) => `${docComment(p.description, inner)}${inner}${printKey(p)}:${spaced(printType(p.type, inner, false))};`);
    if (index !== undefined) lines.push(`${inner}[key: string]:${spaced(printType(index, inner, false))};`);
    return lines.length === 0 ? '{}' : `{\n${lines.join('\n')}\n${indent}}`;
}

function printKey(property: TsProperty): string {
    const key = IDENTIFIER.test(property.name) ? property.name : printLiteral(property.name);
    return property.optional ? `${key}?` : key;
}

function printLiteral(value: string | number | boolean | null): string {
    if (typeof value !== 'string') return String(value);
    const escaped = value
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r');
    return `'${escaped}'`;
}

function docComment(text: string | undefined, indent: string): string {
    if (text === undefined || text.trim() === '') return '';
    const lines = text
        // Rustdoc intra-doc links (`[`Type::Variant`]`) mean nothing in JSDoc.
        .replace(/\[(`[^`\]]+`)\]/g, '$1')
        .replace(/\*\//g, '*\\/')
        .split(/\r?\n/);
    if (lines.length === 1) return `${indent}/** ${lines[0]} */\n`;
    const body = lines.map((line) => `${indent} *${line ? ` ${line}` : ''}`).join('\n');
    return `${indent}/**\n${body}\n${indent} */\n`;
}
