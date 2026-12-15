# schema-to-ts

TypeScript library and CLI that turns **JSON Schema** into **TypeScript declarations**. In Void it generates the front's wire types — every WebSocket message and every protobuf payload — from the Rust structs, so the Rust ↔ TypeScript contract can no longer drift.

Written in TypeScript only, with **zero runtime dependencies** (Node's `fs`, `path` and `util.parseArgs`).

> **License:** Business Source License 1.1 (BSL-1.1) — see the repository [`LICENSE`](../../LICENSE).

> 🇫🇷 French version below.

---

## Why

Before this package, the front re-declared by hand what the backend sends: `serverSignal.type.ts`, `clientSignal.type.ts`, `serverAuth.model.ts`… and the WASM bridge returned `any`. Every protocol change had to be mirrored manually, and mistakes only showed up at runtime (`offer.sdp` typed as an object while the client sends a string, `AuthResponse.user` typed as always present while protobuf makes it optional, a new `track-unmap` message missing on one side).

Now the Rust structs are the single source of truth and the TypeScript is derived from them.

## Pipeline

```mermaid
flowchart LR
    subgraph Rust
        RS["proto.rs · gateway/models.rs<br/>#[derive(JsonSchema)] behind the `schema` feature<br/>/// docs"]
        EX["packages/schema-export<br/>cargo run -p schema-export"]
    end
    JS["target/schemas/<br/>serverMessage · clientMessage · proto<br/>.schema.json"]
    subgraph TypeScript
        GEN["packages/schema-to-ts<br/>(this package)"]
        OUT["apps/desktop/src/types/generated/<br/>*.type.ts"]
    end
    RS --> EX --> JS --> GEN --> OUT
```

1. The front-facing Rust types derive `schemars::JsonSchema` behind an optional `schema` feature (never enabled in production builds). schemars follows the serde attributes, so the schema describes the actual JSON: `rename_all`, `tag = "type"`, `skip_serializing_if`, `Option`…
2. [`schema-export`](../schema-export/README.md) writes one schema per contract: server → client messages (serialize contract), client → server messages (deserialize contract), protobuf payloads.
3. `schema-to-ts` turns each schema into a `.type.ts` file that the front imports.

## Usage in Void

```sh
cd apps/desktop
pnpm gen:types         # build the lib, export the schemas, regenerate src/types/generated/
pnpm gen:types:check   # same, but writes nothing and fails if a file is stale (CI)
```

Run `pnpm gen:types` after changing a front-facing Rust type and commit the regenerated files. Never edit `src/types/generated/` by hand.

## CLI

```text
schema-to-ts <input...> --out <dir> [options]

  <input>          JSON Schema file, or directory of *.json files
  -o, --out        Output directory
      --suffix     Output file suffix (default: .ts), e.g. .type.ts
      --require-docs
                   Fail when an exported type has no description (JSDoc)
      --check      Write nothing; exit 1 if an output file is missing or stale
  -h, --help       Show this help
```

- One output file per input: `serverMessage.schema.json` → `serverMessage<suffix>`.
- The root type is named after the schema `title`, else after the file name in PascalCase.
- `--check` ignores CRLF/LF differences (git `autocrlf` checkouts on Windows).
- Exit codes: `0` success, `1` generation error or stale files, `2` usage error.

## Generated output

Input (excerpt of what schemars emits for a serde-tagged enum):

```json
{
  "title": "ServerMessage",
  "description": "Message the signaling server pushes to a client...",
  "oneOf": [
    {
      "description": "Another member joined the channel.",
      "type": "object",
      "properties": {
        "channelId": { "type": "string" },
        "peer": { "$ref": "#/$defs/PeerInfo" },
        "type": { "type": "string", "const": "peer-joined" }
      },
      "required": ["type", "channelId", "peer"]
    }
  ],
  "$defs": { "PeerInfo": { "...": "..." } }
}
```

Output:

```ts
/** Message the signaling server pushes to a client... */
export type ServerMessage =
    | ServerMessageJoined
    | ServerMessagePeerJoined
    | ...;

/** Another member joined the channel. */
export interface ServerMessagePeerJoined {
    type: 'peer-joined';
    channelId: string;
    peer: PeerInfo;
}
```

### Rules

| Topic | Behavior |
|---|---|
| **No inline object types** | Every object becomes a named `export interface`. A union member is named after its first string literal property (`ServerMessage` + `type: 'track-map'` → `ServerMessageTrackMap`), a nested object after its owner and key (`Room` + `owner` → `RoomOwner`), an array element with an `Item` suffix. Name clashes get a numeric suffix (`MsgPing2`). |
| **Order** | The root type first, then the interfaces extracted from it, then `$defs` sorted by name — the output does not depend on the key order of the input. |
| **Property order** | Required properties in `required` order (schemars keeps the Rust declaration order there, serde tag first), then optional ones. |
| **JSDoc** | `description` becomes JSDoc on declarations and properties. Rustdoc intra-doc links (``[`Type::Variant`]``) are turned into code spans. With `--require-docs`, a declaration without description fails the generation with the list of offenders. |
| **`interface` vs `type`** | `export interface` for plain objects, `export type` for unions, intersections, aliases and objects with an index signature. |

### Type mapping

| JSON Schema | TypeScript |
|---|---|
| `string` / `number`, `integer` / `boolean` / `null` | `string` / `number` / `boolean` / `null` |
| `type: ["string", "null"]` | `string \| null` |
| `const` / `enum` (primitives) | literal / union of literals |
| `$ref: "#/$defs/X"` (or `#/definitions/X`) | `X` |
| `oneOf` / `anyOf` | union |
| `allOf` | intersection |
| `items` / `prefixItems` | `T[]` / `[A, B, ...R[]]` |
| `properties` + `required` | interface, missing keys are optional (`key?:`) |
| `additionalProperties: T` | `Record<string, T>` or `[key: string]: T` |
| `true`, `{}` / `false` | `unknown` / `never` |

Validation-only keywords (`minimum`, `format`, `pattern`…) are ignored. External `$ref`s, non-primitive `const`/`enum` values and unknown `type` names raise a `SchemaError` carrying the JSON Pointer of the offending schema.

## Programmatic API

```ts
import { generateTypeScript } from 'schema-to-ts';

const source = generateTypeScript(schema, {
    rootName: 'ServerMessage',      // when the schema has no title
    requireDocs: true,              // throw SchemaError on undocumented declarations
    banner: ['Generated — do not edit.'],
});
```

Lower-level steps are exported too: `convertDocument` (schema → declarations), `hoistInlineObjects` (extraction of inline objects), `printDeclarations` / `printType` (AST → source), plus the AST and schema types.

## Architecture

| File | Role |
|---|---|
| `src/convert.ts` | JSON Schema → TS AST (`TsDeclaration[]`), `$ref` resolution, `SchemaError`. |
| `src/hoist.ts` | Extracts inline objects into named declarations. |
| `src/print.ts` | TS AST → source text, JSDoc, line breaking. |
| `src/generate.ts` | `generateTypeScript`: convert → hoist → (docs check) → print. |
| `src/naming.ts` | Identifier helpers (`toIdentifier`, `pascalCase`, `uniqueName`). |
| `src/cli.ts` / `src/bin.ts` | CLI (`main(argv)` returns the exit code) and its executable entry. |
| `src/types/*.type.ts` | JSON Schema subset, TS AST and option types. |

## Development

```sh
pnpm --filter schema-to-ts typecheck
pnpm --filter schema-to-ts test       # vitest: generation rules + CLI
pnpm --filter schema-to-ts build      # tsc → dist/ (bin: dist/bin.js)
```

---

# schema-to-ts (FR)

Bibliothèque et CLI TypeScript qui transforme du **JSON Schema** en **déclarations TypeScript**. Dans Void, elle génère les types du protocole utilisés par le front — chaque message WebSocket et chaque payload protobuf — à partir des structs Rust : le contrat Rust ↔ TypeScript ne peut plus diverger.

Écrite uniquement en TypeScript, **sans dépendance à l'exécution** (`fs`, `path` et `util.parseArgs` de Node).

## Pourquoi

Avant ce package, le front redéclarait à la main ce que le backend envoie : `serverSignal.type.ts`, `clientSignal.type.ts`, `serverAuth.model.ts`… et le bridge WASM renvoyait `any`. Chaque évolution du protocole devait être recopiée, et les erreurs n'apparaissaient qu'à l'exécution (`offer.sdp` typé en objet alors que le client envoie une chaîne, `AuthResponse.user` supposé toujours présent alors qu'il est optionnel en protobuf, un nouveau message `track-unmap` absent d'un côté).

Désormais les structs Rust sont la seule source de vérité et le TypeScript en est dérivé.

## Chaîne de génération

1. Les types Rust exposés au front dérivent `schemars::JsonSchema` derrière une feature optionnelle `schema` (jamais activée en production). schemars suit les attributs serde, donc le schéma décrit le JSON réel : `rename_all`, `tag = "type"`, `skip_serializing_if`, `Option`…
2. [`schema-export`](../schema-export/README.md) écrit un schéma par contrat : messages serveur → client (contrat *serialize*), messages client → serveur (contrat *deserialize*), payloads protobuf.
3. `schema-to-ts` transforme chaque schéma en fichier `.type.ts` importé par le front.

(Voir le diagramme de la section anglaise.)

## Utilisation dans Void

```sh
cd apps/desktop
pnpm gen:types         # compile la lib, exporte les schémas, régénère src/types/generated/
pnpm gen:types:check   # idem sans rien écrire ; échoue si un fichier est périmé (CI)
```

Lancer `pnpm gen:types` après avoir modifié un type Rust exposé au front, puis committer les fichiers régénérés. Ne jamais modifier `src/types/generated/` à la main.

## CLI

Options identiques à la section anglaise :

- `-o, --out` : dossier de sortie ; un fichier par entrée (`serverMessage.schema.json` → `serverMessage<suffixe>`).
- `--suffix` : suffixe des fichiers générés (par défaut `.ts`, Void utilise `.type.ts`).
- `--require-docs` : échoue si un type exporté n'a pas de `description` (JSDoc).
- `--check` : n'écrit rien, sort en erreur si un fichier manque ou est périmé ; ignore les différences CRLF/LF.
- Codes de sortie : `0` succès, `1` erreur de génération ou fichiers périmés, `2` erreur d'usage.

Le type racine prend le `title` du schéma, sinon le nom du fichier en PascalCase.

## Règles de génération

| Sujet | Comportement |
|---|---|
| **Aucun type objet inline** | Chaque objet devient une `export interface` nommée. Une variante d'union prend le nom de sa première propriété littérale (`ServerMessage` + `type: 'track-map'` → `ServerMessageTrackMap`), un objet imbriqué celui de son parent et de sa clé (`Room` + `owner` → `RoomOwner`), un élément de tableau le suffixe `Item`. En cas de collision, un suffixe numérique est ajouté (`MsgPing2`). |
| **Ordre** | Le type racine, puis les interfaces extraites de lui, puis les `$defs` triées par nom : la sortie ne dépend pas de l'ordre des clés en entrée. |
| **Ordre des propriétés** | Les propriétés obligatoires dans l'ordre de `required` (schemars y conserve l'ordre de déclaration Rust, tag serde en premier), puis les optionnelles. |
| **JSDoc** | `description` devient la JSDoc des déclarations et des propriétés. Les liens intra-doc rustdoc (``[`Type::Variant`]``) deviennent du code. Avec `--require-docs`, une déclaration sans description fait échouer la génération en listant les fautives. |
| **`interface` ou `type`** | `export interface` pour les objets simples, `export type` pour les unions, intersections, alias et objets à index signature. |

