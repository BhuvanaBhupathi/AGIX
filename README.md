# AGIX — The Creative Workspace for Brand Designers

<div align="center">
  <img width="100%" alt="AGIX — The Creative Workspace for Brand Designers" src="./img/agix-banner.jpg" />
  <p><strong>A unified, AI-powered creative decision-making platform for brand designers to research, explore, organize, experiment, develop brand directions, and receive client approvals.</strong></p>
</div>

## Overview

**AGIX** is not a replacement for Figma. It is the intelligent workspace that exists **before Figma** — where brand designers gather raw inspiration, extract visual DNA, query project context, battle-test competing directions, verify brand coherence, preview designs across tangible real-world mockups, and secure client sign-off.

Branding projects traditionally scatter creative decisions across dozens of disconnected tools: Pinterest boards, font foundries, color generators, client emails, messaging threads, and slide decks. AGIX unifies this entire creative decision lifecycle into a single, cohesive, design-driven operating system.

Agix connects that entire creative decision-making process into one workspace.
<img width="807" height="98" alt="WhatsApp Image 2026-09-13 at 1 03 17 AM" src="https://github.com/user-attachments/assets/48f02c01-7dff-446e-bb8d-dfb5328564e8" />
## 10 Core Creative Intelligence Systems

### 01 · Visual DNA Engine (`/visual-dna`)
An AI-powered visual intelligence system that analyzes multiple project references collectively.
- **Computer Vision Extraction**: Extracts observed dominant and secondary color percentages, typography rhythms, shape languages (sharp geometric vs soft organic), composition grids, visual hierarchy, and mood dynamics.
- **Explainable Grounding**: Explicitly distinguishes mathematically observed image telemetry from AI-generated creative interpretations.
- **Direction Export**: Allows designers to save generated DNA as reusable creative tokens or export them directly to the spatial canvas.

### 02 · Ask Your Board (`/ask-board`)
A multimodal conversational AI studio assistant connected directly to the active brand project, powered by **Google Gemini (`gemini-3.5-flash-lite`)**, a **`Falcon ReAct Agent` (`k=5` sliding memory window)**, and local deterministic fallbacks.
- **Model & Agent Switcher**: Switch between `Nebula 4.0e` (Multimodal), `Falcon ReAct Agent` (Zero-Shot ReAct step-by-step CoT + 5-turn conversational memory inspired by LangChain), `Nebula Vision`, and `Nebula Rapid`.
- **Pic Swatch Scan → Present & Best Color Combinations**: Upload or drag-and-drop pictures to extract the **Present Color Combination** (dominant `#HEX`, mood, percentages, roles) alongside **4 Best Color Combinations** (`Complementary Pop`, `Seamless Analogous`, `Split-Complementary`, and `<Project> Brand Bridge`) with WCAG contrast grades (`AAA`/`AA`), click-to-copy `#HEX`, **Apply Palette**, and **Save to Library**.
- **Photorealistic Visual Generation & Regeneration**: Toggle **`Create Image`** or click **`Regen Pic`** / **`Regenerate Now`** to generate clear `image/webp` raster visuals or re-imagine uploaded pics:
  - **Tier 1A — APIMart Nano Banana Official**: Routes through `https://api.apimart.ai/v1/images/generations` (`gemini-2.5-flash-image-preview-official`) when `APIMART_API_KEY` is configured.
  - **Tier 1B — Native Google Gemini Image**: Automatically engages `gemini-2.5-flash-image` / `gemini-3.1-flash-image` when billed Gemini image quota is active.
  - **Tier 2 — Gemini Vision Art Director + AI Horde Diffusion GPUs**: Always-on zero-cost pipeline using Gemini to art-direct realistic studio prompts (with dynamic `"change different color combinations"` palette shifting) and render watermark-free `.webp` visuals.
- **Full Interactive Toolbar**: Supports **Files** upload (`.txt`, `.md`, `.json`, `.csv`, `.svg`, `.pdf`), **Images** upload/drag-and-drop, **Reasoning** trace toggle, **Create Image** mode, **Voice Dictation (`Mic`)**, and clickable follow-up prompts.

### 03 · Direction Clash (`/direction-clash`)
A visual comparison environment connected to live project workspaces via `ProjectSelectorHeader` and `compareDirections()`:
- **Side-by-Side Gallery & Brand Matrix**: Compares active baseline and competing directions across color palettes, typography pairings, WCAG contrast ratios, audience fit, and positioning fit.
- **AI Verdict & Conflicts**: Displays strategic recommendations, shared strengths, divergent tensions, detected conflicts, and tactical next steps.
- **Project Persistence & Export**: Clicking *Select Winner* applies the palette to the active project and persists selection, with one-click JSON export (*Export Comparison JSON*) and review link sharing.

