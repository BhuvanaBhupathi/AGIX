# AGIX — The Creative Workspace for Brand Designers

<div align="center">
  <img width="100%" alt="AGIX — The Creative Workspace for Brand Designers" src="./img/agix-banner.jpg" />
  <p><strong>An AI-assisted creative decision-making workspace for brand designers to gather references, analyze visual systems, compare brand directions, preview mockups, and collect client review feedback before moving into Figma.</strong></p>
</div>

> **Project Maturity Status — Active Studio Prototype (Pre-Production):** AGIX is a functional multi-service creative workspace with verified UI workflows, TypeScript/Python color & intelligence unit tests, Phase 1 tenant-ownership/Supabase Auth & Go JWT hardening (`AG-006`, `AG-007`, `AG-009`, `AG-010`), and a deployed Supabase Postgres schema. However, **it is not yet production-ready**: Next.js API routes still read/write local Prisma SQLite instead of Supabase PostgreSQL (`AG-008`, `AG-011`), Go/Rust unit suites (`go test ./...`, `cargo test`) and interactive OAuth/API integration tests (`AG-012`) still require CI/browser execution, and `eslint` is not yet configured for `npm run lint` (`AG-016`) — see [`AUDIT_TRACKER.md`](./AUDIT_TRACKER.md).

---

## Overview

**AGIX** is not a replacement for Figma. It is the workspace that exists **before Figma** — uniting inspiration discovery, color & typographic experimentation, visual direction comparison, real-world mockup previews, and structured review workflows inside one design-driven interface.

Instead of scattering brand decisions across moodboard pins, isolated color pickers, slide decks, and email threads, AGIX brings those early-stage creative workflows into a single workspace built on persistent client state and modular backend services.

<img width="807" height="98" alt="AGIX Brand Systems Bar" src="https://github.com/user-attachments/assets/48f02c01-7dff-446e-bb8d-dfb5328564e8" />

---

## Architecture & Implementation Scope

Before deploying or extending AGIX, keep the distinction between implemented modules, hybrid fallbacks, and open hardening work clear:

| Layer | What Is Implemented Today | Known Limitations / Open Work |
| :--- | :--- | :--- |
| **Frontend UI (`src/app/(app)/*`)** | 15+ interactive studio routes (Projects, Creative Lab, Color Lab HSV Wheel & Combos, Explore, Library, Clients, Brand Brain, Ask Your Board, Direction Clash, Evolution Timeline, 8-mockup Brand in the Wild, Brand Coherence, Client Approval UI). | End-to-end Playwright/browser automation and ESLint (`npm run lint`) are not yet configured. |
| **AI Intelligence (`src/lib/intelligence/ai-engine.ts` & `/api/ai/*`)** | Server routes `/api/ai/board` & `/api/ai/regenerate-image` connect to Google Gemini (`gemini-3.5-flash-lite` via `GEMINI_API_KEY`) with `k=5` sliding context and deterministic TypeScript heuristic fallbacks (`ai-engine.ts`). | Without external API keys, chat analysis & Next.js Visual DNA/Reference Intelligence pages run deterministic client heuristics rather than neural vision embeddings. |
| **Image Generation (`/api/ai/regenerate-image`)** | Tiered best-effort pipeline: (1) APIMart Nano Banana (`APIMART_API_KEY`), (2) Native Google Gemini image models when billed quota exists, (3) Gemini art direction + anonymous AI Horde public GPU queue (`image/webp`), (4) Canvas palette re-grade / vector fallback. | Google AI Free Tier sets `limit: 0` (`429`) on native image models (`gemini-2.5-flash-image`); public AI Horde latency varies with volunteer GPU queues; paid output quality requires `APIMART_API_KEY` or billed Google quota. |
| **Python AI Engine (`services/ai_engine/`)** | Standalone FastAPI microservice & CLI with real Pillow K-Means pixel quantization (`dna_extractor.py`), weighted `30/25/25/20` audit (`coherence_analyzer.py`), calibrated APCA-W3 `0.0.98G-4g` (`color_quantizer.py`), and ReAct agent (`chatbot_agent.py`, optional PyTorch/HuggingFace GPU loader). | Runs as a separate optional Python service (`uvicorn`, port `8000`); Next.js frontend currently invokes TypeScript + Next API routes rather than proxying to FastAPI. |
| **Database & Persistence** | 10-table PostgreSQL schema with RLS + `brand-assets` storage bucket deployed to Supabase (`supabase/migrations/20261210000001_init_agix_schema.sql`), SSR helpers (`src/lib/supabase/*`), and Prisma `ownerId` + fail-closed `401`/`403` API tenant isolation (`src/lib/api-auth.ts`, `AG-009`). | **Backend mismatch (`AG-008`, `AG-011`)**: Prisma (`prisma/schema.prisma`) and Next.js `/api/*` CRUD routes still read/write local SQLite (`file:./dev.db`) and client `localStorage` sync rather than executing directly against Supabase PostgreSQL and Storage buckets. |
| **Authentication (`/auth`)** | Supabase SSR Auth (`/auth`, `/auth/callback`, `src/lib/supabase/proxy.ts`, `src/lib/auth-context.tsx`) with Email/Password Sign In & Sign Up, Magic Link, Google OAuth PKCE callback, `getClaims()` middleware route redirects, and fail-closed `(app)/layout.tsx` guard (`AG-010`). | **E2E verification pending (`AG-010-E2E`)**: Mock preview fallback (`agix_auth`) has been removed; live Google OAuth and email verification flows require interactive browser testing against configured Supabase Auth providers. |
| **Go Collaboration & Rust Core** | Go WebSocket server (`services/collab_server`) with JWT/review-token auth middleware (`401`/`403`), IP rate limiting (`120 req/min`), `64KB` body caps, claim-bound `ProjectID` routing (`AG-006`, `AG-007`), and Rust OKLCH/APCA crate (`crates/color_core`) with unit tests written. | **Toolchain/CI pending (`AG-012`)**: Go and Rust toolchains are not installed in the current local Windows environment, so `go test ./...` and `cargo test` have not yet been executed. |

