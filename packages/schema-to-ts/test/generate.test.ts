import { describe, expect, it } from 'vitest';

import { generateTypeScript, SchemaError } from '../src/index.js';
import type { JsonSchema } from '../src/index.js';

const gen = (schema: JsonSchema, rootName?: string) => generateTypeScript(schema, { rootName });

describe('objects', () => {
    it('emits an interface with required keys first, in `required` order', () => {
        const out = gen({
            title: 'User',
            type: 'object',
            properties: {
                avatar: { type: ['string', 'null'] },
                id: { type: 'string' },
                age: { type: 'integer', format: 'int64' },
            },
            required: ['id', 'age'],
        });
        expect(out).toBe(
            'export interface User {\n'
            + '    id: string;\n'
            + '    age: number;\n'
            + '    avatar?: string | null;\n'
            + '}\n',
        );
    });

    it('writes descriptions as JSDoc on the declaration and its properties', () => {
        const out = gen({
            title: 'Peer',
            description: 'A peer.\nSecond line.',
            type: 'object',
            properties: { id: { type: 'string', description: 'Stable id.' } },
            required: ['id'],
        });
        expect(out).toBe(
            '/**\n * A peer.\n * Second line.\n */\n'
            + 'export interface Peer {\n'
            + '    /** Stable id. */\n'
            + '    id: string;\n'
            + '}\n',
        );
    });

    it('turns rustdoc intra-doc links into plain code spans', () => {
        const out = gen({ title: 'T', description: 'Answers [`ClientMessage::Join`].', type: 'string' });
        expect(out).toBe('/** Answers `ClientMessage::Join`. */\nexport type T = string;\n');
    });

    it('quotes keys that are not identifiers', () => {
        const out = gen({ title: 'T', type: 'object', properties: { 'a-b': { type: 'boolean' } }, required: ['a-b'] });
        expect(out).toContain("    'a-b': boolean;");
    });

    it('maps additionalProperties to Record or an index signature', () => {
        expect(gen({ title: 'M', type: 'object', additionalProperties: { type: 'number' } }))
            .toBe('export type M = Record<string, number>;\n');
        expect(gen({ title: 'O', type: 'object' })).toBe('export type O = Record<string, unknown>;\n');
        expect(gen({
            title: 'Mixed',
            type: 'object',
            properties: { id: { type: 'string' } },
            required: ['id'],
            additionalProperties: true,
        })).toBe('export type Mixed = { id: string; [key: string]: unknown };\n');
    });
});

describe('references and definitions', () => {
    it('emits every $defs entry and resolves $ref to its name', () => {
        const out = gen({
            title: 'Pending',
            type: 'object',
            properties: {
                from: { anyOf: [{ $ref: '#/$defs/UserSummary' }, { type: 'null' }] },
                items: { type: 'array', items: { $ref: '#/definitions/Tag' } },
            },
            required: ['from', 'items'],
            $defs: {
                UserSummary: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
            },
            definitions: {
                Tag: { enum: ['a', 'b'] },
            },
        });
        expect(out).toBe(
            'export interface Pending {\n'
            + '    from: UserSummary | null;\n'
            + '    items: Tag[];\n'
            + '}\n'
            + '\n'
            + "export type Tag = 'a' | 'b';\n"
            + '\n'
            + 'export interface UserSummary {\n'
            + '    id: string;\n'
            + '}\n',
        );
    });

    it('only emits definitions when the root does not describe a value', () => {
        const out = gen({ $defs: { Flag: { type: 'boolean' } } });
        expect(out).toBe('export type Flag = boolean;\n');
    });

    it('sorts definitions by name whatever the input order', () => {
        const out = gen({ $defs: { Zeta: { type: 'string' }, Alpha: { type: 'number' } } });
        expect(out).toBe('export type Alpha = number;\n\nexport type Zeta = string;\n');
    });

    it('uses the root name option when there is no title', () => {
        expect(gen({ type: 'string' }, 'Name')).toBe('export type Name = string;\n');
    });
});

