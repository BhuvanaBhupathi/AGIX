"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Sparkles,
  Copy,
  Check,
  ChevronDown,
  RotateCcw,
  Palette,
  Info,
  Layers,
  Bookmark,
} from "lucide-react";
import { useProjects } from "@/lib/projects-context";
import type { BrandProject } from "@/lib/data";

export type PaletteType =
  | "Complementary"
  | "Monochromatic"
  | "Analogous"
  | "Triadic"
  | "Tetradic"
  | "Custom";

interface ColorItem {
  hex: string;
  h: number; // 0 - 360
  s: number; // 0 - 100 (HSV saturation)
  v: number; // 0 - 100 (HSV brightness/value)
  l: number; // 0 - 100 (HSL lightness)
  label?: string;
}

export interface CanvaColorWheelProps {
  selectedProject?: BrandProject | null;
}

// ── Color Space Math Helpers (HSV <-> RGB <-> Hex <-> HSL) ───────────────────

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const val = Math.max(0, Math.min(100, v)) / 100;

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let r1 = 0,
    g1 = 0,
    b1 = 0;
  if (hue < 60) [r1, g1, b1] = [c, x, 0];
  else if (hue < 120) [r1, g1, b1] = [x, c, 0];
  else if (hue < 180) [r1, g1, b1] = [0, c, x];
  else if (hue < 240) [r1, g1, b1] = [0, x, c];
  else if (hue < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toLowerCase();
}

function hsvToHex(h: number, s: number, v: number): string {
  const [r, g, b] = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

function hexToRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length === 3 && /^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      parseInt(cleaned[0] + cleaned[0], 16),
      parseInt(cleaned[1] + cleaned[1], 16),
      parseInt(cleaned[2] + cleaned[2], 16),
    ];
  }
  if (cleaned.length === 6 && /^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return null;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return [Math.round(h), Math.round(s), Math.round(v)];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + hue / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) =>
    light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

function hsvToLightness(s: number, v: number): number {
  const sn = s / 100;
  const vn = v / 100;
  const l = vn * (1 - sn / 2);
  return Math.round(l * 100);
}

/** Generate a 7-step tint-to-shade scale (like Canva's output sheet) for any hex color */
function buildShadeScale(hex: string): { hex: string; lightness: number }[] {
  const rgb = hexToRgb(hex);
  if (!rgb) return [];
  const [h, s] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const lightnessStops = [88, 76, 62, 48, 36, 24, 13];
  return lightnessStops.map((l) => ({
    hex: hslToHex(h, Math.max(12, Math.min(92, s)), l).toUpperCase(),
    lightness: l,
  }));
}

