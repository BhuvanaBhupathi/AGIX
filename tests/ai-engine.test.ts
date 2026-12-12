import test from "node:test";
import assert from "node:assert/strict";
import {
  hexToRgb,
  rgbToHsl,
  calculateContrastRatio,
  generateVisualDNA,
  queryBoard,
  buildImageColorSuggestions,
  analyzeReference,
  runBrandCoherenceCheck,
  compareDirections,
  generateCreativeAlternatives,
  generateBlueprintFromBrief,
} from "../src/lib/intelligence/ai-engine";
import { isSupabaseConfigured, getDataModeInfo } from "../src/lib/data-mode";
import { assertOwnership, resolveAuthenticatedUser } from "../src/lib/api-auth";
import { analyzeWebsiteHtml, extractStylesheetLinks } from "../src/lib/intelligence/website-analyzer";
import type { BrandProject } from "../src/lib/data";

const sampleProject: BrandProject = {
  id: "test-proj",
  name: "ORBLINN",
  client: "Orblinn Studio",
  type: "Brand Identity",
  status: "Active",
  lastEdited: "Just now",
  currentFocus: "Typography",
  tagline: "Warm Editorial",
  visualPreview: {
    fontSpecimen: "Instrument Serif",
    secondaryFont: "Satoshi",
    monogram: "O",
    palette: ["#191918", "#F7F7F4", "#D6C7B0"],
    gridAccent: "12-col",
  },
  canvasObjects: [
    {
      id: "c1",
      type: "color",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      content: { hex: "#8B5CF6" },
    },
    {
      id: "r1",
      type: "reference",
      x: 120,
      y: 0,
      width: 200,
      height: 200,
      content: { title: "Monolith Reference", dominantColor: "#191918" },
    },
  ],
  brandBrain: {
    story: {
      overview: "Minimalist studio",
      mission: "Craft tactile identities",
      coreIdea: "Quiet precision",
    },
    audience: {
      description: "Design directors",
      needs: "Clarity",
      problems: "Sameness",
      motivations: "Craft",
    },
    positioning: {
      statement: "Tactile luxury studio",
      differentiator: "Material intelligence",
      competitiveContext: "Boutique studios",
      opportunity: "Architectural niche",
    },
    personality: {
      traits: ["Restrained", "Tactile", "Editorial"],
      voice: "Calm and deliberate",
    },
    visualDirection: {
      shouldFeelLike: ["Warm paper"],
      shouldNotFeelLike: ["Neon clutter"],
    },
  },
};

test("color math: hexToRgb, rgbToHsl, calculateContrastRatio", () => {
  assert.deepEqual(hexToRgb("#FF8800"), { r: 255, g: 136, b: 0 });
  assert.deepEqual(hexToRgb("#FFF"), { r: 255, g: 255, b: 255 });
  assert.deepEqual(rgbToHsl(255, 0, 0), { h: 0, s: 100, l: 50 });
  const bw = calculateContrastRatio("#000000", "#FFFFFF");
  assert.equal(bw, 21);
});

test("generateVisualDNA extracts palette and font specimens from project", async () => {
  const dna = await generateVisualDNA(sampleProject);
  assert.equal(dna.projectId, "test-proj");
  assert.ok(dna.colorDNA.dominant.length >= 1);
  assert.ok(dna.observedAssetCount >= 1);
});

