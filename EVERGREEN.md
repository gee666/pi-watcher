## Summary
- Watcher is a persistent, independent conversation for observing and steering a running main agent.
- Opening, closing, copying, and picking a model must not prompt or stop either agent.
- Public touchpoints: extension commands/events/UI, session metadata, tool registration, and Pi RPC.
- The child wraps exported package-manager implementation methods before extensions load.
- Main history is read-only input; steering requires human approval and is refused during compaction.
- Main risks are CLI/resource-loading drift, session identity, lifecycle races, and overlay focus.

## Intent
Give the human a side conversation without interrupting or duplicating the main agent's work.
One side session belongs to each main session; reopening and restarting preserve its history/model.
Observe the supplied main JSONL path and bounded live-tool previews, not source or verification work
unless explicitly requested. This is a prompt policy, not a sandbox. Never change main model defaults
or its status bar. Closing the panel leaves the side conversation running.

## Pi integration (public APIs)
`src/index.ts` registers `/watcher`, session/agent/tool/compaction handlers, and approved
`sendUserMessage(..., { deliverAs })`. It reads session ID/file/leaf, idle state, and project trust.
The overlay uses `ctx.ui.custom`, native dialogs, clipboard helpers, themes, and pi-tui components.
The child registers `live_main_tools`/`steer_main`, adds prompt sections in `before_agent_start`,
and persists its main-session link using `appendEntry`/session entries.
RPC supplies prompts, state/history/models, queue clearing, abort, extension dialogs, and settlement.
The package manifest exposes `src/index.ts`; credentials/settings/resources follow normal Pi loading.
The bridge imports `Type` from host-provided `typebox` (also a development dependency), not pi-ai.
Its tool parameters use plain JSON Schema supported by Pi's pi-schema validation.

## Internal Pi APIs
Internal/undocumented coupling is present: `runtime-child.mjs` calls exported CLI `main()` and
patches `DefaultPackageManager.prototype.resolve` and `resolveExtensionSources`, relying on the
resolved extension-resource shape (`enabled`, path, source metadata) before imports occur.
`runtime-args.ts` discovers npm package layouts (`dist/bundle/index.js`, `dist/index.js`, CLI entry).
There are no direct private Pi module imports or private Pi instance-field accesses in runtime code.
The `__PI_WATCHER_CHILD__` global and Node IPC protocol belong to Watcher, not Pi.
Standalone binaries alone cannot supply the importable child runtime.

## Weak points
Resource/CLI changes can break exclusions, inherited flags, or nested subagent launches.
Session replacement, reload, startup cancellation, approval, and child exit must release locks/listeners.
RPC message framing, event names, model persistence, and compaction delivery boundaries matter.
Inherited extensions can start work/processes; exclusion is essential and permissions remain inherited.
UI tests simulate terminal components; e2e does not drive an actual interactive PTY or clipboard.
An existing side session whose stored cwd was deleted cannot resume in RPC mode: Pi rejects it
without an interactive Continue/Fork choice. Watcher reports the startup error; it does not rewrite
session headers or silently fork history.

## Tests
`npm run test:evergreen` runs `npm test` (latest Pi dependencies, TypeScript check, unit/integration),
then `test/e2e/watcher.test.ts`. No lint script is configured.
Unit tests cover bounded live state, prompt identity/policy, CLI filtering, JSONL transport, and UI.
`runtime-integration.test.ts` uses real RPC children and an offline provider to protect prompt-free
startup, inheritance/exclusions, nested Pi launches, isolated models, resume, approval refusal,
session guards, locks, shutdown, and recovery. Busy reload is refused; RPC abort cancels
in-flight bridge calls before an idle reload succeeds. `extension.test.cjs` exercises command → overlay →
RPC → approval → main delivery, including compaction refusal and shutdown cancellation.
It also verifies that Watcher registers no keyboard shortcuts and that `/watcher` opens and reopens
the panel without prompting or losing the side conversation.
E2E launches `$EVERGREEN_PI_BIN` (or `pi` on PATH) with stdin ignored and uses
`$EVERGREEN_E2E_MODEL` (required) for real main/side model calls. It verifies reading actual main
history, live-tool access, unchanged main history, and exact side-history restoration after restart.
It copies configured auth/models into a temporary profile and selects it with `--agent-dir`;
credentials are never committed.
The child uses the latest modular npm Pi from devDependencies, even with a standalone global host.