export function CanvaColorWheel({ selectedProject }: CanvaColorWheelProps) {
  const { projects, applyPaletteToProject, saveToLibrary } = useProjects();
  const targetProject = selectedProject || projects[0] || null;

  // Base Color in HSV: #727d8d = H: 216, S: 19%, V: 55%
  const [baseH, setBaseH] = useState<number>(216);
  const [baseS, setBaseS] = useState<number>(19);
  const [baseV, setBaseV] = useState<number>(55);
  const [hexInput, setHexInput] = useState<string>("#727d8d");

  const [paletteType, setPaletteType] = useState<PaletteType>("Complementary");
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [showCombinations, setShowCombinations] = useState<boolean>(true);

  const wheelRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [isDraggingWheel, setIsDraggingWheel] = useState<boolean>(false);
  const [isDraggingRing, setIsDraggingRing] = useState<boolean>(false);

  // Close dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        isDropdownOpen &&
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [isDropdownOpen]);

  const updateBaseColor = useCallback((h: number, s: number, v: number) => {
    const clampedH = ((Math.round(h) % 360) + 360) % 360;
    const clampedS = Math.max(0, Math.min(100, Math.round(s)));
    const clampedV = Math.max(5, Math.min(100, Math.round(v)));
    setBaseH(clampedH);
    setBaseS(clampedS);
    setBaseV(clampedV);
    setHexInput(hsvToHex(clampedH, clampedS, clampedV));
  }, []);

  const handleHexInputChange = (val: string) => {
    setHexInput(val);
    const rgb = hexToRgb(val);
    if (rgb) {
      const [h, s, v] = rgbToHsv(rgb[0], rgb[1], rgb[2]);
      setBaseH(h);
      setBaseS(s);
      setBaseV(Math.max(5, v));
    }
  };

  const makeEntry = useCallback(
    (h: number, s: number, v: number, label: string): ColorItem => {
      const normH = ((Math.round(h) % 360) + 360) % 360;
      const normS = Math.max(0, Math.min(100, Math.round(s)));
      const normV = Math.max(5, Math.min(100, Math.round(v)));
      return {
        hex: hsvToHex(normH, normS, normV),
        h: normH,
        s: normS,
        v: normV,
        l: hsvToLightness(normS, normV),
        label,
      };
    },
    []
  );

  const palette = useMemo<ColorItem[]>(() => {
    const base = makeEntry(baseH, baseS, baseV, "Primary");

    switch (paletteType) {
      case "Complementary":
        return [base, makeEntry(baseH + 180, baseS, baseV, "Complementary")];

      case "Monochromatic": {
        const darkV = Math.max(18, baseV - 30);
        const lightV = Math.min(96, baseV + 30);
        const midS = Math.min(100, baseS + 20);
        return [
          base,
          makeEntry(baseH, Math.min(100, baseS + 10), darkV, "Dark Shade"),
          makeEntry(baseH, Math.max(8, baseS - 12), lightV, "Soft Tint"),
          makeEntry(baseH, midS, Math.max(25, baseV - 10), "Deep Tone"),
        ];
      }

      case "Analogous":
        return [
          makeEntry(baseH - 30, baseS, baseV, "Analogous -30°"),
          base,
          makeEntry(baseH + 30, baseS, baseV, "Analogous +30°"),
        ];

      case "Triadic":
        return [
          base,
          makeEntry(baseH + 120, baseS, baseV, "Triadic +120°"),
          makeEntry(baseH + 240, baseS, baseV, "Triadic +240°"),
        ];

      case "Tetradic":
        return [
          base,
          makeEntry(baseH + 90, baseS, baseV, "Tetradic +90°"),
          makeEntry(baseH + 180, baseS, baseV, "Tetradic +180°"),
          makeEntry(baseH + 270, baseS, baseV, "Tetradic +270°"),
        ];

      case "Custom":
      default:
        return [
          base,
          makeEntry(
            baseH + 45,
            Math.max(15, baseS - 10),
            Math.min(95, baseV + 12),
            "Accent 1"
          ),
          makeEntry(
            baseH + 180,
            baseS,
            Math.min(92, baseV + 15),
            "Accent 2"
          ),
        ];
    }
  }, [baseH, baseS, baseV, paletteType, makeEntry]);

  // Build shade scale rows + companion neutral row (matching Canva's combination output sheet)
  const combinationRows = useMemo(() => {
    const colorRows = palette.map((item) => ({
      title: `${item.label || "Swatch"} Scale`,
      baseHex: item.hex.toUpperCase(),
      shades: buildShadeScale(item.hex),
    }));

    // Neutral companion ramp subtly tinted toward base hue
    const neutralStops = [94, 82, 68, 52, 38, 25, 14];
    const neutralRow = {
      title: "Balanced Neutral Companion",
      baseHex: hslToHex(baseH, 8, 52).toUpperCase(),
      shades: neutralStops.map((l) => ({
        hex: hslToHex(baseH, 8, l).toUpperCase(),
        lightness: l,
      })),
    };

    return [...colorRows, neutralRow];
  }, [palette, baseH]);

  // Pre-built ready-to-apply UI / Brand pairing combinations
  const brandPairings = useMemo(() => {
    const row0 = combinationRows[0]?.shades || [];
    const row1 = combinationRows[1]?.shades || row0;
    const neutral = combinationRows[combinationRows.length - 1]?.shades || [];

    const lightBg = row0[0]?.hex || "#F8FAFC";
    const softTint = row1[0]?.hex || "#F1F5F9";
    const darkInk = neutral[6]?.hex || "#191918";
    const mutedInk = neutral[3]?.hex || "#64748B";
    const primary = palette[0]?.hex.toUpperCase() || "#727D8D";
    const accent = palette[1]?.hex.toUpperCase() || "#8D8272";
    const deepSurface = row0[5]?.hex || "#1E293B";

    return [
      {
        name: "Editorial Light Canvas",
        bg: lightBg,
        surface: "#FFFFFF",
        ink: darkInk,
        accent: primary,
        badgeBg: accent,
      },
      {
        name: "Deep Contrast Monolith",
        bg: darkInk,
        surface: deepSurface,
        ink: "#FFFFFF",
        accent: row1[1]?.hex || accent,
        badgeBg: primary,
      },
      {
        name: "Soft Tinted Split",
        bg: softTint,
        surface: lightBg,
        ink: row0[6]?.hex || darkInk,
        accent: accent,
        badgeBg: primary,
      },
      {
        name: "Minimal Neutral Studio",
        bg: neutral[0]?.hex || "#F4F5F6",
        surface: neutral[1]?.hex || "#E2E4E7",
        ink: darkInk,
        accent: primary,
        badgeBg: mutedInk,
      },
    ];
  }, [combinationRows, palette]);

  // Wheel & ring pointer math
  const handleWheelPointer = useCallback(
    (clientX: number, clientY: number) => {
      if (!wheelRef.current) return;
      const rect = wheelRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const maxRadius = rect.width / 2 - 8;

      const dx = clientX - centerX;
      const dy = clientY - centerY;

      let angleRad = Math.atan2(dy, dx) + Math.PI / 2;
      if (angleRad < 0) angleRad += 2 * Math.PI;
      const deg = Math.round((angleRad * 180) / Math.PI) % 360;

      const dist = Math.sqrt(dx * dx + dy * dy);
      const sat = Math.min(100, Math.max(0, Math.round((dist / maxRadius) * 100)));

      updateBaseColor(deg, sat, baseV);
    },
    [baseV, updateBaseColor]
  );

  const handleRingPointer = useCallback(
    (clientX: number, clientY: number) => {
      if (!ringRef.current) return;
      const rect = ringRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = clientX - centerX;
      const dy = clientY - centerY;

      let angleRad = Math.atan2(dy, dx) + Math.PI / 2;
      if (angleRad < 0) angleRad += 2 * Math.PI;
      const deg = (angleRad * 180) / Math.PI;
      const halfArcDeg = deg <= 180 ? deg : 360 - deg;
      const newV = Math.round(100 - (halfArcDeg / 180) * 90);

      updateBaseColor(baseH, baseS, newV);
    },
    [baseH, baseS, updateBaseColor]
  );

  useEffect(() => {
    if (!isDraggingWheel && !isDraggingRing) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (isDraggingWheel) handleWheelPointer(e.clientX, e.clientY);
      else if (isDraggingRing) handleRingPointer(e.clientX, e.clientY);
    };
    const handlePointerUp = () => {
      setIsDraggingWheel(false);
      setIsDraggingRing(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [isDraggingWheel, isDraggingRing, handleWheelPointer, handleRingPointer]);

  const handleCopySingle = (hex: string) => {
    const upper = hex.toUpperCase();
    navigator.clipboard.writeText(upper);
    setCopiedHex(upper);
    setTimeout(() => setCopiedHex(null), 1600);
  };

  const handleCopyAll = () => {
    const allHex = palette.map((c) => c.hex.toUpperCase()).join(", ");
    navigator.clipboard.writeText(allHex);
    setSuccessToast(`Copied ${palette.length} color codes (${allHex})!`);
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const handleUseColorPalette = () => {
    setShowCombinations(true);
    if (targetProject) {
      const colors = palette.map((c, i) => ({
        hex: c.hex.toUpperCase(),
        label: c.label || `Harmony ${i + 1}`,
      }));
      applyPaletteToProject(targetProject.id, {
        name: `${paletteType} Harmony Palette`,
        colors,
      });
      setSuccessToast(
        `Applied "${paletteType} Harmony Palette" to ${targetProject.name} and generated full color combinations below!`
      );
    } else {
      setSuccessToast("Generated full color combination sheet below!");
    }
    setTimeout(() => setSuccessToast(null), 3500);
    setTimeout(() => {
      sheetRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 80);
  };

  const handleSaveCombinationsToLibrary = () => {
    const allSwatches = palette.map((c) => ({
      hex: c.hex.toUpperCase(),
      name: c.label || "Harmony",
    }));
    saveToLibrary({
      type: "palette",
      name: `${paletteType} Combination (${palette[0].hex.toUpperCase()})`,
      source: "Color Lab · Wheel Combinations",
      notes: `Generated shade scales & UI pairings from ${palette.map((c) => c.hex.toUpperCase()).join(", ")}`,
      content: {
        colors: allSwatches,
        harmony: paletteType,
        shadeRows: combinationRows,
      },
    });
    setSuccessToast("Saved full color combination set to your Library!");
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const wheelSize = 300;
  const maxHandleRadius = wheelSize / 2 - 8;

  const getNodePos = (h: number, s: number) => {
    const center = wheelSize / 2;
    const dist = (Math.max(0, Math.min(100, s)) / 100) * maxHandleRadius;
    const rad = ((h - 90) * Math.PI) / 180;
    return {
      x: center + dist * Math.cos(rad),
      y: center + dist * Math.sin(rad),
    };
  };

  const baseNode = getNodePos(baseH, baseS);

  const ringDeg = ((100 - baseV) / 90) * 180;
  const ringRad = ((ringDeg - 90) * Math.PI) / 180;
  const ringRadius = wheelSize / 2 + 16;
  const ringCenter = ringRadius + 10;
  const ringKnobX = ringCenter + ringRadius * Math.cos(ringRad);
  const ringKnobY = ringCenter + ringRadius * Math.sin(ringRad);

  const currentHexUpper = hsvToHex(baseH, baseS, baseV).toUpperCase();

  return (
    <div className="relative space-y-8 max-w-6xl mx-auto select-none">
      {/* Dynamic subtle ambient glow reflecting the active selected color */}
      <div
        className="pointer-events-none absolute -top-24 right-0 -z-10 h-96 w-96 rounded-full blur-3xl opacity-25 transition-colors duration-300"
        style={{ backgroundColor: currentHexUpper }}
      />
      <div
        className="pointer-events-none absolute top-72 -left-20 -z-10 h-80 w-80 rounded-full blur-3xl opacity-20 transition-colors duration-300"
        style={{ backgroundColor: palette[1]?.hex || currentHexUpper }}
      />

      {/* Toast Feedback */}
      {successToast && (
        <div className="bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 rounded-2xl text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-between shadow-2xs animate-fade-in">
          <div className="flex items-center gap-2">
            <Check size={14} className="text-emerald-500" />
            <span>{successToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            className="text-emerald-600 dark:text-emerald-400"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Main Two-Column Picker ────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-5 space-y-6 pt-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50/80 dark:bg-white/[0.04] border border-purple-200/60 dark:border-white/[0.08] text-[11px] font-mono text-[#6D28D9] dark:text-[#C4B5FD] shadow-2xs backdrop-blur-sm">
            <span
              className="h-2 w-2 rounded-full animate-pulse"
              style={{ backgroundColor: currentHexUpper }}
            />
            <Palette size={12} />
            <span>Color Theory & Combination Generator</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-ink">
              Color wheel
            </h1>
            <p className="text-base text-ink-secondary dark:text-slate-400 leading-relaxed max-w-md">
              Pick a color and harmony rule, then click{" "}
              <strong className="text-ink">Use color palette</strong> to generate ready-to-use color combinations and shade ramps.
            </p>
          </div>

          <div className="p-5 rounded-[24px] border border-border-subtle bg-surface shadow-subtle space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-ink">
              <Info size={14} className="text-[#8B5CF6]" />
              <span>About {paletteType} Colors</span>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {paletteType === "Complementary" &&
                "Complementary colors sit directly opposite each other on the color wheel (180°). This high-contrast pairing creates striking visual tension and vibrant focal points."}
              {paletteType === "Monochromatic" &&
                "Monochromatic palettes use a single hue with variations in lightness and saturation. This delivers a clean, cohesive, and deeply sophisticated brand aesthetic."}
              {paletteType === "Analogous" &&
                "Analogous colors sit side-by-side on the wheel (±30°). They match effortlessly, creating calm, harmonious, and naturally pleasing visual flow."}
              {paletteType === "Triadic" &&
                "Triadic schemes use three colors spaced evenly at 120° angles around the wheel. They offer vibrant contrast while preserving visual balance."}
              {paletteType === "Tetradic" &&
                "Tetradic (double complementary) schemes combine four colors formed by two complementary pairs (90°). Rich, diverse, and full of design possibilities."}
              {paletteType === "Custom" &&
                "Freely customize your palette tones to match specific brand guidelines or experimental aesthetic palettes."}
            </p>

            {targetProject && (
              <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs">
                <span className="text-[11px] font-mono text-ink-tertiary">
                  Target Workspace:
                </span>
                <span className="font-semibold text-ink font-mono">
                  {targetProject.name}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Interactive Wheel + Inputs */}
        <div className="lg:col-span-7 rounded-[28px] border border-border-subtle bg-surface shadow-lifted p-6 sm:p-8 space-y-8">
          {/* 1. Interactive HSV Wheel + Outer Brightness Ring */}
          <div className="flex flex-col items-center justify-center">
            <div
              ref={ringRef}
              onPointerDown={(e) => {
                setIsDraggingRing(true);
                handleRingPointer(e.clientX, e.clientY);
              }}
              className="relative flex items-center justify-center rounded-full cursor-pointer touch-none"
              style={{
                width: `${ringCenter * 2}px`,
                height: `${ringCenter * 2}px`,
                background:
                  "conic-gradient(from 0deg, #ffffff 0deg, #888888 90deg, #111111 180deg, #888888 270deg, #ffffff 360deg)",
                padding: "10px",
              }}
              title={`Drag outer ring to adjust brightness (${baseV}%)`}
            >
              <div
                className="relative rounded-full bg-surface flex items-center justify-center p-2 pointer-events-none"
                style={{
                  width: `${wheelSize + 16}px`,
                  height: `${wheelSize + 16}px`,
                }}
              >
                <div
                  ref={wheelRef}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setIsDraggingWheel(true);
                    handleWheelPointer(e.clientX, e.clientY);
                  }}
                  className="pointer-events-auto relative cursor-crosshair rounded-full shadow-2xl touch-none"
                  style={{
                    width: `${wheelSize}px`,
                    height: `${wheelSize}px`,
                  }}
                >
                  <div
                    className="absolute inset-0 rounded-full overflow-hidden"
                    style={{
                      background: `
                        conic-gradient(
                          from 0deg,
                          #ff0000 0deg,
                          #ffff00 60deg,
                          #00ff00 120deg,
                          #00ffff 180deg,
                          #0000ff 240deg,
                          #ff00ff 300deg,
                          #ff0000 360deg
                        )
                      `,
                    }}
                  >
                    <div
                      className="absolute inset-0 rounded-full"
                      style={{
                        background:
                          "radial-gradient(circle closest-side, rgba(255,255,255,1) 0%, rgba(255,255,255,0) 100%)",
                      }}
                    />
                    <div
                      className="absolute inset-0 rounded-full pointer-events-none"
                      style={{
                        backgroundColor: `rgba(0, 0, 0, ${1 - baseV / 100})`,
                      }}
                    />
                  </div>

                  {/* Secondary Harmony Handles */}
                  {palette.slice(1).map((color, idx) => {
                    const nodePos = getNodePos(color.h, color.s);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          updateBaseColor(color.h, color.s, color.v);
                        }}
                        title={`${color.label}: ${color.hex.toUpperCase()} (click to make base)`}
                        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md transition-transform hover:scale-125 cursor-pointer"
                        style={{
                          left: `${nodePos.x}px`,
                          top: `${nodePos.y}px`,
                          width: "16px",
                          height: "16px",
                          backgroundColor: color.hex,
                        }}
                      />
                    );
                  })}

                  {/* Primary Active Handle */}
                  <div
                    className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 rounded-full border-[3.5px] border-white flex items-center justify-center"
                    style={{
                      left: `${baseNode.x}px`,
                      top: `${baseNode.y}px`,
                      width: "28px",
                      height: "28px",
                      boxShadow:
                        "0 0 10px rgba(0,0,0,0.55), inset 0 0 4px rgba(0,0,0,0.3)",
                    }}
                  >
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: currentHexUpper }}
                    />
                  </div>
                </div>
              </div>

              {/* Outer Ring Knob */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setIsDraggingRing(true);
                  handleRingPointer(e.clientX, e.clientY);
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white border-2 border-stone-800 shadow-lg cursor-grab active:cursor-grabbing"
                style={{
                  left: `${ringKnobX}px`,
                  top: `${ringKnobY}px`,
                }}
                title={`Brightness: ${baseV}%`}
              />
            </div>

            {/* Brightness Slider Bar */}
            <div className="w-64 mt-5 flex items-center gap-3">
              <span className="text-[10px] font-mono text-ink-tertiary">
                Dark
              </span>
              <input
                type="range"
                min={5}
                max={100}
                value={baseV}
                onChange={(e) =>
                  updateBaseColor(baseH, baseS, Number(e.target.value))
                }
                aria-label="Color brightness"
                className="flex-1 h-1.5 bg-stone-200 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#8B5CF6]"
              />
              <span className="text-[10px] font-mono text-ink-tertiary">
                Light ({baseV}%)
              </span>
            </div>
          </div>

          {/* 2. Pick a color */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-ink">
              1. Pick a color
            </label>
            <div className="flex items-center gap-3">
              <div
                className="h-11 w-11 rounded-full border border-black/15 dark:border-white/20 shadow-sm shrink-0 transition-colors"
                style={{ backgroundColor: currentHexUpper }}
              />
              <div className="relative flex-1">
                <input
                  type="text"
                  value={hexInput}
                  onChange={(e) => handleHexInputChange(e.target.value)}
                  onBlur={() => setHexInput(hsvToHex(baseH, baseS, baseV))}
                  placeholder="#727d8d"
                  className="w-full px-4 py-3 rounded-2xl border border-border-subtle bg-surface-subtle font-mono text-sm font-semibold text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-[#8B5CF6] transition-colors text-center shadow-2xs"
                />
              </div>
            </div>
          </div>

          {/* 3. Choose a palette type */}
          <div className="space-y-2 relative" ref={dropdownRef}>
            <label className="block text-xs font-semibold text-ink">
              2. Choose a palette type
            </label>

            <div className="relative">
              <button
                type="button"
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="w-full flex items-center justify-between px-4 py-3 rounded-2xl border border-border-subtle bg-surface hover:border-[#8B5CF6]/50 text-xs sm:text-sm font-medium text-ink transition-all shadow-2xs"
              >
                <span>{paletteType}</span>
                <ChevronDown
                  size={16}
                  className={`text-ink-tertiary transition-transform duration-200 ${
                    isDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-border-subtle bg-surface shadow-lifted py-2 overflow-hidden animate-fade-in">
                  {(
                    [
                      "Complementary",
                      "Monochromatic",
                      "Analogous",
                      "Triadic",
                      "Tetradic",
                      "Custom",
                    ] as PaletteType[]
                  ).map((type) => {
                    const isSelected = paletteType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          setPaletteType(type);
                          setIsDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-4 py-2.5 text-xs sm:text-sm transition-colors ${
                          isSelected
                            ? "bg-stone-100 dark:bg-white/[0.08] text-ink font-semibold"
                            : "text-ink-secondary hover:text-ink hover:bg-stone-50 dark:hover:bg-white/[0.04]"
                        }`}
                      >
                        <span>{type}</span>
                        {isSelected && (
                          <Check size={15} className="text-[#8B5CF6]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. Horizontal Palette Preview Bar */}
            <div className="pt-2">
              <div className="flex h-20 sm:h-24 w-full rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 shadow-md">
                {palette.map((color, idx) => {
                  const hexUpper = color.hex.toUpperCase();
                  const isCopied = copiedHex === hexUpper;
                  const isLight = color.l > 60;

                  return (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => handleCopySingle(hexUpper)}
                      className="group relative flex-1 h-full flex flex-col justify-end p-2.5 sm:p-3 transition-transform cursor-pointer hover:opacity-95 text-left"
                      style={{
                        backgroundColor: hexUpper,
                        color: isLight ? "#191918" : "#FFFFFF",
                      }}
                      title={`Click to copy ${hexUpper}`}
                    >
                      <div className="flex items-center justify-between w-full font-mono text-[11px] sm:text-xs font-bold tracking-tight">
                        <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-white backdrop-blur-sm text-[10px] sm:text-xs">
                          {isCopied ? "COPIED!" : hexUpper}
                        </span>
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity">
                          <Copy size={12} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap justify-between items-center gap-2 pt-2 px-1 text-[11px] font-mono text-ink-tertiary">
                <div className="flex flex-wrap gap-4">
                  {palette.map((c, i) => (
                    <span key={i}>
                      {c.label}:{" "}
                      <strong className="text-ink">{c.hex.toUpperCase()}</strong>
                    </span>
                  ))}
                </div>
                <span>Click swatch to copy</span>
              </div>
            </div>

            {/* 5. Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-3">
              <button
                type="button"
                onClick={handleUseColorPalette}
                className="w-full sm:flex-1 py-3 px-6 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 active:scale-[0.99]"
              >
                <Sparkles size={16} />
                <span>Use color palette</span>
              </button>

              <button
                type="button"
                onClick={handleCopyAll}
                className="w-full sm:w-auto py-3 px-5 rounded-2xl border border-border-subtle bg-surface hover:bg-stone-100 dark:hover:bg-white/[0.06] text-ink font-semibold text-sm transition-all shadow-2xs flex items-center justify-center gap-2"
              >
                <Copy size={15} />
                <span>Copy Hex Codes</span>
              </button>

              <button
                type="button"
                onClick={() => updateBaseColor(216, 19, 55)}
                title="Reset to default #727d8d"
                className="p-3 rounded-2xl border border-border-subtle bg-surface hover:bg-stone-100 dark:hover:bg-white/[0.06] text-ink-tertiary hover:text-ink transition-all shadow-2xs"
              >
                <RotateCcw size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Generated Custom Palette & Color Combinations Sheet (matching Canva's post-click sheet) ── */}
      {showCombinations && (
        <div
          ref={sheetRef}
          className="rounded-[28px] border border-border-subtle bg-surface shadow-lifted p-6 sm:p-8 space-y-8 animate-fade-in"
        >
          {/* Sheet Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border-subtle">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Layers size={15} className="text-[#8B5CF6]" />
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-ink">
                  Your custom palette is ready — Color Combinations & Shades
                </h2>
              </div>

              {/* Base Harmony Hex Pill Badges (just like Canva 00:22) */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {palette.map((item, i) => {
                  const hexUpper = item.hex.toUpperCase();
                  return (
                    <button
                      type="button"
                      key={i}
                      onClick={() => handleCopySingle(hexUpper)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-black/10 dark:border-white/15 font-mono text-xs font-bold shadow-2xs transition-transform hover:scale-105 cursor-pointer"
                      style={{
                        backgroundColor: hexUpper,
                        color: item.l > 60 ? "#191918" : "#FFFFFF",
                      }}
                      title={`Click to copy ${hexUpper}`}
                    >
                      <span>{copiedHex === hexUpper ? "COPIED" : hexUpper}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveCombinationsToLibrary}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-border-subtle bg-surface-subtle hover:border-[#8B5CF6]/50 text-xs font-semibold text-ink transition-all shrink-0 cursor-pointer"
            >
              <Bookmark size={14} className="text-[#8B5CF6]" />
              <span>Save Combinations to Library</span>
            </button>
          </div>

          {/* 7-Step Tint & Shade Matrix Rows (Primary + Harmonies + Neutral Companion) */}
          <div className="space-y-6">
            {combinationRows.map((row, rIdx) => (
              <div key={rIdx} className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-ink-tertiary">
                  <span>{row.title}</span>
                  <span>Seed: {row.baseHex}</span>
                </div>

                <div className="grid grid-cols-7 gap-2 sm:gap-2.5">
                  {row.shades.map((shade, sIdx) => {
                    const isCopied = copiedHex === shade.hex;
                    return (
                      <button
                        type="button"
                        key={sIdx}
                        onClick={() => handleCopySingle(shade.hex)}
                        className="group flex flex-col items-center gap-1.5 text-center cursor-pointer"
                        title={`Click to copy ${shade.hex}`}
                      >
                        <div
                          className="w-full aspect-square sm:aspect-[4/3] rounded-xl border border-black/10 dark:border-white/10 shadow-2xs transition-transform duration-150 group-hover:scale-105 flex items-center justify-center"
                          style={{ backgroundColor: shade.hex }}
                        >
                          <span
                            className={`opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/40 text-white`}
                          >
                            {isCopied ? "✓" : "COPY"}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] sm:text-[11px] font-medium text-ink-secondary group-hover:text-ink">
                          {isCopied ? "COPIED" : shade.hex}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Practical Brand / UI Color Combination Cards */}
          <div className="pt-4 border-t border-border-subtle space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">
                Ready-to-Use Color Combinations
              </h3>
              <span className="text-[11px] font-mono text-ink-tertiary">
                Click any hex badge to copy
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {brandPairings.map((combo, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-border-subtle overflow-hidden shadow-2xs flex flex-col justify-between"
                  style={{ backgroundColor: combo.bg, color: combo.ink }}
                >
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold tracking-tight">
                        {combo.name}
                      </span>
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: combo.accent }}
                      />
                    </div>
                    <div
                      className="rounded-xl p-3 space-y-2 border border-black/5"
                      style={{ backgroundColor: combo.surface }}
                    >
                      <p className="text-[11px] font-semibold">
                        Display Headline
                      </p>
                      <span
                        className="inline-block px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold text-white"
                        style={{ backgroundColor: combo.accent }}
                      >
                        Primary Action
                      </span>
                    </div>
                  </div>

                  {/* Hex strip footer */}
                  <div className="px-3 py-2 bg-black/5 dark:bg-black/25 flex flex-wrap gap-1.5 text-[10px] font-mono">
                    {[combo.bg, combo.accent, combo.ink].map((hx, hi) => (
                      <button
                        type="button"
                        key={hi}
                        onClick={() => handleCopySingle(hx)}
                        className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-black/40 text-ink hover:bg-white cursor-pointer"
                      >
                        {copiedHex === hx.toUpperCase() ? "✓" : hx.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
