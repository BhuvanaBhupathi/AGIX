import { calculateContrastRatio, getColorName } from "./ai-engine";
import type { BrandCoherenceReport, CoherenceConflict } from "./types";

export interface WebsitePaletteSwatch {
  hex: string;
  name: string;
  role: string;
  occurrences: number;
}

export interface WebsiteAnalysisPayload {
  url: string;
  finalUrl: string;
  hostname: string;
  title: string;
  description: string;
  faviconUrl?: string;
  ogImageUrl?: string;
  headlineSample: string;
  bodySample: string;
  palette: WebsitePaletteSwatch[];
  primaryFont: string;
  secondaryFont: string;
  detectedFonts: string[];
  toneTags: string[];
  telemetry: {
    cssCount: number;
    imageCount: number;
    svgCount: number;
    altCoveragePercent: number;
    hasThemeColorMeta: boolean;
    hasOpenGraph: boolean;
    totalColorTokens: number;
    sourceKind: "live-html-css" | "spa-metadata-shell";
  };
  report: BrandCoherenceReport;
}

const GENERIC_FONT_TOKENS = new Set([
  "sans-serif",
  "serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "apple color emoji",
  "segoe ui emoji",
  "segoe ui symbol",
  "noto color emoji",
  "inherit",
  "initial",
  "unset",
  "revert",
  "auto",
  "none",
  "arial",
  "helvetica",
  "helvetica neue",
  "times new roman",
  "courier new",
  "sfmono-regular",
  "menlo",
  "monaco",
  "consolas",
  "liberation mono",
  "roboto mono",
  "fontawesome",
  "font awesome 5 free",
  "font awesome 6 free",
  "material icons",
]);

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function hslToHex(h: number, sPct: number, lPct: number): string {
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hh < 1) [r1, g1, b1] = [c, x, 0];
  else if (hh < 2) [r1, g1, b1] = [x, c, 0];
  else if (hh < 3) [r1, g1, b1] = [0, c, x];
  else if (hh < 4) [r1, g1, b1] = [0, x, c];
  else if (hh < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const m = l - c / 2;
  return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}

function normalizeHexColor(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      "#" +
      cleaned
        .split("")
        .map((ch) => ch + ch)
        .join("")
        .toUpperCase()
    );
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return "#" + cleaned.toUpperCase();
  }
  if (/^[0-9a-fA-F]{8}$/.test(cleaned)) {
    // Strip alpha channel unless fully transparent (00)
    const alpha = parseInt(cleaned.slice(6, 8), 16);
    if (alpha < 25) return null;
    return "#" + cleaned.slice(0, 6).toUpperCase();
  }
  return null;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = hexToRgbTuple(hexA);
  const [r2, g2, b2] = hexToRgbTuple(hexB);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

function colorSaturation(hex: string): number {
  const [r, g, b] = hexToRgbTuple(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const l = (max + min) / 2;
  return (max - min) / (1 - Math.abs(2 * l - 1));
}

function colorLuminanceApprox(hex: string): number {
  const [r, g, b] = hexToRgbTuple(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "));
}

function extractMetaContent(html: string, attrName: "name" | "property", attrValue: string): string {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+${attrName}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*${attrName}=["']${escaped}["'][^>]*>`, "i"),
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (match?.[1]) return decodeHtmlEntities(match[1]);
  }
  return "";
}

export function extractStylesheetLinks(html: string, baseUrl: string): string[] {
  const urls: string[] = [];
  const linkRe = /<link\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRe.exec(html)) !== null) {
    const tag = match[0];
    if (!/rel=["'][^"']*stylesheet[^"']*["']/i.test(tag)) continue;
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch?.[1]) continue;
    try {
      const resolved = new URL(decodeHtmlEntities(hrefMatch[1]), baseUrl).toString();
      if (!urls.includes(resolved)) urls.push(resolved);
    } catch {
      // Ignore malformed href
    }
  }
  return urls;
}

function extractFaviconUrl(html: string, baseUrl: string): string | undefined {
  const linkRe = /<link\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRe.exec(html)) !== null) {
    const tag = match[0];
    if (!/rel=["'][^"']*(icon|apple-touch-icon)[^"']*["']/i.test(tag)) continue;
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch?.[1]) continue;
    try {
      return new URL(decodeHtmlEntities(hrefMatch[1]), baseUrl).toString();
    } catch {
      continue;
    }
  }
  return undefined;
}

