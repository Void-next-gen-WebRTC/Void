# Contributing to Void

Thank you for considering contributing to Void! We appreciate your interest in helping us build a better, open, and distributed communication system.

---

## Code of Conduct

We are committed to providing a welcoming and inspiring community for all. Please read our implicit expectations:
* **Be respectful** — Disagreement is natural, but remain professional.
* **Be inclusive** — Welcome all backgrounds and perspectives.
* **Be patient** — Help others learn and grow.

---

## Getting Started

### Prerequisites
* **Node.js LTS** and **pnpm v9+** (do not use npm or yarn)
* **Rust via [rustup](https://rustup.rs)** (for `core-wasm`, `desktop` and `signaling-server`) — the exact toolchain version is pinned in [`rust-toolchain.toml`](./rust-toolchain.toml); rustup installs and uses it automatically the first time you run `cargo` in this repo, no manual `rustup install` needed
* **Git 2.30+**

### Local Setup

```bash
# Clone the repository
git clone https://github.com/Void-next-gen-WebRTC/Void.git
cd Void

# Install dependencies
pnpm install

# Build the WASM core bindings
cd packages/core-wasm
wasm-pack build --target web --out-dir ../../apps/desktop/src/pkg

# Return to root and start the desktop app in development mode
cd ../../apps/desktop
pnpm dev
```

### Project Structure

Before contributing, please familiarize yourself with our monorepo architecture (see [README.md](./README.md)):

* **apps/desktop** — Tauri v2 + React 19 + Vite 7 desktop application
* **packages/core-wasm** — Rust → WASM DSP (SmartGate, RNNoise), codec, video, and network scoring
* **packages/void-sfu** — Domain-agnostic SFU engine (webrtc-rs): RTCPeerConnections, ICE/SDP negotiation, RTP/SCTP forwarding
* **packages/signaling-server** — Rust REST surface (auth, friends, presence) + WebSocket signaling; embeds `void-sfu` as its media plane
* **packages/schema-export** — Exports the JSON Schema of every Rust type the front exchanges with the backend (WS messages, protobuf payloads)
* **packages/schema-to-ts** — TypeScript library + CLI turning that JSON Schema into the front's generated types

---

## Contribution Workflow

### 1. Fork & Branch

```bash
git checkout -b feature/your-feature-name
```

Use descriptive branch names with one of the following prefixes:

* `feature/` — New functionality
* `fix/` — Bug fixes
* `docs/` — Documentation
* `refactor/` — Code refactoring
* `test/` — Test additions

### 2. Code Standards

#### TypeScript / React (Frontend)

* **Styling & Icons:** Use TailwindCSS v4 for styling and lucide-react for icons.
* **File Length:** Maximum 350 lines per file — extract complex state or business logic into dedicated hooks or contexts.
* **Types:** No loose types or inline interfaces — place shared schemas in `.model.ts` (`models/`) or `.type.ts` (`types/`) files.
* **Wire types are generated:** types of WebSocket messages and protobuf payloads live in `apps/desktop/src/types/generated/` and are produced from the Rust structs — never write or edit them by hand. When you change a front-facing Rust type (`packages/core-wasm/src/proto.rs`, `packages/signaling-server/src/gateway/models.rs`), document it with `///` (it becomes the JSDoc), run `pnpm gen:types` in `apps/desktop` and commit the regenerated files. CI fails if they are stale.
* **Documentation:** Use JSDoc comments for public helper functions and custom context providers.
* **Naming:** Prefer `camelCase` for UI variables and `kebab-case` for file/directory names.
* **Comments:** Comment code only when architectural logic is non-obvious; avoid over-commenting.

#### Rust (Backend, WASM, Signaling)

* **Formatting:** Code must be formatted using `cargo fmt`.
* **Linting:** Code must compile without warnings under `cargo clippy`. Avoid raw `.unwrap()` or `.expect()` calls in media processing pipelines.
* **Naming:** Use standard `snake_case` for variables/modules and `PascalCase` for types/traits.
* **Documentation:** Document all public modules, constants, and endpoints with `///` comments (to support `cargo doc`).
* **Testing:** Add appropriate unit tests inside your module or integration tests in a nested `tests/` workspace.

#### General Rules

* All code comments, commit messages, and issues must be in English.
* Keep commits atomic (one logical change per commit) and highly descriptive.
* No hardcoded secrets, testing API keys, or deployment credentials.

### 3. Commit Message Format

We strictly follow the **Conventional Commits** specification. Here is an example of a perfect commit:

```
feat: Add voice activity detection threshold control

- Add configurable VAD threshold in audio context
- Update RNNoise parameters to respect threshold
- Add UI slider for user control

Refs #42
```

Allowed prefixes:

* `feat:` — New feature
* `fix:` — Bug fix
* `docs:` — Documentation changes
* `style:` — Formatting, missing semi-colons (no logic change)
* `refactor:` — Code reorganization or optimization
* `test:` — Test additions or modifications
* `perf:` — Performance improvements
* `chore:` — Build process, CI configuration, or dependency updates

### 4. Local Testing

Before submitting a Pull Request, ensure that the full verification pipeline passes locally to prevent CI runner failures. The Rust checks are wrapped as `cargo` aliases (see [`.cargo/config.toml`](./.cargo/config.toml)) so you don't have to remember or retype the flags CI actually uses:

```bash
# Rust: full workspace test suite (all 5 crates) — alias for `cargo test --workspace --verbose`
cargo test-all

# Rust: formatting check — alias for `cargo fmt --all -- --check`
cargo fmt-check

# Rust: lint, warnings-as-errors — alias for `cargo clippy --workspace --all-targets -- -D warnings`
cargo lint

# Run TypeScript type checking
pnpm --filter desktop exec tsc --noEmit

# Run the frontend Vitest suite
pnpm --filter desktop test:run

# Check the generated TS types match the Rust structs (needs cargo)
pnpm --filter desktop gen:types:check

# Type-check and test the schema-to-ts generator
pnpm --filter schema-to-ts typecheck
pnpm --filter schema-to-ts test
```

These aliases run the exact same commands as [`ci.yml`](./.github/workflows/ci.yml), against the exact toolchain version pinned in `rust-toolchain.toml` — if they pass locally, CI should too.

---

## Pull Request Process

### Before Opening a PR

1. Ensure your branch is fully rebased and up-to-date with `main`.
2. Run all tests locally.
3. **Sign the CLA:** Open your PR, and our automated CLA Verification workflow will evaluate your signature. Follow the instructions posted by the bot directly inside your PR discussion.

### Testing Real-Time Features on a Second Device

Some fixes (audio/voice, WebRTC/SFU, network transport) can't be fully verified on a single machine or via automated tests alone — you need two real clients actually talking to each other.

* **Same OS on both devices:** run `pnpm tauri build --debug` once on your main machine with `VITE_SIGNALING_URL`/`VITE_API_URL` pointed at whatever server you're testing against (your own local `signaling-server`, a self-hosted instance, etc.), then copy the resulting bundle to your second device and install it there — no toolchain needed on the second machine.
* **Different OS on your second device (Windows/macOS/Linux):** use the [`Staging Test Build`](./.github/workflows/staging-test-build.yml) workflow. It's a `workflow_dispatch` job that cross-builds all three platforms on GitHub's runners and uploads them as downloadable artifacts (no GitHub Release is created). Since it lives in this repo, **it's already in your fork** — go to your fork's **Actions** tab and run it manually, no write access to the upstream repo required.
    * First time using Actions on a fresh fork, GitHub shows a banner "I understand my workflows, go ahead and enable them" — click it once.
    * You can point the build at your own local/self-hosted signaling-server, or ask a maintainer for a staging URL if you'd rather test against shared infrastructure.
* Describe how you tested (which method, how many clients, what network setup) in the PR's Testing section — this matters even more than usual for UDP/NAT-sensitive fixes, since `localhost`-only testing can miss real network path issues.

### Opening the PR

1. Use the provided Pull Request template (automatically loaded).
2. Link related issues in the description using standard GitHub keywords: `Closes #123` or `Refs #456`.
3. Provide a clear description of your changes, your technical design decisions, and why they matter.
4. Add screenshots or structural GIFs if your change introduces visual modifications to the React UI layout.
5. Request reviewers (maintainers will be automatically notified).

### PR Review

* Expect initial engineering reviews within 3–7 days.
* Be open to architectural feedback; code review is a collaborative process designed for collective learning.
* If changes are requested, simply push new commits to your existing branch.
* Once fully approved and all automated checks turn green, a maintainer will merge your PR.

### After Merge

* Your contribution is now a permanent part of Void! 🎉
* You will be credited via global Git history.

---

## Reporting Issues

### Before Reporting

* Search the repository's open and closed issues to avoid creating duplicates.
* Update your local Void workspace to the latest commit on `main` to verify if the bug still persists.

### Reporting Security Issues

⚠️ **CRITICAL:** Do NOT open a public GitHub issue for security vulnerabilities, memory exploits, or protocol leaks. Please report them confidentially using **[GitHub Private Vulnerability Reporting](https://github.com/Void-next-gen-WebRTC/Void/security/advisories/new)** (repository's **Security** tab → **Report a vulnerability**). This keeps the report private between you and the maintainers until a fix is released.

### Creating a Standard Issue

1. Use the auto-filled Issue template.
2. Provide a comprehensive description of the problem.
3. Include minimal, step-by-step instructions to reliably reproduce the bug.
4. Describe both the expected and actual behavior.
5. Include your system architecture details (OS, CPU, Void version, relevant hardware).
6. Attach console trace logs or terminal crash logs if available.

---

## Legal & Licensing

By contributing to Void, you agree to the terms of the **[Contributor License Agreement (CLA)](./CLA.md)**. The CLA ensures that:

* You have the legal right to contribute your code.
* Your contribution can be freely used under the project's license model.
* You retain moral authorship credit for your work.

The project is distributed under the **Business Source License 1.1 (BSL-1.1)**, which will automatically transition to **GPL-3.0-or-later** on April 7, 2031. Your contributions are governed under this exact same license.

---

## Questions?

* **Documentation:** See [README.md](./README.md) and inline specifications.
* **Issues:** Use GitHub Issues for bug reports and official feature requests.

---

Thank you for contributing to Void! Your effort helps us build the open, reliable communication system we believe in. 💜