describe('unions', () => {
    it('extracts the variants of a serde tagged enum into interfaces named after their tag', () => {
        const out = gen({
            title: 'Message',
            description: 'Server push.',
            oneOf: [
                {
                    description: 'Joined a room.',
                    type: 'object',
                    properties: { roomId: { type: 'string' }, type: { type: 'string', const: 'joined' } },
                    required: ['type', 'roomId'],
                },
                {
                    description: 'Left the room.',
                    type: 'object',
                    properties: { type: { type: 'string', const: 'peer-left' } },
                    required: ['type'],
                },
            ],
        });
        expect(out).toBe(
            '/** Server push. */\n'
            + 'export type Message = MessageJoined | MessagePeerLeft;\n'
            + '\n'
            + '/** Joined a room. */\n'
            + 'export interface MessageJoined {\n'
            + "    type: 'joined';\n"
            + '    roomId: string;\n'
            + '}\n'
            + '\n'
            + '/** Left the room. */\n'
            + 'export interface MessagePeerLeft {\n'
            + "    type: 'peer-left';\n"
            + '}\n',
        );
    });

    it('breaks long unions over several lines', () => {
        const variants = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel'].map((tag) => ({
            type: 'object' as const,
            properties: { kind: { const: tag } },
            required: ['kind'],
        }));
        const out = gen({ title: 'Event', oneOf: variants });
        expect(out.split('\n\n')[0]).toBe(
            'export type Event =\n'
            + '    | EventAlpha\n    | EventBravo\n    | EventCharlie\n    | EventDelta\n'
            + '    | EventEcho\n    | EventFoxtrot\n    | EventGolf\n    | EventHotel;',
        );
    });

    it('parenthesises unions inside arrays and intersections', () => {
        expect(gen({ title: 'A', type: 'array', items: { type: ['string', 'number'] } }))
            .toBe('export type A = (string | number)[];\n');
        expect(gen({
            title: 'I',
            allOf: [
                { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
                { anyOf: [{ type: 'string' }, { type: 'number' }] },
            ],
        })).toBe(
            'export type I = IPart1 & (string | number);\n'
            + '\n'
            + 'export interface IPart1 {\n    id: string;\n}\n',
        );
    });

    it('drops duplicate members and collapses unknown', () => {
        expect(gen({ title: 'D', anyOf: [{ type: 'string' }, { type: 'string' }] })).toBe('export type D = string;\n');
        expect(gen({ title: 'U', anyOf: [{ type: 'string' }, true] })).toBe('export type U = unknown;\n');
    });
});

describe('extraction of inline objects', () => {
    it('names nested objects after their owner and property, keeping docs', () => {
        const out = gen({
            title: 'Room',
            type: 'object',
            properties: {
                owner: {
                    description: 'Who created the room.',
                    type: 'object',
                    properties: { id: { type: 'string' } },
                    required: ['id'],
                },
                members: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' } } } },
            },
            required: ['owner', 'members'],
        });
        expect(out).toBe(
            'export interface Room {\n'
            + '    /** Who created the room. */\n'
            + '    owner: RoomOwner;\n'
            + '    members: RoomMembersItem[];\n'
            + '}\n'
            + '\n'
            + '/** Who created the room. */\n'
            + 'export interface RoomOwner {\n    id: string;\n}\n'
            + '\n'
            + 'export interface RoomMembersItem {\n    id?: string;\n}\n',
        );
    });

    it('never reuses an existing name', () => {
        const out = gen({
            title: 'Msg',
            oneOf: [{ type: 'object', properties: { type: { const: 'ping' } }, required: ['type'] }, { type: 'null' }],
            $defs: { MsgPing: { type: 'string' } },
        });
        expect(out).toContain('export type Msg = MsgPing2 | null;');
        expect(out).toContain('export interface MsgPing2 {');
        expect(out).toContain('export type MsgPing = string;');
    });
});

describe('requireDocs', () => {
    it('rejects declarations without a description, including extracted ones', () => {
        const schema: JsonSchema = {
            title: 'Msg',
            description: 'A message.',
            oneOf: [{ type: 'object', properties: { type: { const: 'ping' } }, required: ['type'] }, { type: 'null' }],
            $defs: { Peer: { description: 'A peer.', type: 'string' } },
        };
        expect(() => generateTypeScript(schema, { requireDocs: true }))
            .toThrow(new SchemaError('#', 'no description to turn into JSDoc for: MsgPing (#)'));
        expect(() => generateTypeScript(schema)).not.toThrow();
    });
});

describe('scalars', () => {
    it('maps boolean schemas, const, enums and tuples', () => {
        expect(gen(true, 'Any')).toBe('export type Any = unknown;\n');
        expect(gen({ title: 'Never', not: {}, oneOf: [] })).toBe('export type Never = never;\n');
        expect(gen({ title: 'C', const: "it's" })).toBe("export type C = 'it\\'s';\n");
        expect(gen({ title: 'E', enum: [1, true, null] })).toBe('export type E = 1 | true | null;\n');
        expect(gen({ title: 'T', type: 'array', prefixItems: [{ type: 'string' }, { type: 'number' }], items: { type: 'boolean' } }))
            .toBe('export type T = [string, number, ...boolean[]];\n');
    });
});

describe('errors', () => {
    it('rejects external references with the failing path', () => {
        expect(() => gen({ title: 'X', type: 'object', properties: { a: { $ref: 'other.json#/A' } } }))
            .toThrow(new SchemaError('#/properties/a', "unsupported $ref 'other.json#/A' (only local '#/$defs/...' references are supported)"));
    });

    it('rejects references to missing definitions', () => {
        expect(() => gen({ $defs: { A: { $ref: '#/$defs/B' } } })).toThrow(/#\/\$defs\/A: \$ref '#\/\$defs\/B' points to a missing definition/);
    });

    it('requires a name for an untitled root', () => {
        expect(() => gen({ type: 'string' })).toThrow(SchemaError);
    });

    it('rejects definitions that collide once turned into identifiers', () => {
        expect(() => gen({ $defs: { 'a-b': true, a_b: true } })).toThrow(/both map to 'a_b'/);
    });
});