function extractFontsFromSources(html: string, cssTexts: string[], stylesheetUrls: string[]): string[] {
  const fontScores = new Map<string, number>();

  const recordFont = (rawName: string, weight: number) => {
    const clean = rawName
      .replace(/['"`]/g, "")
      .replace(/\+/g, " ")
      .replace(/^_+/, "")
      .trim();
    if (!clean || clean.length < 2 || clean.length > 48) return;
    if (clean.startsWith("--") || clean.startsWith("var(")) return;
    if (/^[0-9.%-]+$/.test(clean)) return;
    if (/^(next|__variable|font|__className)/i.test(clean)) return;
    if (GENERIC_FONT_TOKENS.has(clean.toLowerCase())) return;

    // Normalize casing for slug/Next-font identifiers if needed
    const normalized = clean.replace(/_/g, " ");
    fontScores.set(normalized, (fontScores.get(normalized) || 0) + weight);
  };

  // 1. Google Fonts / Fontshare stylesheet query URLs
  for (const urlStr of stylesheetUrls) {
    try {
      const u = new URL(urlStr);
      if (u.hostname.includes("fonts.googleapis.com")) {
        u.searchParams.getAll("family").forEach((fam) => {
          fam.split("|").forEach((part) => {
            const name = part.split(":")[0];
            if (name) recordFont(name, 25);
          });
        });
      } else if (u.hostname.includes("fontshare.com")) {
        const rawF = u.searchParams.getAll("f[]");
        rawF.forEach((f) => {
          const name = f.split("@")[0];
          if (name) {
            recordFont(name.charAt(0).toUpperCase() + name.slice(1), 25);
          }
        });
      }
    } catch {
      // ignore invalid URL
    }
  }

  // 2. CSS @font-face & font-family rules
  const combinedCss = [html, ...cssTexts].join("\n");
  const fontFaceRe = /@font-face\s*\{[^}]*font-family\s*:\s*([^;}{]+)[;}]/gi;
  let m: RegExpExecArray | null;
  while ((m = fontFaceRe.exec(combinedCss)) !== null) {
    const first = m[1].split(",")[0];
    if (first) recordFont(first, 15);
  }

  const fontFamRe = /font-family\s*:\s*([^;}{]+)/gi;
  while ((m = fontFamRe.exec(combinedCss)) !== null) {
    const parts = m[1].split(",").slice(0, 3);
    parts.forEach((part, idx) => {
      recordFont(part, idx === 0 ? 6 : 2);
    });
  }

  return [...fontScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .slice(0, 6);
}

function extractPaletteFromSources(
  html: string,
  cssTexts: string[]
): { palette: WebsitePaletteSwatch[]; totalTokens: number; hasThemeMeta: boolean } {
  const weights = new Map<string, { score: number; count: number; semanticRole?: string }>();
  let totalTokens = 0;

  const addColor = (hex: string | null, weight: number, semanticRole?: string) => {
    if (!hex) return;
    totalTokens += 1;
    const prev = weights.get(hex);
    if (prev) {
      prev.score += weight;
      prev.count += 1;
      if (semanticRole && !prev.semanticRole) prev.semanticRole = semanticRole;
    } else {
      weights.set(hex, { score: weight, count: 1, semanticRole });
    }
  };

  // 1. Explicit <meta name="theme-color"> / tile color
  const themeColor = extractMetaContent(html, "name", "theme-color");
  const tileColor = extractMetaContent(html, "name", "msapplication-TileColor");
  const hasThemeMeta = Boolean(themeColor || tileColor);
  if (themeColor) addColor(normalizeHexColor(themeColor), 80, "Primary Brand");
  if (tileColor) addColor(normalizeHexColor(tileColor), 50, "Brand Accent");

  const combinedText = [html, ...cssTexts].join("\n");

  // 2. Semantic CSS variables (--primary, --brand, --accent, --background, --foreground, etc.)
  const cssVarRe = /(--[a-zA-Z0-9_-]*(?:primary|brand|accent|secondary|bg|background|surface|foreground|text|theme)[a-zA-Z0-9_-]*)\s*:\s*([^;}{]+)/gi;
  let vm: RegExpExecArray | null;
  while ((vm = cssVarRe.exec(combinedText)) !== null) {
    const varName = vm[1].toLowerCase();
    const val = vm[2].trim();
    const roleHint =
      varName.includes("primary") || varName.includes("brand")
        ? "Primary Brand"
        : varName.includes("accent") || varName.includes("secondary")
        ? "Brand Accent"
        : varName.includes("bg") || varName.includes("background") || varName.includes("surface")
        ? "Surface Ground"
        : "Ink / Text";

    const hexMatch = val.match(/#[0-9a-fA-F]{3,8}\b/);
    if (hexMatch) {
      addColor(normalizeHexColor(hexMatch[0]), 22, roleHint);
    } else {
      const rgbMatch = val.match(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i);
      if (rgbMatch) {
        addColor(rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])), 20, roleHint);
      } else {
        // Tailwind v3 shadcn/HSL bare triples like "262 83% 58%" or hsl(...)
        const hslMatch = val.match(/^(?:hsl\()?(\d{1,3}(?:\.\d+)?)\s*[\s,]\s*(\d{1,3}(?:\.\d+)?)%\s*[\s,]\s*(\d{1,3}(?:\.\d+)?)%/i);
        if (hslMatch) {
          addColor(hslToHex(Number(hslMatch[1]), Number(hslMatch[2]), Number(hslMatch[3])), 20, roleHint);
        }
      }
    }
  }

  // 3. All hex codes across HTML & CSS
  const allHexRe = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g;
  let hm: RegExpExecArray | null;
  while ((hm = allHexRe.exec(combinedText)) !== null) {
    const hex = normalizeHexColor(hm[0]);
    if (!hex) continue;
    // Slight bonus for saturated non-extreme-gray colors so neutral utility resets don't drown accents
    const sat = colorSaturation(hex);
    addColor(hex, sat > 0.2 ? 3.5 : 1.2);
  }

  // 4. rgb()/rgba() literals
  const allRgbRe = /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)/gi;
  while ((hm = allRgbRe.exec(combinedText)) !== null) {
    const alpha = hm[4] !== undefined ? Number(hm[4]) : 1;
    if (alpha < 0.15) continue;
    const hex = rgbToHex(Number(hm[1]), Number(hm[2]), Number(hm[3]));
    const sat = colorSaturation(hex);
    addColor(hex, sat > 0.2 ? 3 : 1);
  }

  // Cluster near-identical shades (distance < 34) preserving the highest-scored token
  const sorted = [...weights.entries()].sort((a, b) => b[1].score - a[1].score);
  const clustered: { hex: string; score: number; count: number; semanticRole?: string }[] = [];

  for (const [hex, info] of sorted) {
    const existing = clustered.find((c) => colorDistance(c.hex, hex) < 34);
    if (existing) {
      existing.count += info.count;
      existing.score += info.score * 0.25;
      if (!existing.semanticRole && info.semanticRole) existing.semanticRole = info.semanticRole;
    } else {
      clustered.push({ hex, score: info.score, count: info.count, semanticRole: info.semanticRole });
    }
    if (clustered.length >= 24) break;
  }

  // Ensure palette diversity: pick top dark/ground + distinct chromatic accents + light/neutral up to 4 swatches
  const picked: typeof clustered = [];
  const pushIfNew = (item: (typeof clustered)[number] | undefined, minGap = 44) => {
    if (!item) return;
    if (!picked.some((p) => colorDistance(p.hex, item.hex) < minGap)) picked.push(item);
  };

  // Prefer saturated brand accent first if available
  const accents = clustered.filter((c) => colorSaturation(c.hex) >= 0.25).sort((a, b) => b.score - a.score);
  const darks = clustered.filter((c) => colorLuminanceApprox(c.hex) < 0.28).sort((a, b) => b.score - a.score);
  const lights = clustered.filter((c) => colorLuminanceApprox(c.hex) > 0.82).sort((a, b) => b.score - a.score);

  pushIfNew(darks[0]);
  pushIfNew(accents[0]);
  accents.slice(1).forEach((acc) => {
    if (picked.length < 3) pushIfNew(acc, 55);
  });
  pushIfNew(lights[0]);
  for (const c of clustered) {
    if (picked.length >= 4) break;
    pushIfNew(c, 42);
  }
  for (const c of clustered) {
    if (picked.length >= 4) break;
    pushIfNew(c, 1);
  }

  // Fallbacks only if site returned literally < 2 color tokens
  const defaults = ["#191918", "#8B5CF6", "#38BDF8", "#F8FAFC"];
  for (const fallback of defaults) {
    if (picked.length >= 4) break;
    if (!picked.some((p) => colorDistance(p.hex, fallback) < 28)) {
      picked.push({ hex: fallback, score: 0, count: 0, semanticRole: "Inferred Ground" });
    }
  }

  const palette: WebsitePaletteSwatch[] = picked.slice(0, 4).map((c, idx) => ({
    hex: c.hex,
    name: getColorName(c.hex),
    role:
      c.semanticRole ||
      (idx === 0 ? "Primary Canvas" : idx === 1 ? "Brand Accent" : idx === 2 ? "Secondary Signal" : "Surface Neutral"),
    occurrences: c.count,
  }));

  return { palette, totalTokens, hasThemeMeta };
}

