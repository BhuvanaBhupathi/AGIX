import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser, unauthorizedResponse } from "@/lib/api-auth";
import type { BrandProject } from "@/lib/data";
import { getColorName, hslToHex, hexToRgb, rgbToHsl } from "@/lib/intelligence/ai-engine";
import type { BoardGeneratedImage, BoardImageRegradeSpec } from "@/lib/intelligence/types";

interface RegenerateImagePayload {
  prompt?: string;
  styleLabel?: string;
  palette?: string[];
  previousPalette?: string[];
  shiftPalette?: boolean;
  sourceImageDataUrl?: string;
  seed?: number;
  project?: BrandProject;
}

const VALID_HEX_RE = /^#?[0-9A-Fa-f]{6}$/;

const CURATED_STUDIO_PALETTES: string[][] = [
  ["#0F2924", "#D4AF37", "#E6EFEA", "#FBFBF8"], // Emerald & Antique Gold
  ["#1A1B2E", "#FF5E5B", "#4ECDC4", "#F7F9FC"], // Midnight Indigo & Coral
  ["#2C1810", "#CC5C33", "#E8C5B0", "#FAF5F0"], // Terracotta Dusk
  ["#192338", "#38BDF8", "#818CF8", "#F8FAFC"], // Cobalt Atmospheric
  ["#2D1E2F", "#E3170A", "#F7B32B", "#FCF6B1"], // Editorial Plum & Amber
  ["#1C2321", "#7D9B76", "#D9C5B2", "#F4F3EE"], // Botanical Olive & Stone
];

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

function chooseFreshPalette(
  seed: number,
  previousPalette?: string[]
): string[] {
  const prevKey = (previousPalette || []).map((h) => h.toUpperCase()).join(",");
  for (let offset = 0; offset < CURATED_STUDIO_PALETTES.length; offset++) {
    const cand =
      CURATED_STUDIO_PALETTES[(seed + offset) % CURATED_STUDIO_PALETTES.length];
    if (cand.join(",") !== prevKey) return cand;
  }
  const baseH = ((seed * 67) % 360);
  return [
    hslToHex(baseH, 32, 14),
    hslToHex((baseH + 150) % 360, 72, 52),
    hslToHex((baseH + 210) % 360, 58, 68),
    hslToHex(baseH, 18, 96),
  ];
}

function shiftExistingPalette(palette: string[], seed: number): string[] {
  const stepHue = ((seed % 5) + 1) * 58;
  return palette.map((hex, idx) => {
    const rgb = hexToRgb(hex);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const newHue = (hsl.h + stepHue + idx * 14) % 360;
    const sat = hsl.s < 14 ? Math.min(48, 22 + (idx * 10)) : hsl.s;
    return hslToHex(newHue, sat, hsl.l);
  });
}

