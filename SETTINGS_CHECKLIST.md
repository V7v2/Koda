# Koda Settings Control Centre — Implementation Checklist

## Section 1: Account & Profile (`/settings/account`)
- [x] Avatar upload & display
- [x] Display name
- [x] Username
- [x] Email address
- [x] Account creation date (read-only timestamp)
- [x] Connected login methods (Google OIDC, Email/Password, Local Session)
- [x] Google account connection & status
- [x] Password / authentication management (Local vs Cloud auth)
- [x] Language selection
- [x] Region selection
- [x] Timezone selection
- [x] Sign out of all devices (with confirmation dialog)
- [x] Delete account (destructive, confirmation dialog with required text match)

## Section 2: Appearance & Personalization (`/settings/appearance`)
- [x] Interface Theme (Light / Dark / System) with instant live application
- [x] Accent colour picker (Monochrome Silver, Burnt Kiln, Forest Moss, Warm Ochre, Electric Cyan)
- [x] Interface density (Comfortable / Compact)
- [x] Font size selector (Small 13px / Medium 14px / Large 16px)
- [x] Font family selector (Bricolage Grotesque, Inter / System Sans, IBM Plex Mono)
- [x] Sidebar state (Expanded / Collapsed) & position (Left / Right)
- [x] Animations (On / Reduced Motion / Off)
- [x] Background customization (Pure Black, Ambient Glow, Video Layer, Grid Canvas)
- [x] Chat bubble style (Modern Cards, Minimal Borders, Classic Bubbles)
- [x] Message feed width (Narrow 680px, Standard 800px, Wide 1000px, Full Width)
- [x] Code editor theme (Koda Dark, Dracula, GitHub Dark, One Dark, Monokai)
- [x] UI Language preference
- [x] Date format selector (YYYY-MM-DD, MM/DD/YYYY, DD/MM/YYYY)
- [x] Time format selector (12-hour AM/PM vs 24-hour)
- [x] Live preview panel displaying real-time typography, theme, and bubble appearance
- [x] Reset appearance section to defaults button

## Section 3: AI & Model Settings (`/settings/ai`)
- [x] Model routing mode (Automatic vs Manual selection)
- [x] Preferred default provider & model
- [x] Task-based routing preferences (Coding, Research, Creative Writing, Analysis, Quick Chat)
- [x] Provider priority ordering (Up/Down order controls)
- [x] Fallback provider selector
- [x] Maximum workflow complexity limit
- [x] Model selection explanation toggle (Show reasoning behind why a model was picked)
- [x] Provider management cards:
  - [x] Google Gemini card (connection status, models, default model, Test, Disconnect)
  - [x] OpenAI ChatGPT card (connection status, models, default model, Test, Disconnect)
  - [x] Anthropic Claude card (connection status, models, default model, Test, Disconnect)
  - [x] Perplexity AI card (connection status, models, default model, Test, Disconnect)
  - [x] DeepSeek card (connection status, models, default model, Test, Disconnect)
  - [x] Diagnostic Sandbox card (built-in offline fallback)
- [x] AI behavior: Response length (Short / Balanced / Detailed)
- [x] AI behavior: Reasoning effort (Low / Medium / High)
- [x] AI behavior: Creativity / Temperature slider (0.0 to 1.0)
- [x] AI behavior: Response language override
- [x] AI behavior: Custom instructions (System prompt prefix)
- [x] AI behavior: Memory / context injection preference
- [x] Toggle: "Allow multiple providers per request"
- [x] Toggle: "Allow Koda to create workflows automatically"
- [x] Koda-specific: Auto-orchestrate toggle
- [x] Koda-specific: Provider transparency toggle (show provider tag on every turn)
- [x] Koda-specific: Fallback intelligence toggle
- [x] Koda-specific: Cost-aware routing toggle
- [x] Koda-specific: Privacy-first routing toggle
- [x] Reset AI section to defaults button

## Section 4: Automation & Workflows (`/settings/automation`)
- [x] Master Control: "Ask before executing" vs "Execute automatically when permitted"
- [x] Enable automatic workflows toggle
- [x] Automatic task decomposition toggle
- [x] Max workflow steps slider (1 to 20 steps)
- [x] Max parallel tasks limit (1 to 8 concurrent tasks)
- [x] Automatic retries toggle and retry limit slider (1 to 5 retries)
- [x] Workflow timeout slider (30s to 300s)
- [x] Approval gate: Required before file changes
- [x] Approval gate: Required before tool execution
- [x] Approval gate: Required before deployment
- [x] Approval gate: Required before external communications
- [x] Workflow execution history (view and clear)
- [x] Failed-workflow handling mode (Pause for operator, Rollback changes, Continue with warning)
- [x] Automatic recovery toggle
- [x] Reset automation section to defaults button

## Section 5: Integrations & Connected Apps (`/settings/integrations`)
- [x] Google Drive card (status, identity, permissions, last sync, Connect/Disconnect)
- [x] Google Calendar card (status, identity, permissions, last sync, Connect/Disconnect)
- [x] Gmail card (status, identity, permissions, last sync, Connect/Disconnect)
- [x] GitHub card (status, identity, permissions, last sync, Connect/Disconnect)
- [x] Local File System card (status, capabilities, permissions, Manage)
- [x] Ollama / Local LLM card (status, endpoint, model discovery, Connect/Test)
- [x] Coming soon integrations (accurately labelled as "Coming soon"):
  - [x] GitLab card (Coming soon)
  - [x] Notion card (Coming soon)
  - [x] Slack card (Coming soon)
  - [x] Discord card (Coming soon)
  - [x] Microsoft Services card (Coming soon)
