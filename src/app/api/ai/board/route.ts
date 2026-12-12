import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser, unauthorizedResponse } from "@/lib/api-auth";
import {
  buildImageColorSuggestions,
  calculateContrastRatio,
  getColorName,
} from "@/lib/intelligence/ai-engine";
import type {
  BoardChatMessage,
  BoardColorCombination,
  BoardColorSuggestionReport,
  BoardColorSwatch,
} from "@/lib/intelligence/types";
import type { BrandProject } from "@/lib/data";

interface RequestAttachedFile {
  name: string;
  sizeLabel: string;
  textSnippet?: string;
}

interface RequestAttachedImage {
  name: string;
  dataUrl?: string;
  hexes: { hex: string; percentage?: number }[];
}

interface BoardRequestPayload {
  query?: string;
  project?: BrandProject;
  history?: BoardChatMessage[];
  model?: string;
  reasoningEnabled?: boolean;
  attachedFiles?: RequestAttachedFile[];
  attachedImages?: RequestAttachedImage[];
}

const VALID_HEX_RE = /^#?[0-9A-Fa-f]{6}$/;

function normalizeHex(raw: unknown, fallback = "#191918"): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!VALID_HEX_RE.test(trimmed)) return fallback;
  return (trimmed.startsWith("#") ? trimmed : `#${trimmed}`).toUpperCase();
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function resolveGeminiModel(uiModel?: string): string {
  const envDefault = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  if (!uiModel) return envDefault;
  const lower = uiModel.toLowerCase();
  if (lower.includes("vision") || lower.includes("4.0")) return "gemini-flash-latest";
  if (lower.includes("rapid")) return "gemini-flash-lite-latest";
  return envDefault;
}

function enrichContrastLabel(colors: BoardColorSwatch[]): string {
  if (colors.length < 2) return "4.5:1 AA";
  let best = 1;
  for (let i = 0; i < colors.length; i++) {
    for (let j = i + 1; j < colors.length; j++) {
      const ratio = calculateContrastRatio(colors[i].hex, colors[j].hex);
      if (ratio > best) best = ratio;
    }
  }
  const grade = best >= 7 ? "AAA" : best >= 4.5 ? "AA" : "UI Accent";
  return `${best}:1 ${grade}`;
}