function inferWebsiteToneTags(title: string, description: string, bodyText: string, palette: WebsitePaletteSwatch[]): string[] {
  const corpus = `${title} ${description} ${bodyText}`.toLowerCase();
  const tags: string[] = [];

  if (/\b(hack|hackathon|developer|code|build|api|sdk|tech|ai|cloud|dev)\b/.test(corpus)) tags.push("Developer-First");
  if (/\b(event|summit|conference|community|register|join)\b/.test(corpus)) tags.push("Event-Driven");
  if (/\b(luxury|atelier|bespoke|editorial|craft|studio|architectural)\b/.test(corpus)) tags.push("Editorial");
  if (/\b(design|brand|creative|visual|ui|ux|typography)\b/.test(corpus)) tags.push("Design-Led");
  if (/\b(scale|enterprise|security|platform|analytics|payments|b2b)\b/.test(corpus)) tags.push("Platform-Grade");

  const avgLum =
    palette.reduce((acc, p) => acc + colorLuminanceApprox(p.hex), 0) / Math.max(1, palette.length);
  const maxSat = Math.max(...palette.map((p) => colorSaturation(p.hex)));

  if (avgLum < 0.42) tags.push("Obsidian Contrast");
  else tags.push("Clean Canvas");

  if (maxSat >= 0.55) tags.push("Vibrant Chromatic");
  else tags.push("Restrained Neutral");

  const fallbacks = ["Digital Native", "Structured", "Cohesive", "Modern"];
  for (const fb of fallbacks) {
    if (tags.length >= 4) break;
    if (!tags.includes(fb)) tags.push(fb);
  }

  return tags.slice(0, 4);
}