test("queryBoard handles greetings and reversed arguments safely", async () => {
  const greeting = await queryBoard(sampleProject, [], "hi");
  assert.equal(greeting.sender, "assistant");
  assert.match(greeting.text, /Nebula/i);
  assert.match(greeting.text, /ORBLINN/);

  const reversed = await queryBoard(sampleProject, "color palette" as any, [] as any);
  assert.match(reversed.text, /#191918/);
  assert.ok(reversed.referencedAssets && reversed.referencedAssets.length > 0);
});

test("runBrandCoherenceCheck uses 30/25/25/20 documented formula", async () => {
  const report = await runBrandCoherenceCheck(sampleProject);
  const { colorConsistency, typographyConsistency, visualConsistency, personalityAlignment } =
    report.categoryScores;
  const expectedOverall = Math.round(
    colorConsistency * 0.3 +
      typographyConsistency * 0.25 +
      visualConsistency * 0.25 +
      personalityAlignment * 0.2
  );
  assert.equal(report.overallScore, expectedOverall);
  assert.equal(report.criteriaBreakdown.length, 4);
});

test("analyzeReference, compareDirections, generateCreativeAlternatives, generateBlueprintFromBrief return structured outputs", async () => {
  const refReport = await analyzeReference(
    { id: "ref-1", title: "Brutalist Poster", metadata: { hex: "#191918" } },
    sampleProject
  );
  assert.equal(refReport.referenceTitle, "Brutalist Poster");
  assert.ok(refReport.observedData.dominantColors.length > 0);

  const clash = await compareDirections(sampleProject, ["dir-a", "dir-b"]);
  assert.ok(clash.directions.length >= 2);

  const alts = await generateCreativeAlternatives(sampleProject, { name: "Base" }, "more_minimal");
  assert.ok(alts.alternatives.length >= 1);

  const blueprint = await generateBlueprintFromBrief(
    "Orblinn",
    "ORBLINN",
    "Architectural minimal brand identity"
  );
  assert.ok(blueprint.sections.length >= 10);
});

test("getDataModeInfo returns valid runtime mode structure", () => {
  const info = getDataModeInfo();
  assert.ok(["mock", "firebase", "supabase"].includes(info.mode));
  assert.equal(typeof isSupabaseConfigured, "boolean");
});

test("buildImageColorSuggestions & queryBoard generate present and best color combinations for uploaded pics", async () => {
  const report = buildImageColorSuggestions(
    [
      {
        name: "editorial-poster.png",
        hexes: [
          { hex: "#CC5C33", percentage: 48 },
          { hex: "#191918", percentage: 34 },
          { hex: "#F5EDE4", percentage: 18 },
        ],
      },
    ],
    sampleProject
  );

  assert.equal(report.imageNames[0], "editorial-poster.png");
  assert.equal(report.presentCombination.colors.length, 3);
  assert.equal(report.presentCombination.colors[0].hex, "#CC5C33");
  assert.equal(report.bestCombinations.length, 4);
  report.bestCombinations.forEach((combo) => {
    assert.equal(combo.colors.length, 4);
    combo.colors.forEach((c) => assert.match(c.hex, /^#[0-9A-F]{6}$/));
  });

  const msg = await queryBoard(sampleProject, [], "analyze this pic", {
    attachedImages: [
      {
        name: "product-shot.jpg",
        hexes: [
          { hex: "#3B82F6", percentage: 52 },
          { hex: "#1E293B", percentage: 48 },
        ],
      },
    ],
  });
  assert.ok(msg.colorSuggestions);
  assert.match(msg.text, /Present Color Combination/i);
  assert.match(msg.text, /Best Color Combinations/i);
  assert.equal(msg.colorSuggestions!.bestCombinations.length, 4);
});

test("AG-009: assertOwnership enforces strict tenant isolation and resolveAuthenticatedUser fails closed", async () => {
  assert.equal(assertOwnership("user-abc", "user-abc"), true);
  assert.equal(assertOwnership("user-abc", "user-xyz"), false);
  assert.equal(assertOwnership(null, "user-abc"), false);
  assert.equal(assertOwnership(undefined, "user-abc"), false);
  assert.equal(assertOwnership("", "user-abc"), false);

  const anon = await resolveAuthenticatedUser();
  assert.equal(anon, null);
});

test("analyzeWebsiteHtml extracts live palette, fonts, metadata, and 30/25/25/20 coherence report", () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <title>Hack With Hyderabad 4.0 — Devnovate</title>
        <meta name="description" content="Build next-generation developer products in a 36-hour Hyderabad hackathon." />
        <meta name="theme-color" content="#7C3AED" />
        <meta property="og:image" content="/banner.png" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=Plus+Jakarta+Sans:wght@400;600&display=swap" />
        <link rel="stylesheet" href="/assets/app.css" />
      </head>
      <body>
        <h1>Hack With Hyderabad 4.0</h1>
        <img src="/hero.png" alt="Hackathon stage" />
        <svg viewBox="0 0 24 24"></svg>
      </body>
    </html>
  `;
  const css = `
    :root { --primary: #7C3AED; --bg: #0B0D14; --surface-light: #F8FAFC; --accent: #06B6D4; }
    body { font-family: "Plus Jakarta Sans", sans-serif; color: #F8FAFC; background: #0B0D14; }
  `;
  const sheets = extractStylesheetLinks(html, "https://devnovate.co/event/hack-with-hyderabad-40");
  assert.ok(sheets.includes("https://devnovate.co/assets/app.css"));

  const analysis = analyzeWebsiteHtml({
    url: "https://devnovate.co/event/hack-with-hyderabad-40",
    finalUrl: "https://devnovate.co/event/hack-with-hyderabad-40",
    html,
    cssTexts: [css],
    stylesheetUrls: sheets,
    activeProjectName: "ORBLINN",
    activeProjectPalette: ["#191918", "#8B5CF6", "#38BDF8", "#F8FAFC"],
  });

  assert.equal(analysis.hostname, "devnovate.co");
  assert.equal(analysis.headlineSample, "Hack With Hyderabad 4.0");
  assert.ok(analysis.detectedFonts.some((f) => /Space Grotesk/i.test(f)));
  assert.ok(analysis.palette.some((c) => c.hex === "#7C3AED"));
  assert.equal(analysis.telemetry.imageCount, 1);
  assert.equal(analysis.telemetry.altCoveragePercent, 100);
  assert.equal(analysis.report.criteriaBreakdown.length, 4);
  const expectedOverall = Math.round(
    analysis.report.categoryScores.colorConsistency * 0.3 +
      analysis.report.categoryScores.typographyConsistency * 0.25 +
      analysis.report.categoryScores.visualConsistency * 0.25 +
      analysis.report.categoryScores.personalityAlignment * 0.2
  );
  assert.equal(analysis.report.overallScore, expectedOverall);
});

// Tracked audit gaps (see AUDIT_TRACKER.md)
test.todo("AG-010-E2E: Run interactive browser E2E test for email/Google OAuth signup, login, and protected route redirect");
test.todo("AG-012: Add integration tests for /api/projects, /api/clients, and /api/reviews/[token]");