export async function POST(req: NextRequest) {
  const authUser = await resolveAuthenticatedUser(req);
  if (!authUser) {
    return unauthorizedResponse();
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, fallback: true, reason: "GEMINI_API_KEY is not configured." },
      { status: 200 }
    );
  }

  let body: BoardRequestPayload;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const query = (body.query || "").trim();
  const project = body.project;
  // ConversationBufferWindowMemory (k=5 turns = 10 messages)
  const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
  const attachedFiles = Array.isArray(body.attachedFiles) ? body.attachedFiles : [];
  const attachedImages = Array.isArray(body.attachedImages) ? body.attachedImages : [];

  if (!query && attachedImages.length === 0 && attachedFiles.length === 0) {
    return NextResponse.json({ error: "Empty query." }, { status: 400 });
  }

  const wantsColorCombos =
    attachedImages.length > 0 ||
    /\b(color|palette|combination|combos|contrast|swatch|swatches|pic|image|photo)\b/i.test(query);

  const projectSummary = project
    ? {
        name: project.name,
        client: project.client,
        type: project.type,
        tagline: project.tagline,
        palette: project.visualPreview?.palette || [],
        primaryFont: project.visualPreview?.fontSpecimen || "Satoshi",
        secondaryFont: project.visualPreview?.secondaryFont || "Inter",
        canvasCount: project.canvasObjects?.length || 0,
        positioning: project.brandBrain?.positioning?.statement || "",
        voice: project.brandBrain?.personality?.voice || "",
      }
    : null;

  const fileContext = attachedFiles
    .map(
      (f) =>
        `File "${f.name}" (${f.sizeLabel})${
          f.textSnippet ? `:\n${f.textSnippet.slice(0, 600)}` : ""
        }`
    )
    .join("\n\n");

  const imageSwatchContext = attachedImages
    .map(
      (im) =>
        `Image "${im.name}" client-scanned swatches: ${im.hexes
          .map((h) => `${h.hex}${h.percentage ? ` (${h.percentage}%)` : ""}`)
          .join(", ")}`
    )
    .join("\n");

  const isReActAgent = Boolean(body.model && /react|falcon/i.test(body.model));

  const systemPrompt = [
    "You are Nebula, AGIX Studio's senior Brand & Visual Design Co-Pilot.",
    "Respond cleanly in structured JSON matching the requested schema.",
    isReActAgent
      ? "Use a Zero-Shot ReAct step-by-step Chain-of-Thought format (`Let's think step by step` -> Thought -> Tool Action (`palette_audit` / `contrast_check` / `visual_dna`) -> Observation -> Final Answer) inside `answer`, referencing the k=5 turn conversational memory window."
      : body.reasoningEnabled
      ? "Include a concise numbered Reasoning Trace at the top of `answer` explaining how you inspected project palette, typography, and visual assets."
      : "Keep `answer` focused, designer-friendly, crisp, and actionable.",
    wantsColorCombos
      ? "CRITICAL: Because images or color analysis were requested, populate `colorSuggestions` thoroughly. Under `presentCombination`, list the 3-5 exact colors currently visible in the picture/board with valid uppercase #HEX codes, descriptive names, roles (e.g. Dominant Ground, Primary Subject, Accent Signal), and percentages totaling ~100. Under `bestCombinations`, provide 4 distinct 4-color palettes tailored to the picture and brand (1: Complementary Contrast Pop, 2: Analogous Harmony, 3: Split-Complementary Editorial, 4: Brand Bridge pairing the photo with the active workspace palette)."
      : "Only populate `colorSuggestions` if relevant to the user's question; otherwise omit or return null.",
    "Always provide 3 short, useful `suggestedFollowUps`.",
  ].join(" ");

  const parts: Record<string, unknown>[] = [];

  // Attach inline image pixels so Gemini Vision sees uploaded pics directly
  for (const img of attachedImages.slice(0, 4)) {
    if (img.dataUrl) {
      const parsed = parseDataUrl(img.dataUrl);
      if (parsed) {
        parts.push({
          inlineData: {
            mimeType: parsed.mimeType,
            data: parsed.data,
          },
        });
      }
    }
  }

  const historyText = history
    .map((m) => `${m.sender === "user" ? "User" : "Nebula"}: ${m.text.slice(0, 320)}`)
    .join("\n");

  const userPromptText = [
    projectSummary ? `ACTIVE WORKSPACE PROJECT:\n${JSON.stringify(projectSummary)}` : "",
    fileContext ? `ATTACHED FILES:\n${fileContext}` : "",
    imageSwatchContext ? `IMAGE COLOR TELEMETRY:\n${imageSwatchContext}` : "",
    historyText ? `RECENT CHAT CONTEXT:\n${historyText}` : "",
    `USER REQUEST: ${query || "Analyze the uploaded picture(s), extract their Present Color Combination, and suggest 4 Best Color Combinations."}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  parts.push({ text: userPromptText });

  const responseSchema = {
    type: "OBJECT",
    properties: {
      answer: { type: "STRING" },
      suggestedFollowUps: {
        type: "ARRAY",
        items: { type: "STRING" },
      },
      colorSuggestions: {
        type: "OBJECT",
        nullable: true,
        properties: {
          presentCombination: {
            type: "OBJECT",
            properties: {
              mood: { type: "STRING" },
              summary: { type: "STRING" },
              colors: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    hex: { type: "STRING" },
                    name: { type: "STRING" },
                    role: { type: "STRING" },
                    percentage: { type: "INTEGER" },
                  },
                  required: ["hex", "name", "role"],
                },
              },
            },
            required: ["mood", "summary", "colors"],
          },
          bestCombinations: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                id: { type: "STRING" },
                title: { type: "STRING" },
                strategy: { type: "STRING" },
                rationale: { type: "STRING" },
                colors: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      hex: { type: "STRING" },
                      name: { type: "STRING" },
                      role: { type: "STRING" },
                    },
                    required: ["hex", "name", "role"],
                  },
                },
              },
              required: ["title", "strategy", "rationale", "colors"],
            },
          },
        },
        required: ["presentCombination", "bestCombinations"],
      },
    },
    required: ["answer", "suggestedFollowUps"],
  };

  const candidates = Array.from(
    new Set([resolveGeminiModel(body.model), "gemini-3.5-flash-lite", "gemini-flash-latest"])
  );

  let rawModelJson: any = null;
  let usedModel = candidates[0];
  let lastError = "";

  for (const modelName of candidates) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        modelName
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.55,
            responseMimeType: "application/json",
            responseSchema,
          },
        }),
        signal: AbortSignal.timeout(25000),
      });

      if (!upstream.ok) {
        const errText = await upstream.text();
        lastError = `HTTP ${upstream.status}: ${errText.slice(0, 200)}`;
        if (
          upstream.status === 404 ||
          upstream.status === 400 ||
          upstream.status === 429 ||
          upstream.status === 500 ||
          upstream.status === 503
        ) {
          continue;
        }
        break;
      }

      const payload = await upstream.json();
      const textPart = payload?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p?.text || "")
        .join("")
        .trim();

      if (textPart) {
        rawModelJson = JSON.parse(textPart);
        usedModel = payload?.modelVersion || modelName;
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Upstream Gemini failure";
    }
  }

  if (!rawModelJson || typeof rawModelJson.answer !== "string") {
    return NextResponse.json(
      { ok: false, fallback: true, reason: lastError || "Gemini returned empty output." },
      { status: 200 }
    );
  }

  // Sanitize & deterministically calibrate contrast scores for colorSuggestions
  let colorSuggestions: BoardColorSuggestionReport | undefined;
  const rawCS = rawModelJson.colorSuggestions;

  if (rawCS?.presentCombination && Array.isArray(rawCS?.bestCombinations)) {
    const presentColors: BoardColorSwatch[] = (rawCS.presentCombination.colors || [])
      .slice(0, 5)
      .map((c: any, idx: number) => {
        const hex = normalizeHex(c?.hex, attachedImages[0]?.hexes?.[idx]?.hex || "#191918");
        return {
          hex,
          name: c?.name || getColorName(hex),
          role: c?.role || "Palette Tone",
          percentage:
            typeof c?.percentage === "number" && c.percentage > 0
              ? Math.min(100, Math.round(c.percentage))
              : undefined,
        };
      });

    const bestCombinations: BoardColorCombination[] = (rawCS.bestCombinations || [])
      .slice(0, 4)
      .map((combo: any, idx: number) => {
        const swatches: BoardColorSwatch[] = (combo?.colors || [])
          .slice(0, 4)
          .map((c: any, cIdx: number) => {
            const hex = normalizeHex(c?.hex, presentColors[cIdx]?.hex || "#8B5CF6");
            return {
              hex,
              name: c?.name || getColorName(hex),
              role: c?.role || "Accent",
            };
          });

        return {
          id: combo?.id || `gemini-combo-${idx + 1}`,
          title: combo?.title || `Recommended Palette ${idx + 1}`,
          strategy: combo?.strategy || "Balanced Harmony",
          rationale: combo?.rationale || "Balanced color palette aligned with image and brand identity.",
          contrastScore: enrichContrastLabel(swatches),
          colors: swatches,
        };
      });

    if (presentColors.length > 0 && bestCombinations.length > 0) {
      colorSuggestions = {
        imageNames:
          attachedImages.length > 0
            ? attachedImages.map((i) => i.name)
            : [project?.name || "Workspace Board"],
        presentCombination: {
          mood: rawCS.presentCombination.mood || "Curated Palette",
          summary: rawCS.presentCombination.summary || "Detected image palette tones.",
          colors: presentColors,
        },
        bestCombinations,
      };
    }
  }

  // Guarantee Present & Best Combinations when images were uploaded even if model omitted field
  if (attachedImages.length > 0 && !colorSuggestions) {
    colorSuggestions = buildImageColorSuggestions(
      attachedImages.map((im) => ({ name: im.name, hexes: im.hexes })),
      project
    );
  }

  return NextResponse.json({
    ok: true,
    provider: "gemini",
    model: usedModel,
    answer: rawModelJson.answer,
    colorSuggestions,
    suggestedFollowUps: Array.isArray(rawModelJson.suggestedFollowUps)
      ? rawModelJson.suggestedFollowUps.slice(0, 3)
      : [
          "Check WCAG contrast on these combinations",
          "Which fonts pair best with this palette?",
          "Compare picture colors with my brand board",
        ],
  });
}
