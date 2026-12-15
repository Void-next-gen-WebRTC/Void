import { pascalCase, uniqueName } from './naming.js';
import type { TsDeclaration, TsObjectType, TsType } from './types/ast.type.js';

/**
 * Extracts every inline object type into its own named declaration, so the
 * generated file only contains named interfaces (no anonymous `{ ... }`).
 *
 * Names derive from where the object sits: a union member is named after its
 * string discriminant (`ServerMessage` + `type: 'track-map'` ->
 * `ServerMessageTrackMap`), a property after its key (`Owner` + `meta` ->
 * `OwnerMeta`). Extracted declarations follow the one they come from.
 */
export function hoistInlineObjects(declarations: TsDeclaration[]): TsDeclaration[] {
    const used = new Set(declarations.map((d) => d.name));
    const output: TsDeclaration[] = [];

    for (const declaration of declarations) {
        const extracted: TsDeclaration[] = [];

        const extract = (object: TsObjectType, name: string): TsType => {
            const unique = uniqueName(name, used);
            used.add(unique);
            // Reserve the slot first so parents are listed before their children.
            const slot: TsDeclaration = { name: unique, type: object, description: object.description, path: declaration.path };
            extracted.push(slot);
            slot.type = body(object, unique);
            return { kind: 'ref', name: unique };
        };

        const body = (object: TsObjectType, owner: string): TsObjectType => ({
            kind: 'object',
            properties: object.properties.map((p) => ({ ...p, type: visit(p.type, owner + pascalCase(p.name)) })),
            indexSignature: object.indexSignature && visit(object.indexSignature, `${owner}Value`),
        });

        const visit = (type: TsType, name: string): TsType => {
            switch (type.kind) {
                case 'object':
                    return type.properties.length > 0
                        ? extract(type, name)
                        : { ...type, indexSignature: type.indexSignature && visit(type.indexSignature, `${name}Value`) };
                case 'array':
                    return { ...type, element: visit(type.element, `${name}Item`) };
                case 'tuple':
                    return {
                        ...type,
                        elements: type.elements.map((e, i) => visit(e, `${name}Item${i + 1}`)),
                        rest: type.rest && visit(type.rest, `${name}Rest`),
                    };
                case 'union': {
                    const suffixes = memberSuffixes(type.members);
                    return { ...type, members: type.members.map((m, i) => visit(m, name + suffixes[i])) };
                }
                case 'intersection':
                    return { ...type, members: type.members.map((m, i) => visit(m, `${name}Part${i + 1}`)) };
                default:
                    return type;
            }
        };

        const own = declaration.type;
        const type = own.kind === 'object' && own.properties.length > 0 ? body(own, declaration.name) : visit(own, declaration.name);
        output.push({ ...declaration, type }, ...extracted);
    }
    return output;
}

/** Name suffix of each union member: its first string literal property, else its position. */
function memberSuffixes(members: TsType[]): string[] {
    return members.map((member, i) => {
        if (member.kind !== 'object') return `Variant${i + 1}`;
        const tag = member.properties.find((p) => p.type.kind === 'literal' && typeof p.type.value === 'string');
        return tag && tag.type.kind === 'literal' ? pascalCase(String(tag.type.value)) : `Variant${i + 1}`;
    });
}
