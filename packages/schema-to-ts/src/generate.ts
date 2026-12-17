import { convertDocument, SchemaError } from './convert.js';
import { hoistInlineObjects } from './hoist.js';
import { printDeclarations } from './print.js';
import type { TsDeclaration } from './types/ast.type.js';
import type { GenerateOptions } from './types/options.type.js';
import type { JsonSchema } from './types/schema.type.js';

/** Generates the TypeScript source declaring the types described by `schema`. */
export function generateTypeScript(schema: JsonSchema, options: GenerateOptions = {}): string {
    const declarations = hoistInlineObjects(convertDocument(schema, options));
    if (options.requireDocs) assertDocumented(declarations);

    const body = printDeclarations(declarations);
    const banner = (options.banner ?? []).map((line) => `// ${line}`).join('\n');
    return banner ? `${banner}\n\n${body}` : body;
}

function assertDocumented(declarations: TsDeclaration[]): void {
    const missing = declarations.filter((d) => !d.description?.trim());
    const first = missing[0];
    if (first === undefined) return;
    const list = missing.map((d) => `${d.name} (${d.path})`).join(', ');
    throw new SchemaError(first.path, `no description to turn into JSDoc for: ${list}`);
}