---

## 10 Core Creative Intelligence Systems

### 01 · Visual DNA Engine (`/visual-dna`)
Analyzes active project references, palettes, and type tokens to summarize visual direction:
- **Client Telemetry (`src/lib/intelligence/ai-engine.ts`)**: Aggregates canvas colors, palettes, and typography specimens to produce structured archetype, shape, grid, and mood reports.
- **Python CV Pipeline (`services/ai_engine/dna_extractor.py`)**: Decodes local/data-URI/HTTP image bytes with Pillow + K-Means color quantization (`VisionPipeline`), separating measured pixel telemetry from derived style interpretations.

### 02 · Ask Your Board (`/ask-board`)
A project-grounded conversational assistant supporting multimodal context and palette/image workflows:
- **Live Gemini & Agent Modes**: Calls `POST /api/ai/board` using `GEMINI_API_KEY` (`gemini-3.5-flash-lite`) with switcher presets (`Nebula 4.0e`, `Falcon ReAct Agent` with `k=5` turn sliding window & step-by-step CoT trace format, `Nebula Vision`, `Nebula Rapid`), falling back deterministically to `queryBoard()` offline.
- **Uploaded Image → Present & Best Color Combinations**: Extracts dominant colors via offscreen canvas on upload/drag-and-drop and returns **Present Color Combination** + **4 Best Color Combinations** with WCAG 2.2 contrast ratios, click-to-copy `#HEX`, **Apply Palette**, and **Save to Library**.
- **Best-Effort Visual Generation & Regeneration (`POST /api/ai/regenerate-image`)**: Supports **`Create Image`**, **`Regen Pic`**, and **`Regenerate`** actions with dynamic `"change different color combinations"` palette shifting, `.webp`/`.png`/`.jpg`/`.svg` download, and Original/Regenerated comparison (output engine depends on configured keys/quotas: APIMart Nano Banana -> Google Gemini Image -> AI Horde community GPU queue -> offline re-grade/SVG fallback).
- **Interactive Composer Controls**: Supports **Files** (`.txt`, `.md`, `.json`, `.csv`, `.svg`, `.pdf`), **Images**, **Reasoning** toggle, **Create Image** toggle, browser Web Speech dictation (**Mic**), and follow-up prompts.