### 04 · Brand Coherence Engine (`/brand-coherence`)
An intelligent brand consistency and alignment checker.
- **Explainable Scoring**: Calculates an overall 0–100% coherence score and letter grade based on transparent formulas (Color Harmony 30%, Typography Rhythm 25%, Imagery Consistency 25%, Positioning Alignment 20%).
- **Conflict Identification**: Detects chromatic clashes, typography hierarchy mismatches, and positioning misalignments.
- **Actionable Remediation**: Provides concrete design suggestions ranked by impact (High Impact, Medium Impact, Quick Polish).

### 05 · Reference Intelligence (`/reference-intelligence`)
Deep computer vision breakdown for individual saved references.
- **Dual Perspective**: Clearly separates objectively measured data (dominant palette percentages, aspect ratio, texture density) from AI creative recommendations (design style, mood tags, possible applications).
- **Designer Actions**: One-click actions to *Extract Color Palette*, *Add Reference to Canvas*, and *Synthesize into Visual DNA*.

### 06 · Creative Evolution Timeline (`/evolution-timeline`)
A per-project version history and snapshot recovery workspace:
- **Project Checkpoints**: Displays baseline milestones, published client-review snapshots (`directionVersions`), and custom captured studio snapshots.
- **Capture & Inspect**: Capture live checkpoints (`Capture Snapshot`) with palette swatches, font specimens, and rationale notes.
- **Checkpoint Restore**: One-click *Restore Checkpoint to Project* applies any saved palette checkpoint cleanly back into the active project.

### 07 · Brand in the Wild (`/brand-in-the-wild`)
An interactive project-driven brand preview suite rendering **all 8 documented physical and digital touchpoints** (`All 8 Mockups` grid or single-context filter):
1. **Website Landing Page**: Hero navbar, brand monogram, editable headline, narrative, CTA, and feature cards.
2. **Mobile Application**: iOS/Android frame with status bar, brand hero card, live metrics, and bottom navigation.
3. **Luxury Business Cards**: Front and back tactile card spread with monogram and studio contact specs.
4. **Product Packaging**: Minimal glass bottle and embossed carton packaging on studio pedestal.
5. **Social Media Posts**: Square (`1:1`) Instagram and Vertical (`9:16`) Story formats with high-contrast typography.
6. **Exhibition Posters**: Large-format typographic architectural poster with coordinate markings.
7. **Presentation Slides**: `16:9` executive pitch deck slide with key metrics and swatch strip.
8. **Corporate Stationery**: A4 letterhead with brand header, monogram, and matching envelope.
- **Real-Time Customization**: Live inline editors for Headline copy, Narrative copy, CTA text, Accent color override, **Warm Sand / Obsidian** surface toggles, and CSS token export (*Copy Tokens*).

### 08 · Creative Alternatives (`/creative-alternatives`)
An AI-powered stylistic exploration engine that generates distinct creative variations without overwriting original assets.
- **Preset Shifts**: *More Minimal*, *More Luxurious*, *More Experimental*, *Warmer*, *More Futuristic*, *More Editorial*, *More Professional*, or *Custom Prompt*.
- **Non-Destructive**: Compare alternatives side-by-side, save favorites to the library, or apply directly to project canvas objects.

### 09 · Creative Brief to Blueprint (`/brand-brain`)
Transforms unstructured client documents, interview transcripts, and raw notes into an architectural 12-section brand blueprint:
1. Brand Overview & Mission
2. Business Objectives & Key KPIs
3. Target Audience & Psychographics
4. Strategic Brand Positioning
5. Brand Personality & Tone of Voice
6. Core Brand Keywords
7. Competitive Landscape & White Space
8. Visual Preferences & Design Philosophy
9. Color Direction
10. Typography Direction
11. Creative Constraints & Guardrails
12. Project Deliverables Checklist
- **Provenance Badging**: Clearly labels verbatim client statements vs AI strategic interpretations.
- **Project Conversion**: In-place section editing with instant *"Sync to Project"* and *"Convert to New Project"* actions.