- [x] Reset integrations section to defaults button

## Section 6: Privacy & Security (`/settings/privacy`)
- [x] Two-factor authentication (2FA) status & setup toggle
- [x] Active sessions list & inspect
- [x] Sign out other sessions (with confirmation dialog)
- [x] Connected devices list
- [x] Login history ledger
- [x] Session expiration timeout selector (1h, 12h, 24h, 7d, 30d, Never)
- [x] Data retention policy (7 days, 30 days, 90 days, 1 year, Forever)
- [x] Conversation history deletion (destructive, confirmation dialog)
- [x] Project data export (JSON / Markdown archive download)
- [x] Provider data-sharing preferences
- [x] Secrets and credential management (masked view, Replace, Remove)
- [x] Permission management (file access, network access, shell commands)
- [x] Tool execution approvals policy (Strict / Prompt per category / Permissive)
- [x] Local data storage preference (IndexedDB, LocalStorage, Memory-only)
- [x] Provider disclosure feature: Pre-flight notice showing recipient AI provider before sensitive prompt/files are sent
- [x] Toggle: Require explicit operator approval before sending sensitive prompts
- [x] Reset privacy section to defaults button

## Section 7: Notifications (`/settings/notifications`)
- [x] Notification channels: Desktop browser notifications toggle & permission request
- [x] Notification channels: Email notifications toggle
- [x] Sound alert toggle
- [x] Sound volume slider
- [x] Notification frequency / Digest mode (Instant, Hourly digest, Daily summary)
- [x] Event triggers:
  - [x] Workflow completed toggle
  - [x] Workflow failed toggle
  - [x] Approval required toggle
  - [x] Provider disconnected toggle
  - [x] Project updates toggle
  - [x] Task reminders toggle
  - [x] Background task completed toggle
- [x] Test notification button
- [x] Reset notifications section to defaults button

## Section 8: Projects & Workspace (`/settings/workspace`)
- [x] Default project selector
- [x] Workspace naming preferences
- [x] Default task priority (Low, Normal, High, Urgent)
- [x] Project templates management (Default Coding, Research, Multi-Agent Debate)
- [x] Default workspace root directory
- [x] File storage preferences (Local project directory vs Browser sandbox)
- [x] Context retention window
- [x] Archived projects list & restore
- [x] Project export (Download full workspace snapshot as JSON/ZIP)
- [x] Workspace members and role permissions (Operator, Contributor, Read-only)
- [x] Reset workspace section to defaults button

## Section 9: Memory & Context (`/settings/memory`)
- [x] Enable / disable persistent memory toggle
- [x] Stored memories list (searchable, editable, deletable)
- [x] Add new custom memory / note button
- [x] Clear project context button (with confirmation dialog)
- [x] Manage conversation history retention limit
- [x] Provider memory disclosure: choose what memory items are shared with AI providers
- [x] Project-specific context isolated toggle
- [x] Context size limit slider (2,000 to 32,000 tokens)
- [x] Context retention policy selector (Session-only, Project-lifetime, Indefinite)
- [x] Reset memory section to defaults button

## Section 10: Developer Settings (`/settings/developer`)
- [x] API keys & credentials: masked display with Replace and Remove actions only
- [x] Developer API access toggle & local token generation
- [x] Local server status indicator (Jarvis / Backend status, port, health check)
- [x] Ollama configuration (host URL, detected models, health check button)
- [x] Local model management (list installed models, pull model prompt)
- [x] Debug mode toggle
- [x] Diagnostic reports generator
- [x] Export system logs button (downloads runtime logs as text file)
- [x] Request logs table (timestamp, endpoint, model, status, latency)
- [x] Webhooks management (URL, secret, trigger events)
- [x] Environment information card (OS, Architecture, Browser, Runtime version)
- [x] Feature flags toggles (Experimental multi-model debate, Canvas preview, Fast streaming)
- [x] Reset developer section to defaults button

## Section 11: Usage, Limits & Billing (`/settings/usage`)
- [x] Current plan card (Koda Community / Open-Source Free)
- [x] Honest data guarantee: display real usage or "Not available / Zero usage" (no fabricated numbers)
- [x] Usage by provider breakdown table
- [x] Total requests counter
- [x] Token usage metrics (only showing real session data or "Not available")
- [x] Estimated spend card ($0.00 - Local / BYOA zero platform fee)
- [x] Workflow execution count
- [x] Rate limits and quotas card
- [x] Budget warning alerts threshold slider
- [x] Billing history ledger (empty state: "No billing charges on free tier")
- [x] Upgrade / plan comparison modal link
- [x] Payment methods management (empty state: "No payment method required")
- [x] Reset usage section to defaults button

## Section 12: Help, About & Support (`/settings/help`)
- [x] Koda version display (`Koda Autonomous OS v2.1.0-genesis`)
- [x] Release notes modal / viewer
- [x] What's new highlights
- [x] Official documentation links
- [x] Help Centre / FAQ link
- [x] Contact support button (mailto or issue tracker)
- [x] Report a bug button
- [x] Send feedback dialog
- [x] Terms of Service link (`/terms.html`)
- [x] Privacy Policy link (`/privacy.html`)
- [x] Open-source licenses viewer (`/licenses.html`)
- [x] Check for updates button with live check simulation