### 03 · Direction Clash (`/direction-clash`)
Side-by-side comparison of active project baselines and competing design directions:
- **Live Workspace Integration**: Connects to active projects via `ProjectSelectorHeader` and `compareDirections()`, comparing typography pairings, WCAG luminance contrast ratios, audience fit, positioning fit, conflicts, and tactical recommendations.
- **Winner Persistence & Export**: Clicking *Select Winner* calls `applyPaletteToProject()` and saves selection to client storage (`safeStorage`), with JSON comparison export and link copy.

### 04 · Brand Coherence Engine (`/brand-coherence`)
Audits color harmony, typographic pairing tension, imagery density, and positioning alignment for either your active workspace project or any public website URL:
- **Live Website Brand Auditor (`POST /api/ai/analyze-website`)**: Fetches the entered URL server-side (SSRF-guarded, IPv4-first DNS, authenticated session required) along with linked CSS stylesheets to extract live HEX/RGB/HSL/theme-color palettes, webfont families, hero copy, image/alt-text telemetry, and palette divergence checks, with one-click `#HEX` copy and *Apply Colors to Project*.
- **Aligned Weighted Formula**: Computes a 0–100 score using weighted criteria (**30% Color Harmony · 25% Typography Rhythm · 25% Imagery Consistency · 20% Positioning Alignment**) identically across TypeScript (`runBrandCoherenceCheck`, `analyzeWebsiteHtml`) and Python (`audit_brand_coherence`).
- **Actionable Conflicts**: Surfaces contrast warnings, font-pairing conflicts, and impact-ranked remediation suggestions.

### 05 · Reference Intelligence (`/reference-intelligence`)
Inspects saved Library and canvas reference items alongside project brand alignment, surfacing extracted color tags, typographic pairing cues, and one-click canvas actions *(currently template/metadata-driven heuristics in the Next.js UI)*.

### 06 · Creative Evolution Timeline (`/evolution-timeline`)
Per-project milestone timeline tracking creative direction iterations:
- **Checkpoints**: Combines project baseline milestones, published client-review snapshots (`directionVersions` linked via `clientReviews`), and custom user-captured studio snapshots (`Capture Snapshot` persisted in client storage).
- **Restore**: Clicking *Restore Checkpoint to Project* reapplies the checkpoint palette back onto the active workspace project.

### 07 · Brand in the Wild (`/brand-in-the-wild`)
Interactive preview suite rendering **8 customizable brand mockups** driven by the active project's palette, monogram, and typography (all 8 grid or single-context filter, plus **Warm Sand / Obsidian** toggles, CSS token export, and inline headline/narrative/CTA/accent overrides):
1. **Website Landing Page**
2. **Mobile Application** (`iOS / Android` frame)
3. **Luxury Business Cards** (front & back tactile spread)
4. **Product Packaging** (bottle & carton pedestal)
5. **Social Media Posts** (`1:1` post & `9:16` story)
6. **Exhibition Posters** (architectural coordinate grid)
7. **Presentation Slides** (`16:9` keynote layout)
8. **Corporate Stationery** (A4 letterhead & envelope)

### 08 · Creative Alternatives (`/creative-alternatives`)
Generates non-destructive stylistic direction presets (*More Minimal*, *More Luxurious*, *More Experimental*, *Warmer*, *More Futuristic*, *More Editorial*, *More Professional*, or custom prompt) using deterministic palette/type heuristics with one-click Library saving.

### 09 · Creative Brief to Blueprint (`/brand-brain`)
Parses raw brief text/notes into an editable 12-section strategic brand blueprint (Mission through Deliverables Checklist) with client vs interpretation badges and sync-to-project actions.

### 10 · Client Direction Approval (`/client-approval`)
Review portal UI (`/client/[token]/review`), share link controls, pinned comment threads, and approval records backed by fail-closed Prisma SQLite routes (`/api/reviews`, `/api/reviews/[token]`) and client context *(ownership, token expiry/`VIEW` boundary checks, and Go JWT/project-claim hardening implemented in `AG-006`–`AG-007`, `AG-009`; Supabase PostgreSQL API migration `AG-008` and live integration tests `AG-012` remain open)*.

---

## Additional Studio Modules