### 10 · Client Direction Approval (`/client-approval`)
A dedicated client presentation and sign-off portal.
- **Token-Gated Sharing**: Generate controlled, read-only review links (`/client/[token]/review`) with granular permissions.
- **Client Experience**: Clients view creative directions, compare concepts, review typography/palettes, and leave pinned comments.
- **Designer Command Center**: Monitor approval statuses (*Pending*, *In Review*, *Revisions Requested*, *Approved*), track feedback threads, review audit logs, and record verified digital signatures.

---

## Typography & Design Identity

AGIX is crafted with a bespoke typography system inspired by high-end design studios:

| Role | Font Family | Source | Characteristics |
| :--- | :--- | :--- | :--- |
| **Display & Body** | **Satoshi** | Indian Type Foundry (Fontshare) | Geometric grotesque with modern proportions, tight letter-spacing (`-0.025em`), and high aesthetic punch. Eliminates generic system/LLM fallback fonts. |
| **Editorial & Monograms** | **Instrument Serif** | Google Fonts (by Instrument NY) | High-contrast, elegant editorial serif used for monograms, classical titles, and archival accents. |
| **Technical & Metadata** | **JetBrains Mono** | Google Fonts | Crisp monospace font used for badges (`IN PROGRESS`, `IN REVIEW`), hex codes, coordinates, and specs. |

### Color & Ambience
- **Obsidian Dark Mode**: Deep black/charcoal backgrounds (`#08090E`), subtle violet/purple accents (`#8B5CF6`, `#A855F7`), electric cyan highlights (`#38BDF8`), and soft celestial star-point ambient lighting.
- **Crisp Minimal Light Mode**: Warm paper background (`#FBFBFA`), crisp ink typography (`#191918`), and refined borders.
- **Seamless Switching**: Persistent theme preference with zero-flicker client initialization.

---

## Navigation Architecture

```
WORKSPACE
├── Home                     (/home)
├── Projects                 (/projects)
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

- **Framework**: [Next.js 15](https://nextjs.org/) (App Router)
- **UI Library**: [React 19](https://react.dev/)
- **Language**: [TypeScript 5](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS 3.4](https://tailwindcss.com/)
- **Database / Backend**: [Supabase](https://supabase.com/) (PostgreSQL 17, SSR Auth, Row-Level Security, Storage) + Prisma 6 (SQLite local fallback) + Firebase (optional)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Web Fonts**: Fontshare (Satoshi) & Google Fonts (Instrument Serif, JetBrains Mono, Playfair Display)

---

## Getting Started & Terminal Commands

### 1. Navigate to the workspace
```bash
git clone https://github.com/BhuvanaBhupathi/AGIX.git
cd AGIX # or cd demo-agix-main if working in this local checkout
```

### 2. Configure environment variables
Copy `.env.example` to `.env.local` and add your Supabase project URL and publishable key (and optional keys if needed):
```bash
# macOS / Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```

Key Supabase & AI variables in `.env.local`:
```env
# Supabase PostgreSQL + Auth + Storage
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
DATABASE_URL="file:./dev.db"

# Server-side Gemini AI Co-Pilot (`/api/ai/board` & art direction)
GEMINI_API_KEY=<your-gemini-api-key>
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional: APIMart Nano Banana Official (`gemini-2.5-flash-image-preview-official`)
APIMART_API_KEY=
# Optional: AI Horde GPU cluster key (uses anonymous "0000000000" if omitted)
AI_HORDE_API_KEY=
```

### 3. Install dependencies & initialize local database fallback
```bash
npm install
npx prisma generate
npx prisma db push
```

### 4. Run the Next.js web application & test suite
```bash
# Development server (http://localhost:3000)
npm run dev

# TypeScript check & Node intelligence test suite
npx tsc --noEmit
npm test

# Production build & server
npm run build
npm run start
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

Verify live endpoints (while `npm run dev` is running):
```bash
# Windows PowerShell
curl.exe http://localhost:3000/api/health/supabase
curl.exe http://localhost:3000/ask-board
curl.exe http://localhost:3000/direction-clash
curl.exe http://localhost:3000/evolution-timeline
curl.exe http://localhost:3000/brand-in-the-wild

# macOS / Linux / Git Bash
curl http://localhost:3000/api/health/supabase
```

### 5. Run the Python AI Engine (`services/ai_engine`)
Run headless creative intelligence tools & automated Python unit tests directly with Python 3.12+:
```bash
# Run Python AI Engine unit tests (K-Means Visual DNA, APCA-W3, Coherence 30/25/25/20, ReAct Agent)
python -m unittest discover -s services/ai_engine/tests -v

