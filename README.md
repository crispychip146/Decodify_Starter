# Decodify: The Live Compiler

A 7-stage puzzle-platformer built on the **Decodify** starter (Phaser 3, TypeScript, Vite) for the **Decode December: Online Preliminary Hackathon**. You carry a **Runtime Patcher** that rewrites corrupted world hazards, encrypted walls, floors, and patrolling Bugs in real time.

> **Judge Shortcut:** Press **`U`** on **Level Select** to unlock all 7 campaign stages immediately. Press **`G`** on Level Select to launch an **AI Bug Report Chamber** (with instant offline presets).

## Quick Start

Requires **Node.js 22.12+ LTS**:

```bash
npm ci
npm run dev      # Start local dev server (and optional /llm proxy)
npm run check    # Full submission gate: identity, secret scan, validate, typecheck, 73 unit tests, build
```

*(On Windows PowerShell, use `npm.cmd ci`, `npm.cmd run dev`, and `npm.cmd run check` if scripts are blocked.)*

## Campaign Stages

| Stage | Name | Highlights |
| :--- | :--- | :--- |
| `1-1` | First Steps | Starter controls and normal platforming |
| `1-2` | The Toolkit | Starter jump pads (full-height launch) and moving platforms |
| `1-3` | Syntax Error | Teaches `SOLID`, `BOUNCE`, `PHASE`, checkpoints, and combined chains |
| `1-4` | Memory Corruption | Vertical relay, mid-air re-patching, and an optional 5-coin Secret Vault guarded by a Patrol Bug |
| `1-5` | The Firewall | 3-round Core Node encounter with pulsing energy tethers, a moving glitch beam you freeze into a bridge, Patrol Bug, and Firewall taunts |
| `1-6` | Refactor | 5-patch budget optimization puzzle with Copy/Paste (`C`), Undo refunds (`X`), Patrol Bug, and unstable TTL finale |
| `1-7` | Merge Conflict | Hot-patch TTL decay timers, linked dependency blocks (`link`), Patrol Bug, and Breakpoint Mode (`B`) |
| `Bonus` | Bug Report Chamber | Press `G` on Level Select for a `validateLevel()`-verified AI chamber (3 handcrafted offline presets) |

## Custom Mechanics & Runtime Patcher

Objects marked with **white corner brackets** are patchable. Each state is readable by both **color and geometric pattern**:

| Base Type | Default State | `1` SOLID (Cyan Grid) | `2` BOUNCE (Green Chevrons) | `3` PHASE (Amber Dashes) |
| :--- | :--- | :--- | :--- | :--- |
| **Hazard** (glitch cloud / beam) | Lethal | Walkable platform | Full-height launch pad | Incompatible |
| **Wall** (encrypted gate) | Solid | Restore solid | Incompatible | Intangible (pass through) |
| **Floor** (circuit plate) | Solid | Restore solid | Full-height launch pad | Intangible (drop through) |
| **Bug** (patrolling enemy) | Lethal patrol | Freezes into platform | Freezes into launch pad | Harmless while patrolling |

### Additional Systems
- **Breakpoint Mode (`B`):** Freezes moving beams, Patrol Bugs, enemies, and TTL decay timers while draining a rechargeable HUD `STACK [B]` meter.
- **Hot-Patch TTL & Linked Dependencies:** Late-stage blocks feature shrinking TTL countdown bars and linked partner blocks (`link`) that toggle distant gates with a visual dependency arc.
- **Checkpoints (`git commit`) & Death Rollback (`git reset --hard`):** Checkpoints commit your wallet, coin pickups, and active patch states; dying rolls back only uncommitted patches.
- **Undo (`X`), Copy/Paste (`C`), Diff View (`Tab`):** Undo reverts the last patch (with blocked-overlap protection and budget refunds), `C` copies/pastes block modes, and holding `Tab` shows `ORIG:<BASE>` diff outlines.
- **Polish, Audio & Build Report:** Auto-fading Live Compile Console, `?` (`> man decodify`) controls overlay, stack-trace death banners, reactive Web Audio synth music with 35% SFX ducking (`M` to mute), Personal-Best Shadow Ghost (`G`), Pause Assist toggles (**Reduced Flash**, **Extended Reach**, **High Contrast**, **CRT Scanlines**), and a Result Build Report with `GOLD/SILVER/BRONZE` ranks, unit-test achievements, generated commit messages, and a `RELEASE BUILD v1.0.0` ending.

