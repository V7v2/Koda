# Koda Architecture (`kodadev.in`) — Genesis 001

## 1. Environmental Reconnaissance & Evidence-Based Stack Selection

Before writing code, reconnaissance of the host environment established:
- **Available Compiler/Runtime**: `go1.27.0 windows/amd64` and `git 2.54.0.windows.1`.
- **Unavailable Runtimes**: `node`, `npm`, `pnpm`, `bun`, `cargo`, and `python` are not accessible in the current user environment (`C:\Program Files\nodejs` is permission-restricted on the host).
- **Configured Provider Secrets**: None present in the initial shell environment.

### Core Architectural Decision
Rather than scaffolding an unrunnable Node/Vite frontend or introducing unverified external package dependencies, Koda Genesis 001 is architected as a **self-contained Go 1.27 daemon (`cmd/koda`)** with **embedded standards-based ES2024 web modules (`web/embed.go`)**, **Server-Sent Events (`text/event-stream`) streaming**, and an **atomic transactional JSON store (`internal/store`)**.

## 2. Subsystem Decisions & Trade-Offs

### 2.1 Frontend & Application Framework
- **Choice**: Native ES2024 modules (`web/dist/app/*.js`) + CSS Custom Properties design system (`web/dist/styles/main.css`) embedded via Go `embed.FS`.
- **Trade-off**: Eliminates build-step fragility and npm supply-chain risk while delivering instant cold starts and a single-binary distribution. As the component tree scales toward a full Cloud IDE, a TypeScript/Vite pipeline can compile directly into `web/dist` without changing the Go embedding boundary.

### 2.2 Backend & API Boundary
- **Choice**: Go `net/http` (`http.ServeMux` method/path routing) exposing versioned REST (`/api/v1/*`) and SSE (`/api/v1/conversations/{id}/messages/stream`).
- **Trade-off**: Provides strong static typing, native concurrency, request context cancellation propagation (`r.Context()`), and zero external library lock-in.

### 2.3 Authentication, Account Management & Tenant Isolation
- **Choice**: Server-generated cryptographic session tokens (`internal/security`) and project-scoped resource boundaries, designed to accept OAuth2/OIDC + Passkey principals for `kodadev.in`.
- **Trade-off**: Keeps local single-user execution frictionless while ensuring every data mutation records an explicit `Actor` in the immutable audit trail.

### 2.4 Database, Migrations & File/Project Storage
- **Choice**: Mutex-guarded, write-ahead temp-file + atomic rename JSON persistence (`internal/store`) with explicit `schemaVersion` tracking and workspace snapshot export (`GET /api/v1/workspace/snapshot`).
- **Trade-off**: Avoids CGO C-compiler requirements on Windows while providing durable persistence across daemon restarts and trivial migration to SQLite/PostgreSQL.
- **File & Context Storage**: Project context items (`architecture_pin`, `file_snippet`, `memory_note`) validate all path references via `security.ValidateSafeContextRef`, strictly blocking `..` traversal, drive roots, and UNC paths.

### 2.5 Multi-Provider AI Abstraction & Capability Visibility
- **Choice**: `ProviderAdapter` interface (`internal/provider/registry.go`) with explicit per-model `domain.Capabilities` (`Streaming`, `ToolCalling`, `VisionInput`, `AudioInput`, `AudioOutput`, `SystemPrompt`, `ReasoningTier`, `MaxContextTokens`, `MaxOutputTokens`).
- **Why**: Providers differ significantly (e.g., OpenAI `o3-mini` is text-only reasoning without vision; Google `gemini-2.5-pro` supports 1M context tokens and native audio input; Anthropic `claude-3-7-sonnet-latest` supports 200K context and vision). Koda surfaces these differences directly in the UI capability strip rather than assuming uniform behavior.

### 2.6 Agent Runtime & Tool Permissions
- **Choice**: Bounded `agent.Runtime` (`internal/agent/runtime.go`) classifying tools by `ToolRiskLevel`:
  - `read_only` (`workspace.search_context`): Executes within project scope immediately and logs an audit entry.
  - `workspace_write` (`workspace.pin_memory_note`, `workspace.snapshot_audit_summary`): Enters `pending` state in the operator approval queue and cannot execute until explicitly approved via `POST /api/v1/tools/approvals/{id}/resolve`.
- **Security**: Arbitrary shell execution is excluded by design.

### 2.7 Voice Input/Output & Cross-Platform Strategy
- **Voice**: Uses feature-detected browser Web Speech APIs (`SpeechRecognition` for dictation and `speechSynthesis` for assistant readback) while exposing honest capability notes when unsupported by the host browser.
- **Cross-Platform & Cloud Sync**: The single-binary Go core + loopback HTTP/SSE boundary allows packaging Koda inside lightweight native WebView shells (Windows WebView2, macOS WKWebView, Linux WebKitGTK) and syncing snapshots with Koda Cloud (`kodadev.in`).
