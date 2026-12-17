# Void (FR)

Client vocal et vidéo multiplateforme haute performance : un système de communication en temps réel entièrement distribué construit avec **Rust**, **WebAssembly**, **Tauri v2** et **React 19**. Void est une plateforme de communication complète pour la voix, la vidéo et la messagerie — conçue pour vous donner le contrôle total de vos données et de votre infrastructure.

## Architecture

```mermaid
graph TB
    subgraph "Application Desktop — Tauri v2"
        direction TB
        REACT["React 19 + Vite<br/>(Couche UI)"]
        CTX["7 Contexts<br/>Auth · Voice · Stream<br/>Chat · Server · Toast · BentoLayout"]
        HOOKS["8 Hooks<br/>BentoDrag · BentoResize · Dashboard<br/>NetworkStats · PTT · VAD · Profile"]
        API["Couche API<br/>Négociation de contenu Protobuf"]
        TAURI_CMD["Commandes Tauri<br/>Identité · Bento Layout · TLS Pinning"]
    end

    subgraph "core-wasm — Rust → WASM"
        DSP["Audio DSP<br/>SmartGate · TransientSuppressor · RNNoise"]
        CODEC["Codec Protobuf<br/>prost + serde-wasm-bindgen"]
        VID["Analyse Vidéo<br/>Détection de frames · Histogramme"]
        NET["Scoring Réseau<br/>Calculateur de qualité"]
    end

    subgraph "Serveur de Signalisation — Rust"
        SFU["Moteur SFU<br/>webrtc-rs · relais RTP"]
        AUTH["Module Auth<br/>JWT · Argon2id"]
        FRIENDS["Module Amis<br/>CRUD + requêtes en attente"]
        STORE["Store Protobuf<br/>DashMap → flush .bin"]
        METRICS["Métriques Prometheus<br/>Pairs · Salons · Bande passante"]
    end

    REACT --> CTX --> HOOKS
    HOOKS --> API
    API -- "Protobuf / JSON" --> AUTH
    API -- "Protobuf / JSON" --> FRIENDS
    REACT -- "AudioWorklet" --> DSP
    REACT -- "Worker" --> VID
    HOOKS -- "WebSocket (TLS pinné)" --> SFU
    HOOKS --> NET
    API --> CODEC
    TAURI_CMD -- "IPC" --> REACT
    SFU --> STORE
    AUTH --> STORE
    FRIENDS --> STORE
```

## Stack Technique

| Couche | Technologies |
|---|---|
| **Shell Desktop** | Tauri v2, Rust, Certificate Pinning TLS |
| **Frontend** | React 19, TypeScript, TailwindCSS v4, Vite 7 |
| **Audio Temps Réel** | WebRTC, AudioWorklet, RNNoise, DSP WASM |
| **Noyau WASM** | Rust, wasm-bindgen, prost (protobuf) |
| **Serveur de Signalisation** | Axum, Tokio, webrtc-rs, DashMap |
| **Auth** | Ed25519 (keypair local), Argon2id, JWT HS256 |
| **Observabilité** | Prometheus, Grafana, Alertmanager |
| **Sérialisation** | Protobuf (prost) avec fallback JSON |
| **Contrat de types** | schemars (Rust → JSON Schema) → `schema-to-ts` (JSON Schema → TypeScript) |

## Structure du Monorepo

```
void/
├── apps/desktop/              # App desktop Tauri + React + Vite
│   ├── src/                   # Frontend React (contexts, hooks, composants)
│   │   └── types/generated/   # Types TS générés depuis les structs Rust (pnpm gen:types)
│   ├── src-tauri/             # Backend Rust (identité, Bento layout, TLS)
│   └── public/worker/         # Worklets audio compilés
├── packages/
│   ├── core-wasm/             # Rust → WASM (DSP, codec, vidéo, réseau)
│   ├── void-sfu/              # Moteur SFU (webrtc-rs) : ICE/SDP, forwarding RTP/SCTP
│   ├── signaling-server/      # REST + WS Rust, embarque void-sfu
│   ├── schema-export/         # Exporte le JSON Schema des types Rust exposés au front
│   └── schema-to-ts/          # Générateur JSON Schema → TypeScript (lib TS + CLI)
├── docs/                      # Hub de documentation — voir docs/README.md
├── docker/                    # Configs Prometheus, Grafana, Alertmanager
├── Cargo.toml                 # Workspace Rust
└── pnpm-workspace.yaml        # Workspace pnpm
```

## Documentation

La doc complète — infra/déploiement, modèle de sécurité, référence API Rust générée — vit dans [`docs/`](./docs/README.md).

## Flux Principaux

### Authentification

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant T as Tauri (Rust)
    participant R as React
    participant W as core-wasm
    participant S as Serveur de Signalisation

    U->>R: Créer identité (pseudo + mot de passe)
    R->>T: create_identity (IPC)
    T->>T: Keypair Ed25519 + hash Argon2id
    T-->>R: Identity { publicKey, pseudo }
    R->>W: encodeRegisterBody(...)
    W-->>R: Uint8Array (protobuf)
    R->>S: POST /api/auth/register (protobuf)
    S->>S: Vérification Argon2id + stockage + signature JWT
    S-->>R: AuthResponse { token, user }
    R->>W: decodeAuthResponse(bytes)
    W-->>R: { token, user }