function buildOfflineFallbackSvg(
  prompt: string,
  palette: string[],
  projectName: string,
  seed: number,
  styleLabel: string
): string {
  const p0 = palette[0] || "#191918";
  const p1 = palette[1] || "#8B5CF6";
  const p2 = palette[2] || "#EC4899";
  const p3 = palette[3] || "#F7F7F4";
  const shift = (seed * 43) % 140;
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <linearGradient id="g0" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${p0}"/>
      <stop offset="100%" stop-color="${p1}" stop-opacity="0.5"/>
    </linearGradient>
    <linearGradient id="g1" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${p1}"/>
      <stop offset="100%" stop-color="${p2}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="${p0}"/>
  <rect width="800" height="800" fill="url(#g0)"/>
  <circle cx="${420 - shift / 2}" cy="${320 + shift / 3}" r="220" fill="url(#g1)" opacity="0.9"/>
  <rect x="${120 + shift / 2}" y="210" width="280" height="330" rx="32" fill="${p2}" fill-opacity="0.72"/>
  <rect x="48" y="630" width="704" height="120" rx="22" fill="${p0}" fill-opacity="0.82" stroke="${p3}" stroke-opacity="0.22"/>
  <text x="80" y="680" font-family="system-ui, sans-serif" font-size="28" font-weight="800" letter-spacing="3" fill="${p3}">${esc(
    (projectName || "AGIX").toUpperCase().slice(0, 22)
  )}</text>
  <text x="80" y="715" font-family="ui-monospace, monospace" font-size="14" fill="${p3}" opacity="0.8">${esc(
    (styleLabel || prompt).slice(0, 44)
  )}</text>
</svg>`;
}

/**
 * Tier 1A: Official APIMart Nano Banana route documented in
 * github.com/apimartyr1ot/gemini-2.5-flash-image-preview-official-api-fr
 */
async function tryApimartNanoBanana(params: {
  apimartKey: string;
  prompt: string;
  styleLabel: string;
  palette: string[];
  projectName: string;
  seed: number;
  sourceImageDataUrl?: string;
}): Promise<BoardGeneratedImage | null> {
  const { apimartKey, prompt, styleLabel, palette, projectName, seed, sourceImageDataUrl } = params;
  const baseUrl = "https://api.apimart.ai/v1";
  const colorWords = palette.map((h) => getColorName(h)).join(", ");

  const payload: Record<string, unknown> = {
    model: "gemini-2.5-flash-image-preview-official",
    prompt: `${prompt}. Brand context: ${projectName}. Color harmony: ${colorWords}. Crisp studio commercial photography, high detail.`,
    size: "1:1",
    resolution: "1K",
    n: 1,
  };

  if (sourceImageDataUrl) {
    payload.image_urls = [sourceImageDataUrl];
  }

  try {
    const createdRes = await fetch(`${baseUrl}/images/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apimartKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    if (!createdRes.ok) return null;
    const createdJson = await createdRes.json();
    const taskId = createdJson?.data?.id || createdJson?.id;
    if (!taskId) return null;

    // Poll async APIMart task up to ~40s
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise((r) => setTimeout(r, 2000));
      const pollRes = await fetch(`${baseUrl}/tasks/${encodeURIComponent(taskId)}`, {
        headers: { Authorization: `Bearer ${apimartKey}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!pollRes.ok) continue;

      const pollJson = await pollRes.json();
      const task = pollJson?.data || pollJson;
      if (task?.status === "failed") return null;

      if (task?.status === "completed") {
        const imgUrl = task?.result?.images?.[0]?.url || task?.images?.[0]?.url;
        if (!imgUrl) return null;

        const imgRes = await fetch(imgUrl, { signal: AbortSignal.timeout(15000) });
        if (!imgRes.ok) return null;
        const buf = await imgRes.arrayBuffer();
        const mimeType = (imgRes.headers.get("content-type") || "image/png").split(";")[0].trim();

        return {
          id: `gen-apimart-${Date.now()}`,
          prompt,
          styleLabel,
          palette,
          dataUrl: `data:${mimeType};base64,${Buffer.from(buf).toString("base64")}`,
          mimeType,
          engineLabel: "Nano Banana Official (APIMart)",
          seed,
          artDirectionNote: `Rendered via APIMart gemini-2.5-flash-image-preview-official (${colorWords}).`,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Tier 2 Art Director: Uses live Gemini 3.5 Flash Lite (with optional image input) to
 * expand the user's request + target/shifted color palette into an explicit photorealistic prompt.
 */
async function craftVisualBriefWithGemini(params: {
  apiKey: string;
  model: string;
  userPrompt: string;
  styleLabel: string;
  palette: string[];
  shiftPalette: boolean;
  projectName: string;
  seed: number;
  parsedSource: { mimeType: string; data: string } | null;
}): Promise<{
  visualPrompt: string;
  styleTitle: string;
  artDirectionNote: string;
  palette: string[];
} | null> {
  const {
    apiKey,
    model,
    userPrompt,
    styleLabel,
    palette,
    shiftPalette,
    projectName,
    seed,
    parsedSource,
  } = params;

  const colorWords = palette.map((h) => getColorName(h)).join(", ");
  const schema = {
    type: "OBJECT",
    properties: {
      styleTitle: { type: "STRING" },
      artDirectionNote: { type: "STRING" },
      visualPrompt: { type: "STRING" },
      recommendedPalette: {
        type: "ARRAY",
        items: { type: "STRING" },
      },
    },
    required: ["styleTitle", "artDirectionNote", "visualPrompt", "recommendedPalette"],
  };

  const parts: Record<string, unknown>[] = [];
  if (parsedSource) {
    parts.push({ inlineData: { mimeType: parsedSource.mimeType, data: parsedSource.data } });
  }

  const paletteInstruction = shiftPalette
    ? `IMPORTANT: The user asked to CHANGE to DIFFERENT color combinations (seed #${seed}). Do NOT reuse [${palette.join(
        ", "
      )}]. Pick 4 genuinely distinct new #HEX colors in recommendedPalette (distinct hues & contrast) and write visualPrompt describing those NEW colors explicitly.`
    : `Use harmonious color direction [${palette.join(", ")}] (${colorWords}) inside recommendedPalette and visualPrompt.`;

  const instruction = [
    parsedSource
      ? `Inspect this uploaded image carefully. Describe a unique variation #${seed} preserving the subject while applying "${userPrompt}".`
      : `Transform "${userPrompt}" (variation #${seed}, style "${styleLabel}") for brand "${projectName}" into a concrete, photorealistic photography/editorial scene prompt.`,
    paletteInstruction,
    "Write visualPrompt under 55 words with NO raw #HEX strings—describe concrete textures, camera angle, depth of field, studio lighting, and rich color names so Stable Diffusion/Flux produces a razor-sharp realistic photo.",
  ].join(" ");

  parts.push({ text: instruction });

  for (const m of [model, "gemini-flash-latest"]) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          m
        )}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: 0.85,
              responseMimeType: "application/json",
              responseSchema: schema,
            },
          }),
          signal: AbortSignal.timeout(9000),
        }
      );

      if (!res.ok) continue;
      const payload = await res.json();
      const text = payload?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p?.text || "")
        .join("")
        .trim();
      if (!text) continue;

      const parsed = JSON.parse(text);
      if (typeof parsed?.visualPrompt !== "string" || !parsed.visualPrompt.trim()) continue;

      const returnedPalette = Array.isArray(parsed.recommendedPalette) && parsed.recommendedPalette.length >= 3
        ? parsed.recommendedPalette.slice(0, 4).map((h: any, idx: number) => normalizeHex(h, palette[idx] || "#8B5CF6"))
        : palette;

      return {
        visualPrompt: parsed.visualPrompt.trim(),
        styleTitle: (parsed.styleTitle || styleLabel).trim(),
        artDirectionNote: (parsed.artDirectionNote || "Photorealistic studio composition.").trim(),
        palette: returnedPalette,
      };
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Tier 2 Free GPU Diffusion: Submits to public AI Horde GPUs (Deliberate 3.0 /
 * AbsoluteReality / Dreamshaper / stable_diffusion) and downloads a watermark-free WebP image.
 */