# Harmonic Color Wheel calculation
python -m services.ai_engine.cli harmony --hex "#727D8D" --type "Complementary"

# Typographic pairing tension and modular type scale
python -m services.ai_engine.cli typography --headline "Satoshi" --body "Editorial Serif"

# Full WCAG 2.2 contrast and color-vision deficiency (CVD) audit
python -m services.ai_engine.cli a11y --colors "#191918" "#727D8D" "#EBEBE7"

# Generative Midjourney / SDXL diffusion prompt synthesis
python -m services.ai_engine.cli prompt --brand "Orblinn" --archetype "Luminous Minimal"
```

To start the FastAPI microservice on port `8000` (includes `/api/dna/extract`, `/api/color/harmonies`, `/api/coherence/audit`, and `/api/agent/chat`):
```bash
pip install -r services/ai_engine/requirements.txt
python -m uvicorn services.ai_engine.main:app --reload --port 8000
```

### 6. Optional: Run the Go Collab Server & Rust Color Core
If Go (`1.22+`) and Rust/Cargo are installed on your machine:

```bash
# Go Real-Time Collaboration Server (port 8080)
cd services/collab_server
go run ./cmd/server
```

```bash
# Rust OKLCH / APCA Color Core
cd crates/color_core
cargo build --release
```

### 02 · Creative Lab & Typography (`/creative-lab`)
Explore, stress-test, and compare type families using real brand context:
- Category filters: Serif, Sans, Mono, Display, Editorial, Minimal
- Multilingual specimen preview & variable font size slider
- Export integration: CSS `@font-face`, SwiftUI, UIKit, Figma, and OpenType glyph matrix

### 03 · Color Lab (`/color-lab`)
Explore and build harmonious visual color systems:
- **True HSV Color Wheel & Outer Brightness Ring**: Interactive pointer-drag HSV wheel with live luminance ring slider, visual-to-`#HEX` calibration, and ambient glow matching the active hue.
- **Harmonic Modes**: Complementary (180°), Monochromatic, Analogous (±30°), Triadic (120°), Tetradic (90°), and Custom.
- **Post-Selection Color Combinations & Shades Sheet**: Clicking **Use color palette** applies the colors to the active project and expands **"Your custom palette is ready"**, featuring 7-step tint-to-shade matrix rows per swatch, a **Balanced Neutral Companion** scale, 4 UI/Brand pairing cards, click-to-copy `#HEX`, and **Save Combinations to Library**.
- **OKLCH Spectral Lab (P3 Gamut)**: Perceptual contrast generation compliant with calibrated APCA-W3 (`0.0.98G-4g`) Lc standards across 11 systematic stops (50 to 950).
- **Project & Audit Documentation**: See [`AUDIT_TRACKER.md`](./AUDIT_TRACKER.md) for architecture milestones and verification status across TypeScript, Python, Go, and Rust.

### 04 · Reference Discovery (`/explore`)
A visual discovery space inspired by the way designers naturally browse inspiration:
- Unified inspiration collection without platform hopping
- Reference intelligence and automated palette/font extraction

---

## Data Flow & Architecture

The core creative data model revolves around a reusable **Creative Item**:
- `FONT`
- `COLOR`
- `PALETTE`
- `IMAGE`
- `REFERENCE`
- `TEMPLATE`
- `NOTE`
- `IDEA`

This allows external discovery sources to plug into AGIX without modifying the core library architecture.

---

## Technical Stack & Polyglot Architecture

AGIX combines specialized languages optimized for each layer of the design intelligence lifecycle:

- **Frontend & Visual Studio**: **TypeScript** (Next.js 15, React 19, Tailwind CSS, HTML5 Canvas)
- **AI & Visual DNA Services**: **Python** (FastAPI, NumPy, Pillow, Scikit-Learn K-Means quantization)
- **High-Performance Color Core**: **Rust** (OKLCH color space transforms, Display-P3 gamut clipping, APCA-W3 contrast)
- **Real-Time Collaboration Daemon**: **Go** (High-concurrency WebSocket hub, live room pooling, client review tokens)
- **Typography**: Satoshi (Fontshare), Instrument Serif, JetBrains Mono
- **Database / State**: Supabase (PostgreSQL 17, RLS, Auth, Storage `brand-assets` bucket) + Prisma ORM (SQLite local fallback)

---

## License

Private repository created for brand designers and creative studios. All rights reserved.
