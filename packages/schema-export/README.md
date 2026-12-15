# schema-export

Small Rust binary that writes the **JSON Schema** of every Rust type the desktop front exchanges with the backend. Its output feeds [`schema-to-ts`](../schema-to-ts/README.md), which generates `apps/desktop/src/types/generated/*.type.ts`.

> **License:** Business Source License 1.1 (BSL-1.1) — see the repository [`LICENSE`](../../LICENSE).

## Output

```sh
cargo run -p schema-export -- <out-dir>   # default: ./schemas
```

| File | Rust source | schemars contract | Why |
|---|---|---|---|
| `serverMessage.schema.json` | `signaling_server::gateway::models::ServerMessage` | serialize | Describes what the server actually emits (e.g. `skip_serializing_if` fields are optional, `Option` without it is `T \| null`). |
| `clientMessage.schema.json` | `signaling_server::gateway::models::ClientMessage` | deserialize | Describes what the server accepts (e.g. `Option` and `#[serde(default)]` fields may be omitted). |
| `proto.schema.json` | every message of `core_wasm::proto` (`$defs` only) | deserialize | Makes `Option` fields optional, which matches both directions of the WASM bridge (`serde_wasm_bindgen` emits `undefined` for `None`). |

In practice it is run through `pnpm gen:types` / `pnpm gen:types:check` in `apps/desktop`, which write to `target/schemas/` (git-ignored).

## How the types opt in

`core-wasm` and `signaling-server` expose an optional `schema` feature that pulls `schemars` and adds `#[derive(schemars::JsonSchema)]` through `cfg_attr`. Only this crate enables it, so `wasm-pack build` and `cargo build -p signaling-server` (deployment) never compile schemars.

Fields whose Rust type does not describe the wire format are annotated for the schema only:

- `sdp: serde_json::Value` → `#[schemars(with = "String")]` (the SDP is always sent as raw text);
- `candidate: serde_json::Value` → `#[schemars(with = "IceCandidateInit")]`, a schema-only struct mirroring the browser's `RTCIceCandidateInit` (keys `sdpMid`, `sdpMLineIndex`, `usernameFragment`);
- `Option<T>` fields with `skip_serializing_if` → `#[schemars(with = "T")]`, since the key is omitted rather than `null`.

`///` doc comments on these types become the JSDoc of the generated TypeScript; `pnpm gen:types` fails on an undocumented type.

## Adding a type

1. Derive the schema on it: `#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]`, and document it with `///`.
2. If it is not reachable from `ServerMessage` / `ClientMessage`, register it in `src/main.rs` (e.g. `generator.subschema_for::<proto::NewMessage>()`).
3. `cd apps/desktop && pnpm gen:types`, then commit the regenerated files.

---

# schema-export (FR)

Petit binaire Rust qui écrit le **JSON Schema** de chaque type Rust échangé entre le front desktop et le backend. Sa sortie alimente [`schema-to-ts`](../schema-to-ts/README.md), qui génère `apps/desktop/src/types/generated/*.type.ts`.

## Sortie

`cargo run -p schema-export -- <dossier>` (par défaut `./schemas`) écrit :

- `serverMessage.schema.json` : `ServerMessage`, contrat *serialize* — ce que le serveur émet réellement ;
- `clientMessage.schema.json` : `ClientMessage`, contrat *deserialize* — ce que le serveur accepte ;
- `proto.schema.json` : tous les messages de `core_wasm::proto` (uniquement des `$defs`), contrat *deserialize* — les champs `Option` deviennent optionnels, ce qui couvre les deux sens du bridge WASM (`serde_wasm_bindgen` émet `undefined` pour `None`).

En pratique on le lance via `pnpm gen:types` / `pnpm gen:types:check` dans `apps/desktop`, qui écrivent dans `target/schemas/` (ignoré par git).

## Activation sur les types

`core-wasm` et `signaling-server` exposent une feature optionnelle `schema` qui ajoute `schemars` et `#[derive(schemars::JsonSchema)]` via `cfg_attr`. Seul ce crate l'active : `wasm-pack build` et `cargo build -p signaling-server` (déploiement) ne compilent jamais schemars.

Les champs dont le type Rust ne décrit pas le format réel sont annotés pour le schéma uniquement : `sdp` (`String`), `candidate` (`IceCandidateInit`, miroir de `RTCIceCandidateInit` du navigateur) et les `Option<T>` avec `skip_serializing_if` (`T`, la clé étant omise plutôt que `null`).

Les commentaires `///` deviennent la JSDoc du TypeScript généré ; `pnpm gen:types` échoue sur un type non documenté.

## Ajouter un type

1. Dériver le schéma : `#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]`, et le documenter avec `///`.
2. S'il n'est pas atteignable depuis `ServerMessage` / `ClientMessage`, l'enregistrer dans `src/main.rs` (ex. `generator.subschema_for::<proto::NewMessage>()`).
3. `cd apps/desktop && pnpm gen:types`, puis committer les fichiers régénérés.