async function renderAiHordeDiffusion(
  visualPrompt: string,
  seed: number
): Promise<{ dataUrl: string; mimeType: string; modelUsed: string } | null> {
  const cleanPrompt = `${visualPrompt}, studio photography, ultra detailed, crisp focus, sharp textures, no text, no watermark`
    .replace(/#[0-9A-Fa-f]{6}/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 420);

  const body = {
    prompt: `${cleanPrompt} ### blurry, low quality, distortion, watermark, text, logo, duplicate`,
    params: {
      sampler_name: "k_euler_a",
      cfg_scale: 7,
      width: 512,
      height: 512,
      steps: 16,
      seed: String(Math.abs(seed * 7919) % 2147483647),
      n: 1,
    },
    nsfw: false,
    censor_nsfw: true,
    r2: true,
  };

  try {
    const subRes = await fetch("https://stablehorde.net/api/v2/generate/async", {
      method: "POST",
      headers: {
        apikey: process.env.AI_HORDE_API_KEY?.trim() || "0000000000",
        "Content-Type": "application/json",
        "Client-Agent": "AGIX-Studio:2.0",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });

    if (!subRes.ok) return null;
    const subJson = await subRes.json();
    const jobId = subJson?.id;
    if (!jobId) return null;

    // Poll every 2.5s for up to ~55s
    for (let i = 0; i < 22; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      const stRes = await fetch(
        `https://stablehorde.net/api/v2/generate/status/${encodeURIComponent(jobId)}`,
        {
          headers: { "Client-Agent": "AGIX-Studio:2.0" },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!stRes.ok) continue;
      const st = await stRes.json();

      if (st?.faulted) return null;
      if (st?.done && Array.isArray(st?.generations) && st.generations[0]?.img) {
        const imgUrl = st.generations[0].img;
        const modelUsed = st.generations[0].model || "SD Diffusion";
        const dlRes = await fetch(imgUrl, { signal: AbortSignal.timeout(15000) });
        if (!dlRes.ok) return null;
        const buf = await dlRes.arrayBuffer();
        if (buf.byteLength < 2048) return null;

        const mimeType = (dlRes.headers.get("content-type") || "image/webp").split(";")[0].trim();
        return {
          dataUrl: `data:${mimeType};base64,${Buffer.from(buf).toString("base64")}`,
          mimeType,
          modelUsed,
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}

export async function POST(req: NextRequest) {
  const authUser = await resolveAuthenticatedUser(req);
  if (!authUser) {
    return unauthorizedResponse();
  }

  let body: RegenerateImagePayload;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const prompt = (body.prompt || "Luxury editorial brand visualization").trim();
  const seed = typeof body.seed === "number" ? body.seed : Math.floor(Math.random() * 9000) + 100;
  const styleLabel = (body.styleLabel || `Visual Edition #${(seed % 9) + 1}`).trim();

  const wantsPaletteShift =
    Boolean(body.shiftPalette) ||
    /\b(different|another|change|new|fresh|alternate|switch|random)\b.*\b(color|palette|combo|combination|tone|theme)\b|\b(color|palette)\b.*\b(change|different|another|new|shift)\b/i.test(
      prompt
    );

  const incomingPalette = (
    Array.isArray(body.palette) && body.palette.length > 0
      ? body.palette
      : body.project?.visualPreview?.palette || ["#191918", "#8B5CF6", "#EC4899", "#F7F7F4"]
  )
    .slice(0, 4)
    .map((h, i) => normalizeHex(h, ["#191918", "#8B5CF6", "#EC4899", "#F7F7F4"][i] || "#8B5CF6"));

  const initialPalette = wantsPaletteShift
    ? chooseFreshPalette(seed, body.previousPalette || incomingPalette)
    : incomingPalette;

  const sourceImageDataUrl = body.sourceImageDataUrl?.trim();
  const parsedSource = sourceImageDataUrl ? parseDataUrl(sourceImageDataUrl) : null;
  const projectName = body.project?.name || "AGIX Studio";

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const apimartKey = process.env.APIMART_API_KEY?.trim();

  // 1A. Official APIMart Nano Banana endpoint (when APIMART_API_KEY is configured)
  if (apimartKey) {
    const apiMartResult = await tryApimartNanoBanana({
      apimartKey,
      prompt,
      styleLabel,
      palette: initialPalette,
      projectName,
      seed,
      sourceImageDataUrl,
    });
    if (apiMartResult) {
      return NextResponse.json({ ok: true, image: apiMartResult });
    }
  }

  // 1B. Native Google Gemini Nano Banana endpoint (when billed quota is enabled)
  if (geminiKey) {
    const nativeParts: Record<string, unknown>[] = [];
    if (parsedSource) {
      nativeParts.push({ inlineData: { mimeType: parsedSource.mimeType, data: parsedSource.data } });
    }
    nativeParts.push({
      text: `Generate a crystal-clear studio visual for "${projectName}" (${styleLabel}) using colors [${initialPalette.join(
        ", "
      )}]: ${prompt}`,
    });

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: nativeParts }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
          }),
          signal: AbortSignal.timeout(2500),
        }
      );

      if (res.ok) {
        const json = await res.json();
        const resParts: any[] = json?.candidates?.[0]?.content?.parts || [];
        const imgPart = resParts.find((p) => p?.inlineData?.data);
        const textPart = resParts.find((p) => p?.text)?.text;
        if (imgPart?.inlineData?.data) {
          const mimeType = imgPart.inlineData.mimeType || "image/png";
          return NextResponse.json({
            ok: true,
            image: {
              id: `gen-nanobanana-${Date.now()}`,
              prompt,
              styleLabel,
              palette: initialPalette,
              dataUrl: `data:${mimeType};base64,${imgPart.inlineData.data}`,
              mimeType,
              engineLabel: `Gemini Nano Banana (${json?.modelVersion || "2.5 Flash Image"})`,
              seed,
              artDirectionNote: textPart || "Generated natively via Gemini Nano Banana.",
            } satisfies BoardGeneratedImage,
          });
        }
      }
    } catch {
      // Free-tier Gemini keys enforce limit: 0 on native image models -> proceed to Tier 2
    }
  }

  // 2. Active Photorealistic Pipeline: Gemini Vision Art Director + AI Horde Diffusion GPUs
  const synthModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const geminiBrief = geminiKey
    ? await craftVisualBriefWithGemini({
        apiKey: geminiKey,
        model: synthModel,
        userPrompt: prompt,
        styleLabel,
        palette: initialPalette,
        shiftPalette: wantsPaletteShift,
        projectName,
        seed,
        parsedSource,
      })
    : null;

  let activePalette = geminiBrief?.palette || initialPalette;
  if (
    wantsPaletteShift &&
    activePalette.join(",") === (body.previousPalette || incomingPalette).join(",")
  ) {
    activePalette = shiftExistingPalette(activePalette, seed);
  }

  const colorWords = activePalette.map((h) => getColorName(h)).join(", ");
  const finalVisualPrompt =
    geminiBrief?.visualPrompt ||
    `${prompt}, crisp studio product photography for ${projectName}, dramatic natural sunlight, tactile materials glowing with ${colorWords}`;
  const finalStyleTitle = geminiBrief?.styleTitle || styleLabel;
  const finalNote =
    geminiBrief?.artDirectionNote ||
    `Rendered visual variation for ${projectName} using ${colorWords}.`;

  const hordeRender = await renderAiHordeDiffusion(finalVisualPrompt, seed);

  if (hordeRender) {
    return NextResponse.json({
      ok: true,
      image: {
        id: `gen-horde-${Date.now()}`,
        prompt,
        styleLabel: finalStyleTitle,
        palette: activePalette,
        dataUrl: hordeRender.dataUrl,
        mimeType: hordeRender.mimeType,
        regradeSpec: sourceImageDataUrl
          ? {
              sourceImageUrl: sourceImageDataUrl,
              tintDark: activePalette[0],
              tintMid: activePalette[1],
              tintHighlight: activePalette[3] || activePalette[2] || "#F7F7F4",
              accentHex: activePalette[2] || activePalette[1],
              saturation: 1.15,
              contrast: 1.1,
              blendStrength: 0.6,
            }
          : undefined,
        engineLabel: geminiKey
          ? `Gemini (${synthModel}) Vision + ${hordeRender.modelUsed}`
          : `Diffusion (${hordeRender.modelUsed})`,
        seed,
        artDirectionNote: finalNote,
      } satisfies BoardGeneratedImage,
    });
  }

  // 3. Offline Last-Resort Fallback
  if (sourceImageDataUrl) {
    const spec: BoardImageRegradeSpec = {
      sourceImageUrl: sourceImageDataUrl,
      tintDark: activePalette[0] || "#191918",
      tintMid: activePalette[1] || "#8B5CF6",
      tintHighlight: activePalette[3] || "#F7F7F4",
      accentHex: activePalette[2] || "#EC4899",
      saturation: 1.18,
      contrast: 1.12,
      blendStrength: 0.65,
    };
    return NextResponse.json({
      ok: true,
      image: {
        id: `gen-regrade-${Date.now()}`,
        prompt,
        styleLabel: finalStyleTitle,
        palette: activePalette,
        regradeSpec: spec,
        engineLabel: "Offline Palette Re-Grade",
        seed,
        artDirectionNote: finalNote,
      } satisfies BoardGeneratedImage,
    });
  }

  const fallbackSvg = buildOfflineFallbackSvg(
    prompt,
    activePalette,
    projectName,
    seed,
    finalStyleTitle
  );
  return NextResponse.json({
    ok: true,
    image: {
      id: `gen-svg-${Date.now()}`,
      prompt,
      styleLabel: finalStyleTitle,
      palette: activePalette,
      dataUrl: `data:image/svg+xml;base64,${Buffer.from(fallbackSvg, "utf-8").toString("base64")}`,
      mimeType: "image/svg+xml",
      engineLabel: "Offline Vector Fallback",
      seed,
      artDirectionNote: finalNote,
    } satisfies BoardGeneratedImage,
  });
}