## Relevant changelog topics
Watch extension loading/package-manager resources, CLI entry/layout/flags, trust and built-in MCP;
RPC framing/dialogs/settlement; session JSONL/resume/tools and model persistence; steering/compaction;
TUI key parsing, overlay focus/disposal, and clipboard support. Pi 1.5.0 removes published pi-ai
TypeBox exports while retaining loader compatibility. Its package refresh/retry, session-write,
deferred editor replacement, and compaction OAuth fixes require no Watcher-specific workaround.
Pi 1.5.1 refuses reload during responses/compaction and waits for tool abort/results before
runtime disposal; cancellation tests must not depend on a busy reload reaching session_shutdown.
Its RPC shutdown/cleanup, overlay disposal/blocked status, async-hook serialization, stable model
selection, and package-update result progress events require no Watcher runtime workaround:
Watcher patches resource resolution, not PackageManager.update or its progress events.
Pi 1.5.2 adds missing-cwd Continue/Fork/Cancel to interactive session selection. Watcher uses the
active `ctx.cwd`, main ID/file, and `session_start`, not the main header's stored cwd: Continue
retains the main identity; Fork gets a distinct side ID. Integration coverage checks a missing
main-header cwd and side restart without changing the main file. The child still uses
`--session-dir`/`--session-id`; copied `--session <file>` commands follow Pi's interactive choices.
Watcher does not call `/import` or implement session copying, so Pi's failed-import cleanup and
duplicate-file fixes need no workaround. Interactive missing-cwd dialogs are not PTY-tested.
Pi 1.6.0 emits startup extension events over RPC and avoids duplicate session_start/resource
handlers; Watcher already handles extension_error and keeps stderr separate from JSON framing.
Reload session_start refreshes the bridge context. Last-assistant text now ignores aborted/error-only
messages; Watcher uses the RPC result without reconstructing it. TUI render arrays are read-only:
Watcher iterates/slices child output and builds its own frame without mutating cached arrays.
Resource resolution and model selection need no workaround; Watcher preserves explicit side models
rather than depending on Pi's OpenAI/Azure/Codex default.
Pi 1.6.1 makes RPC/session large-line parsing linear without changing JSONL framing; Watcher's
reader already scans only new chunks. Editor repaint fixes need no workaround: Watcher uses its
own overlay editor, not `pasteToEditor`/`setEditorText`. Optional native-dialog `blockedKind` leaves
existing calls valid; RPC dialog requests do not carry it. Clipboard writes use Pi's helper and
inherit Wayland's explicit text/plain MIME type. Watcher does not use the removed cache-miss
notice settings accessors or manage Pi notice settings.
Pi 1.7.0 resolves `--agent-dir` into `PI_CODING_AGENT_DIR` before loading extensions. Watcher
inherits that environment instead of forwarding the flag or re-resolving its path in the child.
Pi's terminal resume command retains profiles and typed resource flags; it is separate from
Watcher's RPC session reopen. Invalid `models.json` diagnostics go to stderr, not RPC stdout.
Pi 1.8.0 changes the storage defaults of `SessionManager.open(path)` and adds `getCustomSessionDir()`.
Watcher does not call either API: it opens RPC side sessions with an explicit `--session-dir` and
`--session-id`. Same-tick Pi prompts can queue by `streamingBehavior`; the overlay still marks the
side turn busy before submitting and keeps competing input as a draft. Nonterminal pipe crashes
still use Watcher's existing child-exit cleanup; RPC stdin errors reject pending requests.
The overlay's picker and approval shortcuts use Pi's printable decoder for Kitty CSI-u and xterm
modifyOtherKeys, with the Kitty-only decoder on older Pi. UI tests exercise both encoded formats.
Pi 1.9.1 adds a `model` prompt section that follows model switches. Watcher adds a separate
section; the offline provider skips system patches when finding the latest user or tool message,
including when Pi appends a model patch after an approved tool result. Watcher uses Pi's model
registry rather than hard-coding Radius defaults or aliases. The framed/non-ASCII redraw fix is
upstream; the overlay still bounds the rendered transcript. Pi's stdio MCP shutdown bound (~2.5s)
fits within Watcher's 4s grace period on child stdin EOF; signal fallbacks remain unchanged.
Pi 1.10.0 makes `before_agent_start` prompt options reflect the selected model after a switch.
Watcher adds only its own section; offline integration checks both the hook and the provider prompt.
Pi RPC remains the source of truth for thinking levels, including sparse llama.cpp lists and Astra
without `off`. Integration covers clamping and resume; live E2E uses the host's effective thinking
level and reports the assistant stop reason or provider error if the side reply is empty.
Long-transcript and non-ASCII compositing improvements are upstream; Watcher still caps its overlay.
Tested against Pi 1.10.0.