- **Creative Lab & Typography (`/creative-lab`)**: Specimen explorer backed by `/api/fonts` with category/language filters, custom preview text/size, glyph table, and CSS/SwiftUI/UIKit/Figma export snippets.
- **Color Lab (`/color-lab`)**:
  - **HSV Color Wheel & Outer Brightness Ring (`CanvaColorWheel.tsx`)**: Pointer-interactive HSV disc with synchronized `#HEX` output, 6 harmony modes (`Complementary`, `Monochromatic`, `Analogous`, `Triadic`, `Tetradic`, `Custom`), and a post-selection **"Your custom palette is ready" Color Combinations & Shades Sheet** (7-step tint-to-shade matrix rows, Balanced Neutral Companion scale, 4 UI pairing cards, and Library saving).
  - **OKLCH Spectral Lab (`OklchColorLab.tsx`)**: Generates 11-stop scales (`50`–`950`) with APCA contrast badges. *(Official APCA-W3 `0.0.98G-4g` validation vectors are covered in Python `services/ai_engine/color_quantizer.py` & `tests/test_ai_engine.py`.)*
- **Reference Discovery (`/explore`)**: Visual inspiration browser with curated imagery and optional `NEXT_PUBLIC_PIXABAY_API_KEY` search, plus Library and Project Canvas saving.
- **Projects, Library, Clients & Settings (`/projects`, `/project/[id]`, `/library`, `/clients`, `/settings`)**: Full studio workspace management powered by `ProjectsProvider` with local browser persistence (`localStorage`) + SQLite API routes.

---

## Typography & Design Identity

| Role | Font Family | Source | Usage |
| :--- | :--- | :--- | :--- |
| **Display & Body** | **Satoshi** | Fontshare (ITF) | Primary UI headings and body typography (`-0.025em` tracking). |
| **Editorial & Monograms** | **Instrument Serif** | Google Fonts | Brand monograms, editorial headers, and showcase accents. |
| **Technical & Metadata** | **JetBrains Mono** | Google Fonts | Status pills, `#HEX` swatches, contrast badges, and architectural specs. |

- **Dual Theme**: Obsidian Dark (`#08090E`) and Crisp Minimal Light (`#FBFBFA`) with persistent theme switching.

---

## Navigation Architecture

```text
WORKSPACE
├── Home                     (/home)
├── Projects                 (/projects)
├── Creative Lab             (/creative-lab)
├── Color Lab                (/color-lab)
├── Explore                  (/explore)
├── Library                  (/library)
├── Clients                  (/clients)
└── Brand Brain              (/brand-brain)

INTELLIGENCE
├── Visual DNA               (/visual-dna)
├── Ask Your Board           (/ask-board)
├── Reference Intelligence   (/reference-intelligence)
└── Brand Coherence          (/brand-coherence)

CREATIVE DECISIONS
├── Direction Clash          (/direction-clash)
├── Creative Alternatives    (/creative-alternatives)
└── Evolution Timeline       (/evolution-timeline)

DELIVERY
├── Brand in the Wild        (/brand-in-the-wild)
└── Client Approval          (/client-approval)

SETTINGS                     (/settings)
```

---

## Tech Stack

- **Web App**: Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS 3.4, Lucide React
- **Local & Cloud Data**: Prisma 6 (SQLite default `file:./dev.db`) + Supabase (`@supabase/ssr`, `@supabase/supabase-js`, deployed PostgreSQL schema/RLS & Storage bucket) + optional Firebase client helpers
- **Python AI Engine (`services/ai_engine/`)**: Python 3.12+, FastAPI, NumPy, Pillow (optional PyTorch/Transformers/LangChain in GPU environments for `chatbot_agent.py`)
- **Auxiliary / Planned Services**: Go collaboration daemon (`services/collab_server/`) and Rust color crate (`crates/color_core/`)

---

## Getting Started & Terminal Commands

### 1. Clone and enter the workspace
```bash
git clone https://github.com/BhuvanaBhupathi/AGIX.git
cd AGIX # or cd demo-agix-main in this local checkout
```

### 2. Configure environment variables
Copy `.env.example` to `.env.local` (never commit `.env.local` to Git):
```bash
# macOS / Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```

Recommended variables in `.env.local`:
```env
# Supabase SSR / Postgres / Storage
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>

# Local Prisma SQLite database (default active API backend)
DATABASE_URL="file:./dev.db"

# Server-side Google Gemini AI (`/api/ai/board` & visual prompt direction)
GEMINI_API_KEY=<your-gemini-api-key>
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional paid APIMart Nano Banana endpoint (`gemini-2.5-flash-image-preview-official`)
APIMART_API_KEY=
# Optional AI Horde key (uses anonymous public key "0000000000" when omitted)
AI_HORDE_API_KEY=
```