```

### Voix (SFU WebRTC)

```mermaid
sequenceDiagram
    participant C as Client
    participant WS as WebSocket (TLS)
    participant SFU as Moteur SFU
    participant PC as PeerConnection (webrtc-rs)

    C->>WS: { type: "join", channelId, userId }
    SFU-->>C: { type: "joined", peers, startedAt }
    C->>C: getUserMedia() → AudioWorklet (DSP WASM)
    C->>WS: { type: "offer", sdp }
    SFU->>PC: Crée PeerConnection + set remote SDP
    PC-->>SFU: SDP answer
    SFU-->>C: { type: "answer", sdp }
    C->>WS: { type: "ice", candidate }
    SFU->>PC: Ajout candidat ICE

    Note over SFU,PC: RTP relayé tel quel via ForwarderState (le récepteur a son propre jitter buffer)
    SFU-->>C: { type: "track-map", userId, trackId, streamId, kind }
    SFU-->>C: { type: "track-unmap", ... } quand l'émetteur arrête une piste
```

### Types Rust ↔ TypeScript

Les structs Rust sont la seule source de vérité de tout ce que le front échange avec le backend : messages protobuf décodés par `core-wasm` et messages WebSocket du serveur de signalisation. Leurs types TypeScript sont générés, jamais écrits à la main :

```mermaid
flowchart LR
    RS["Structs Rust<br/>proto.rs · gateway/models.rs<br/>(derive JsonSchema, feature schema)"]
    EX["schema-export<br/>(cargo run)"]
    JS["JSON Schema<br/>target/schemas/*.schema.json"]
    GEN["schema-to-ts<br/>(CLI TS)"]
    TS["apps/desktop/src/types/generated/*.type.ts"]
    RS --> EX --> JS --> GEN --> TS
```

```sh
cd apps/desktop
pnpm gen:types         # régénérer après avoir modifié un type Rust exposé au front
pnpm gen:types:check   # ce que lance la CI : échoue si les fichiers générés sont périmés
```

## Démarrage Rapide

```sh
pnpm install
cd apps/desktop
pnpm dev
```

### Compiler le Noyau WASM

```sh
cd packages/core-wasm
wasm-pack build --target web --out-dir ../../apps/desktop/src/pkg
```

### Compiler le Worklet Audio

```sh
cd apps/desktop
pnpm build:worklet
```

### Build Desktop Natif

```sh
pnpm tauri build
```

## Observabilité (dev local)

```sh
docker compose up -d
```

Lance Prometheus (`:9090`), Grafana (`:3000`), Alertmanager (`:9093`), Node Exporter (`:9100`) en local — utile pour développer contre la stack de monitoring sans toucher au vrai cluster.

## Déploiement

La production et le staging tournent tous les deux sur un **cluster k3s** (Oracle Ampere A1 / ARM64), chacun dans son propre namespace, déployés automatiquement par la CI (push sur `main` → staging, push d'un tag `v*` → production). Voir [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) (en anglais) pour le détail complet : ports, TLS, secrets, flux CI/CD.

## Contribuer

Void est ouvert aux contributions. Lisez [CONTRIBUTING.md](./CONTRIBUTING.md) pour le workflow, les normes de code et comment signer le CLA avant d'ouvrir une PR.

## ⚖️ Licence & Utilisation Commerciale

**Void** est un projet de qualité production distribué sous la **Business Source License 1.1 (BSL-1.1)**.

* **Utilisation Personnelle & Non-Commerciale :** Vous êtes entièrement autorisé à cloner le référentiel, lire/modifier le code source, et auto-héberger votre propre infrastructure Void pour communiquer et collaborer avec votre équipe ou vos amis gratuitement. 🎮
* **Contributions & Développement :** L'engagement de la communauté est bienvenu. Vous pouvez ouvrir des issues, explorer l'architecture, ou soumettre des Pull Requests (selon les termes de notre `CONTRIBUTING.md`).
* **Usage Commercial :** Vous ne pouvez **pas** utiliser l'Œuvre Licenciée pour tout usage principalement destiné à ou dirigé vers un avantage commercial ou une compensation monétaire (par exemple, vendre des emplacements d'hébergement, construire une plateforme de communication commerciale, ou intégration commerciale) sans arrangements de licences alternatives de la part du concédant.

### La Transition Open Source (GPL)

Selon les termes de la BSL, cette restriction commerciale a une date d'expiration stricte. Le **7 avril 2031**, cette version du logiciel se convertira automatiquement et définitivement à la licence open source **GNU General Public License v3.0 ou ultérieure (GPL-3.0-or-later)**.

*Pour les termes complets et légalement contraignants (texte anglais et traduction officielle française), veuillez consulter le fichier [LICENSE](./LICENSE).*