## Controls

| Action | Key |
| :--- | :--- |
| Move / Jump / Drop-through | `A`/`D` or Arrows, `Space`/`W`/`Z`, `S`/`ArrowDown` |
| Select `SOLID` / `BOUNCE` / `PHASE` | `1` / `2` / `3` or `Q` (cycle) |
| Apply Patch | `E` |
| Undo Last Patch / Copy-Paste Mode | `X` / `C` |
| Hold Original-State Diff View | `Tab` |
| Toggle Breakpoint Mode (freeze world) | `B` |
| Contextual Hint / Controls Man-Page | `H` / `?` |
| Toggle PB Shadow Ghost / Audio Mute | `G` (in-game) / `M` |
| Restart / Pause / Live Physics Tuning | `R` / `Esc` or `P` / `~` |
| Unlock All Stages / AI Bug Chamber | `U` / `G` (on Level Select) |

## Optional AI Bonus Track (+15%) & Offline Fallback

All four AI features route through `src/ai/client.ts` with 3.5–4 s timeouts, `AbortController` cleanup on scene shutdown, strict output sanitization, and **100% deterministic offline fallbacks**:

1. **Dynamic Debugger NPC & Post-Death Toast** (`src/ai/debugger.ts` → `Npc.setLines()`): Adapts remarks to deaths, patches, and blocked attempts; falls back immediately to authored dialogue offline.
2. **AI Bug Report Chambers** (`src/ai/bugChamber.ts` → `askJson()` + `validateLevel()` + `registerLevel()`): Generates and schema-validates bonus chambers; falls back to 3 handcrafted chambers offline.
3. **Adaptive `H` Hints** (`requestAdaptiveHint`): Shows deterministic `chooseHint()` immediately, upgrading asynchronously after repeated deaths or blocked patches when online.
4. **Result-Screen PR Code Review** (`requestPrReview`): Shows an instant deterministic `PR Review [OFFLINE]` summary, upgrading to `PR Review [AI]` when online.

To test live AI locally, copy `.env.example` to `.env.local` (never committed) and point `FREELLMAPI_URL` to FreeLLMAPI or any OpenAI-compatible `/v1` gateway. When no server or `.env.local` is present, gameplay, hints, chambers, and builds run smoothly offline with zero console errors.

## Testing & Architecture

- **73 Vitest unit tests across 13 files** in `tests/unit/` covering patch transitions, targeting boundaries, multi-tile alignment, checkpoint commit/rollback, BreakpointMeter, Ghost interpolation, level/link/TTL/tile-clearance validation, achievements, and AI offline/timeout safety.
- **GitHub Pages CI/CD:** `.github/workflows/deploy.yml` runs `npm run check` on push to `main` and automatically publishes `dist/` to GitHub Pages.

## Asset & Audio Credits

- **Visuals:** All compiler blocks, brackets, energy tethers, checkpoints, core nodes, particles, and UI are procedurally rendered at runtime via Phaser Graphics/Canvas, alongside the starter kit's bundled pixel sprites (`public/assets/`).
- **Audio:** All SFX and reactive synth music are synthesized at runtime via the Web Audio API (`src/core/sfx.ts`) — zero external audio files.
- **Engine & Starter:** Built on `Forkship/Decodify_Starter` and Phaser 3 (MIT License, see `public/licenses/Phaser-MIT.md`).