export function analyzeWebsiteHtml(params: {
  url: string;
  finalUrl: string;
  html: string;
  cssTexts?: string[];
  stylesheetUrls?: string[];
  activeProjectName?: string;
  activeProjectPalette?: string[];
}): WebsiteAnalysisPayload {
  const { url, finalUrl, html, cssTexts = [], stylesheetUrls = [], activeProjectName, activeProjectPalette } = params;
  const parsedFinal = new URL(finalUrl);
  const hostname = parsedFinal.hostname.replace(/^www\./, "");

  const rawTitle =
    extractMetaContent(html, "property", "og:title") ||
    extractMetaContent(html, "name", "twitter:title") ||
    (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ? stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)![1]) : "");

  const title = rawTitle || hostname;

  const description =
    extractMetaContent(html, "name", "description") ||
    extractMetaContent(html, "property", "og:description") ||
    extractMetaContent(html, "name", "twitter:description") ||
    `Live web brand inspection captured from ${hostname}.`;

  const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const h1Text = h1Match?.[1] ? stripTags(h1Match[1]) : "";
  const headlineSample = h1Text || title;

  const cleanedBodyHtml = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ");
  const bodyText = stripTags(cleanedBodyHtml).slice(0, 1200);
  const bodySample = description.length > 20 ? description : bodyText.slice(0, 220) || `Brand surface served at ${finalUrl}.`;

  const ogImageRaw = extractMetaContent(html, "property", "og:image") || extractMetaContent(html, "name", "twitter:image");
  let ogImageUrl: string | undefined;
  if (ogImageRaw) {
    try {
      ogImageUrl = new URL(ogImageRaw, finalUrl).toString();
    } catch {
      ogImageUrl = undefined;
    }
  }
  const faviconUrl = extractFaviconUrl(html, finalUrl);

  const discoveredStylesheets = stylesheetUrls.length > 0 ? stylesheetUrls : extractStylesheetLinks(html, finalUrl);
  const { palette, totalTokens, hasThemeMeta } = extractPaletteFromSources(html, cssTexts);
  const detectedFonts = extractFontsFromSources(html, cssTexts, discoveredStylesheets);

  const primaryFont = detectedFonts[0] || "System Sans (Fallback)";
  const secondaryFont = detectedFonts[1] || (detectedFonts[0] ? `${detectedFonts[0]} / System UI` : "System UI");

  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  const imgsWithAlt = imgTags.filter((tag) => /alt=["'][^"']+["']/i.test(tag)).length;
  const altCoveragePercent = imgTags.length > 0 ? Math.round((imgsWithAlt / imgTags.length) * 100) : ogImageUrl ? 100 : 0;
  const svgCount = (html.match(/<svg\b/gi) || []).length;
  const hasOpenGraph = Boolean(extractMetaContent(html, "property", "og:title") || ogImageUrl);

  // Score 4 Coherence Pillars (30% Color · 25% Typography · 25% Imagery/Uniformity · 20% Positioning)
  const bgSwatch = palette.find((c) => colorLuminanceApprox(c.hex) > 0.78) || palette[palette.length - 1] || palette[0];
  const darkSwatch = palette.find((c) => colorLuminanceApprox(c.hex) < 0.35) || palette[0];
  const accentSwatch = palette.find((c) => c.hex !== bgSwatch.hex && c.hex !== darkSwatch.hex) || palette[1] || darkSwatch;

  const baseContrast = calculateContrastRatio(darkSwatch.hex, bgSwatch.hex);
  const accentContrast = calculateContrastRatio(accentSwatch.hex, bgSwatch.hex);
  const colorScore = Math.min(
    98,
    Math.max(
      58,
      Math.round(52 + Math.min(28, baseContrast * 2.3) + (hasThemeMeta ? 10 : 3) + (totalTokens >= 4 ? 8 : 2))
    )
  );

  const hasWebfonts = detectedFonts.length > 0;
  const hasTwoFontRoles = detectedFonts.length >= 2;
  const typographyScore = Math.min(97, Math.max(62, (hasWebfonts ? 84 : 68) + (hasTwoFontRoles ? 9 : 2) + (h1Text ? 4 : 0)));

  const hasVisualAssets = imgTags.length > 0 || Boolean(ogImageUrl) || svgCount > 0;
  const visualScore = Math.min(
    96,
    Math.max(
      60,
      64 + (hasVisualAssets ? 14 : 0) + (hasOpenGraph ? 8 : 0) + Math.round(altCoveragePercent * 0.1)
    )
  );

  const positioningScore = Math.min(
    97,
    Math.max(
      60,
      62 + (title && title !== hostname ? 12 : 4) + (description.length > 40 ? 12 : 4) + (h1Text ? 8 : 2)
    )
  );

  const overallScore = Math.round(
    colorScore * 0.3 + typographyScore * 0.25 + visualScore * 0.25 + positioningScore * 0.2
  );

  const grade: BrandCoherenceReport["grade"] =
    overallScore >= 93 ? "A+" : overallScore >= 87 ? "A" : overallScore >= 80 ? "B+" : overallScore >= 72 ? "B" : "C";

  const conflicts: CoherenceConflict[] = [];
  if (accentContrast < 4.5) {
    conflicts.push({
      id: "web-conf-contrast",
      severity: "medium",
      category: "Color",
      title: "Accent-to-Surface Contrast Below WCAG AA (4.5:1)",
      description: `Detected pair ${accentSwatch.hex} (${accentSwatch.name}) on ${bgSwatch.hex} yields ${accentContrast}:1 contrast on ${hostname}.`,
      affectedElements: ["Primary CTAs", "Accent Badges"],
      suggestion: `Deepen or shift ${accentSwatch.hex} against ${bgSwatch.hex} so small text & button labels reach ≥ 4.5:1.`,
    });
  }
  if (!hasWebfonts) {
    conflicts.push({
      id: "web-conf-fonts",
      severity: "low",
      category: "Typography",
      title: "Client-Rendered or System Font Fallback Only",
      description: `No explicit Google Fonts, Fontshare, or static @font-face declarations were present in initial HTML/CSS of ${hostname} (often loaded dynamically by JS).`,
      affectedElements: ["Headline Display", "Body Copy"],
      suggestion: "Preload primary brand webfonts in SSR <head> or declare explicit @font-face tokens for faster first-paint brand consistency.",
    });
  }
  if (!hasThemeMeta) {
    conflicts.push({
      id: "web-conf-theme-meta",
      severity: "low",
      category: "Color",
      title: "Missing <meta name='theme-color'> Brand Chrome Signal",
      description: `${hostname} does not expose a theme-color meta tag for mobile browser chrome & PWA theming.`,
      affectedElements: ["Mobile Browser Bar", "Share Previews"],
      suggestion: `Add <meta name="theme-color" content="${darkSwatch.hex}" /> matching the primary brand surface.`,
    });
  }
  if (imgTags.length > 0 && altCoveragePercent < 80) {
    conflicts.push({
      id: "web-conf-alt",
      severity: "medium",
      category: "Imagery",
      title: "Incomplete Image Alt Accessibility Metadata",
      description: `Only ${altCoveragePercent}% of <img> tags on ${hostname} declare non-empty alt attributes.`,
      affectedElements: ["Hero Media", "Content Cards"],
      suggestion: "Ensure all brand imagery & event banners include descriptive alt text for screen readers and SEO.",
    });
  }
  if (activeProjectName && activeProjectPalette?.length) {
    const projectPrimary = activeProjectPalette[0];
    const minDist = Math.min(...palette.map((p) => colorDistance(p.hex, projectPrimary)));
    if (minDist > 75) {
      conflicts.push({
        id: "web-conf-brand-drift",
        severity: "medium",
        category: "Positioning",
        title: `Palette Divergence vs "${activeProjectName}" Workspace`,
        description: `${hostname}'s extracted tokens (${palette.map((p) => p.hex).join(" · ")}) diverge noticeably from ${activeProjectName}'s anchor ${projectPrimary}.`,
        affectedElements: [hostname, activeProjectName],
        suggestion: "Import the extracted website swatches into Color Lab or align accent tokens if auditing your own live property.",
      });
    }
  }
  if (conflicts.length === 0) {
    conflicts.push({
      id: "web-conf-none",
      severity: "low",
      category: "Typography",
      title: "Consistent Web System Tokens Detected",
      description: `Strong color polarity (${baseContrast}:1), active webfont hierarchy (${primaryFont}), and structured OpenGraph metadata detected on ${hostname}.`,
      affectedElements: [primaryFont, darkSwatch.hex],
      suggestion: "Continue auditing interactive modal states and dark-mode contrast inversions.",
    });
  }

  const toneTags = inferWebsiteToneTags(title, description, bodyText, palette);
  const sourceKind = totalTokens >= 4 || bodyText.length > 180 ? "live-html-css" : "spa-metadata-shell";

  const report: BrandCoherenceReport = {
    id: `coherence-web-${hostname}-${Date.now()}`,
    projectId: hostname,
    overallScore,
    grade,
    categoryScores: {
      colorConsistency: colorScore,
      typographyConsistency: typographyScore,
      visualConsistency: visualScore,
      personalityAlignment: positioningScore,
    },
    criteriaBreakdown: [
      {
        name: "Luminance Contrast & Color Harmony",
        score: colorScore,
        weight: 30,
        explanation: `Extracted ${totalTokens} live color token(s) from ${hostname}'s HTML & ${discoveredStylesheets.length} CSS link(s); peak dark/light contrast ${baseContrast}:1.`,
      },
      {
        name: "Typographic Classification Rhythm",
        score: typographyScore,
        weight: 25,
        explanation:
          detectedFonts.length > 0
            ? `Detected live font family signal(s): ${detectedFonts.slice(0, 3).join(", ")} across display and body tokens.`
            : `Only system fallback fonts exposed in static HTML/CSS (custom fonts may hydrate client-side).`,
      },
      {
        name: "Visual Spatial Uniformity",
        score: visualScore,
        weight: 25,
        explanation: `Observed ${imgTags.length} <img> element(s), ${svgCount} <svg> mark(s), ${altCoveragePercent}% alt-text coverage${ogImageUrl ? ", and an OpenGraph hero preview" : ""}.`,
      },
      {
        name: "Brand Brain Positioning Alignment",
        score: positioningScore,
        weight: 20,
        explanation: `Evaluated <title>, H1 headline, and meta description clarity on ${hostname} (${hasOpenGraph ? "OpenGraph tags present" : "basic HTML metadata"}).`,
      },
    ],
    conflicts,
    actionableSuggestions: [
      {
        title: accentContrast < 4.5 ? "Boost Primary Accent Contrast" : "Lock Brand Theme Metadata",
        action:
          accentContrast < 4.5
            ? `Adjust ${accentSwatch.hex} contrast against ${bgSwatch.hex} (currently ${accentContrast}:1) to reach WCAG AA ≥ 4.5:1.`
            : `Ensure <meta name="theme-color" content="${accentSwatch.hex}" /> and CSS custom properties stay synced across landing & app routes.`,
        impact: "High Impact",
      },
      {
        title: "Verify Webfont Loading Strategy",
        action:
          detectedFonts.length >= 2
            ? `Audit optical weight pairing between ${primaryFont} and ${secondaryFont} with font-display: swap.`
            : `Expose explicit webfont declarations for display headlines so fallback fonts do not cause layout shift (CLS).`,
        impact: "Medium Impact",
      },
      {
        title: "Sync Website Tokens to AGIX Workspace",
        action: `Apply ${palette.slice(0, 4).map((p) => p.hex).join(" · ")} to ${activeProjectName || "your project"} or compare against baseline in Direction Clash.`,
        impact: "Quick Polish",
      },
    ],
    generatedAt: new Date().toISOString(),
  };

  return {
    url,
    finalUrl,
    hostname,
    title,
    description,
    faviconUrl,
    ogImageUrl,
    headlineSample,
    bodySample,
    palette,
    primaryFont,
    secondaryFont,
    detectedFonts,
    toneTags,
    telemetry: {
      cssCount: discoveredStylesheets.length,
      imageCount: imgTags.length,
      svgCount,
      altCoveragePercent,
      hasThemeColorMeta: hasThemeMeta,
      hasOpenGraph,
      totalColorTokens: totalTokens,
      sourceKind,
    },
    report,
  };
}