### 3. Install dependencies & initialize local SQLite database
```bash
npm install
npx prisma generate
npx prisma db push
```

### 4. Run the Next.js web application
```bash
# Development server (http://localhost:3000)
npm run dev

# Production build & start
npm run build
npm run start
```

Quick smoke checks while `npm run dev` is running (PowerShell):
```powershell
curl.exe http://localhost:3000/api/health/supabase
curl.exe http://localhost:3000/ask-board
curl.exe http://localhost:3000/color-lab
curl.exe http://localhost:3000/direction-clash
curl.exe http://localhost:3000/evolution-timeline
curl.exe http://localhost:3000/brand-in-the-wild
```

### 5. Run the Python AI Engine (`services/ai_engine`)
```bash
# Headless CLI utilities
python -m services.ai_engine.cli harmony --hex "#727D8D" --type "Complementary"
python -m services.ai_engine.cli typography --headline "Satoshi" --body "Editorial Serif"
python -m services.ai_engine.cli a11y --colors "#191918" "#727D8D" "#EBEBE7"
python -m services.ai_engine.cli prompt --brand "Orblinn" --archetype "Luminous Minimal"

# Optional FastAPI server on port 8000
pip install -r services/ai_engine/requirements.txt
python -m uvicorn services.ai_engine.main:app --reload --port 8000
```

---

## Verification & Pre-Production Checklist

### Verified Locally in Current Workspace
- `npx tsc --noEmit` — passes with `0` TypeScript errors.
- `npm test` (`tsx --test tests/*.test.ts`) — `9` unit tests pass (color math, Visual DNA heuristics, `queryBoard`, `30/25/25/20` coherence check, live website HTML/CSS extraction `analyzeWebsiteHtml`, Direction Clash/Alternatives/Blueprint heuristics, runtime data mode, image color combination suggestions, strict tenant ownership `AG-009`) and `2` open `# TODO` placeholders (`AG-010-E2E`, `AG-012`).
- `python -m unittest discover -s services/ai_engine/tests -v` — `14` unit tests pass (APCA-W3 `0.0.98G-4g` polarity, Pillow + K-Means Visual DNA decoding, `30/25/25/20` coherence weights, typography, CVD accessibility, logo geometry, brand tone auditor, ReAct chatbot agent + sliding window memory).
- **HTTP Auth & Route Checks** — unauthenticated requests to `/home` & `/ask-board` redirect (`307` -> `/auth?redirectTo=...`), unauthenticated `/api/*` routes (including `POST /api/ai/analyze-website`) fail closed (`401`), and `GET /api/health/supabase` + `GET /icon.svg` return `200`.

### Remaining Pre-Production Requirements (`AUDIT_TRACKER.md`)
Before treating AGIX as production-ready, complete and runtime-verify:
- **Interactive Auth & E2E Verification (`AG-010-E2E`)**: Execute interactive browser end-to-end checks for Email Sign In/Sign Up, Magic Link, and Google OAuth flows against configured Supabase Auth providers.
- **Database Unification (`AG-008`, `AG-011`)**: Switch Next.js `/api/*` route handlers and Prisma schema from local SQLite (`file:./dev.db`) to Supabase PostgreSQL + verify live Postgres CRUD and `brand-assets` Storage RLS in `/api/health/supabase`.
- **Go & Rust Toolchain Verification (`AG-006`, `AG-007`, `AG-012`)**: Run `go test ./...` (verifying JWT auth, rate/body caps, and claim-bound project broadcasts in `services/collab_server`) and `cargo test` (`crates/color_core`) in CI or an environment with Go/Rust installed.
- **CI Tooling & Integration Tests (`AG-012`, `AG-016`)**: Install `eslint` + configure non-interactive `npm run lint`, and complete `/api/*` integration tests (`tests/ai-engine.test.ts`).

See [`AUDIT_TRACKER.md`](./AUDIT_TRACKER.md) for the complete item-by-item engineering log.

---

## License

Private repository created for brand designers and creative studios. All rights reserved.