La table de correspondance JSON Schema → TypeScript est celle de la section anglaise. Les mots-clés de validation (`minimum`, `format`, `pattern`…) sont ignorés ; les `$ref` externes, les `const`/`enum` non primitifs et les `type` inconnus lèvent une `SchemaError` qui indique le JSON Pointer du schéma fautif.

## API programmatique

`generateTypeScript(schema, { rootName, requireDocs, banner })` renvoie le source TypeScript. Les étapes intermédiaires sont aussi exportées : `convertDocument`, `hoistInlineObjects`, `printDeclarations` / `printType`, ainsi que les types de l'AST et du schéma.

## Architecture

| Fichier | Rôle |
|---|---|
| `src/convert.ts` | JSON Schema → AST TS (`TsDeclaration[]`), résolution des `$ref`, `SchemaError`. |
| `src/hoist.ts` | Extraction des objets inline en déclarations nommées. |
| `src/print.ts` | AST TS → texte source, JSDoc, retours à la ligne. |
| `src/generate.ts` | `generateTypeScript` : convert → hoist → (contrôle des docs) → print. |
| `src/naming.ts` | Utilitaires de nommage (`toIdentifier`, `pascalCase`, `uniqueName`). |
| `src/cli.ts` / `src/bin.ts` | CLI (`main(argv)` renvoie le code de sortie) et son point d'entrée exécutable. |
| `src/types/*.type.ts` | Sous-ensemble JSON Schema, AST TS et types d'options. |

## Développement

```sh
pnpm --filter schema-to-ts typecheck
pnpm --filter schema-to-ts test       # vitest : règles de génération + CLI
pnpm --filter schema-to-ts build      # tsc → dist/ (bin : dist/bin.js)
```
