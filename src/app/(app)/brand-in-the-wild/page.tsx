"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  Sun,
  Moon,
  Copy,
  Check,
  Globe,
  Smartphone,
  CreditCard,
  Package,
  Instagram,
  Frame,
  Presentation,
  Mail,
  LayoutGrid,
} from "lucide-react";
import { useProjects } from "@/lib/projects-context";
import { BrandProject } from "@/lib/data";
import { ProjectSelectorHeader } from "@/components/intelligence/ProjectSelectorHeader";

type MockupKey =
  | "all"
  | "website"
  | "mobile"
  | "cards"
  | "packaging"
  | "social"
  | "poster"
  | "slides"
  | "stationery";

const MOCKUP_TABS: { id: MockupKey; label: string; icon: React.ComponentType<any> }[] = [
  { id: "all", label: "All 8 Mockups", icon: LayoutGrid },
  { id: "website", label: "1. Website", icon: Globe },
  { id: "mobile", label: "2. Mobile App", icon: Smartphone },
  { id: "cards", label: "3. Business Cards", icon: CreditCard },
  { id: "packaging", label: "4. Packaging", icon: Package },
  { id: "social", label: "5. Social Media", icon: Instagram },
  { id: "poster", label: "6. Exhibition Poster", icon: Frame },
  { id: "slides", label: "7. Pitch Slide", icon: Presentation },
  { id: "stationery", label: "8. Stationery", icon: Mail },
];

export default function BrandInTheWildPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-xs text-ink-tertiary">Loading Brand in the Wild...</div>}>
      <BrandInTheWildView />
    </React.Suspense>
  );
}

function BrandInTheWildView() {
  const searchParams = useSearchParams();
  const requestedProjectId = searchParams.get("projectId") || searchParams.get("project");
  const { projects } = useProjects();

  const [selectedProject, setSelectedProject] = useState<BrandProject | null>(() => {
    if (requestedProjectId) {
      const found = projects.find((p) => p.id === requestedProjectId);
      if (found) return found;
    }
    return projects.length > 0 ? projects[0] : null;
  });

  useEffect(() => {
    if (!selectedProject && projects.length > 0) {
      const match = requestedProjectId
        ? projects.find((p) => p.id === requestedProjectId)
        : null;
      setSelectedProject(match || projects[0]);
    }
  }, [projects, selectedProject, requestedProjectId]);

  const [isDarkMode, setIsDarkMode] = useState(false);
  const [activeFilter, setActiveFilter] = useState<MockupKey>("all");
  const [copied, setCopied] = useState(false);

  // Live editable brand preview overrides
  const [customHeadline, setCustomHeadline] = useState("");
  const [customNarrative, setCustomNarrative] = useState("");
  const [customCta, setCustomCta] = useState("Explore Collection");
  const [customAccent, setCustomAccent] = useState("");

  // Sync defaults cleanly when switching project
  useEffect(() => {
    if (!selectedProject) return;
    setCustomHeadline(
      selectedProject.brandBrain?.story?.coreIdea ||
        `Crafted clarity for ${selectedProject.name}.`
    );
    setCustomNarrative(
      selectedProject.brandBrain?.positioning?.statement ||
        `${selectedProject.name} unites material permanence and architectural restraint across digital and physical experiences.`
    );
    setCustomAccent(selectedProject.visualPreview?.palette?.[1] || "#C8A46B");
  }, [selectedProject]);

  const brandName = selectedProject?.name || "ORBLINN";
  const monogram = selectedProject?.visualPreview?.monogram || brandName[0] || "O";
  const tagline = selectedProject?.tagline || "ARCHITECTURAL IDENTITY";
  const headFont = selectedProject?.visualPreview?.fontSpecimen || "Instrument Serif";
  const bodyFont = selectedProject?.visualPreview?.secondaryFont || "Satoshi";
  const rawPalette =
    selectedProject?.visualPreview?.palette && selectedProject.visualPreview.palette.length >= 2
      ? selectedProject.visualPreview.palette
      : ["#191918", "#C8A46B", "#E6DFD3", "#FBF8F3"];

  const accent = customAccent || rawPalette[1] || "#C8A46B";
  const ground = isDarkMode ? "#10121A" : "#F9F7F2";
  const surfaceCard = isDarkMode ? "#171A26" : "#FFFFFF";
  const inkColor = isDarkMode ? "#F8FAFC" : "#222220";
  const mutedInk = isDarkMode ? "#94A3B8" : "#6B675E";

  const handleCopyTokens = () => {
    const tokens = [
      `/* ${brandName} Brand-in-the-Wild Design Tokens */`,
      `--brand-primary: ${rawPalette[0] || "#191918"};`,
      `--brand-accent: ${accent};`,
      `--brand-surface: ${ground};`,
      `--font-headline: '${headFont}', serif;`,
      `--font-body: '${bodyFont}', sans-serif;`,
    ].join("\n");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(tokens).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const showSection = (id: Exclude<MockupKey, "all">) =>
    activeFilter === "all" || activeFilter === id;

  return (
    <div className="relative space-y-6 max-w-7xl mx-auto py-2">
      {/* Ambient background caustics */}
      <div className="pointer-events-none absolute -top-24 right-0 -z-10 h-96 w-96 rounded-full bg-gradient-to-bl from-[#8B5CF6]/15 via-[#A855F7]/10 to-transparent blur-3xl opacity-80 dark:from-[#8B5CF6]/25 dark:via-[#38BDF8]/15" />
      <div className="pointer-events-none absolute top-72 -left-20 -z-10 h-80 w-80 rounded-full bg-gradient-to-tr from-[#6366F1]/10 via-[#C084FC]/5 to-transparent blur-3xl opacity-60 dark:from-[#6366F1]/20 dark:via-[#A855F7]/15" />

      <ProjectSelectorHeader
        badge="Delivery · Brand In The Wild"
        badgeIcon={<Sparkles size={12} />}
        title="Brand In The Wild (8 Contexts)"
        description="Live customizable mockups applying your active project's palette, monogram, copy, and typography across 8 real-world touchpoints."
        projects={projects}
        selectedProject={selectedProject}
        onSelectProject={(proj) => setSelectedProject(proj)}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 bg-stone-100/80 dark:bg-white/[0.04] p-1 rounded-full border border-black/[0.04] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setIsDarkMode(false)}
                className={`px-3 py-1.5 rounded-full text-xs flex items-center gap-1.5 font-medium transition-all cursor-pointer ${
                  !isDarkMode ? "bg-white text-ink shadow-xs font-semibold" : "text-ink-secondary hover:text-ink"
                }`}
              >
                <Sun size={13} />
                <span>Warm Sand</span>
              </button>
              <button
                type="button"
                onClick={() => setIsDarkMode(true)}
                className={`px-3 py-1.5 rounded-full text-xs flex items-center gap-1.5 font-medium transition-all cursor-pointer ${
                  isDarkMode ? "bg-stone-800 text-white shadow-xs font-semibold" : "text-ink-secondary hover:text-ink"
                }`}
              >
                <Moon size={13} />
                <span>Obsidian</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyTokens}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#191918] via-[#241B35] to-[#191918] dark:from-[#8B5CF6] dark:via-[#6366F1] dark:to-[#38BDF8] text-white text-xs font-medium shadow-sm cursor-pointer"
            >
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              <span>{copied ? "Tokens Copied" : "Copy Tokens"}</span>
            </button>
          </div>
        }
      />

      {/* Live Inline Customization Controls */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-4 grid grid-cols-1 md:grid-cols-4 gap-3 shadow-2xs">
        <div className="space-y-1">
          <label className="text-[10px] font-mono uppercase tracking-wider text-ink-tertiary block">
            Headline Copy
          </label>
          <input
            type="text"
            value={customHeadline}
            onChange={(e) => setCustomHeadline(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-white/[0.04] border border-border-subtle text-xs text-ink focus:outline-none focus:border-[#8B5CF6]"
          />
        </div>
        <div className="space-y-1 md:col-span-2">
          <label className="text-[10px] font-mono uppercase tracking-wider text-ink-tertiary block">
            Brand Narrative
          </label>
          <input
            type="text"
            value={customNarrative}
            onChange={(e) => setCustomNarrative(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-white/[0.04] border border-border-subtle text-xs text-ink focus:outline-none focus:border-[#8B5CF6]"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-ink-tertiary block">
              CTA Text
            </label>
            <input
              type="text"
              value={customCta}
              onChange={(e) => setCustomCta(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-stone-50 dark:bg-white/[0.04] border border-border-subtle text-xs text-ink focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-ink-tertiary block">
              Accent Override
            </label>
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-stone-50 dark:bg-white/[0.04] border border-border-subtle">
              <input
                aria-label="Accent color override"
                type="color"
                value={/^#[0-9A-Fa-f]{6}$/.test(accent) ? accent : "#C8A46B"}
                onChange={(e) => setCustomAccent(e.target.value.toUpperCase())}
                className="h-5 w-6 rounded cursor-pointer border-0 bg-transparent"
              />
              <span className="text-[10px] font-mono text-ink truncate">{accent}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Context Filter Pills (All 8 or Individual Context) */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {MOCKUP_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeFilter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveFilter(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer border ${
                active
                  ? "bg-ink text-paper border-ink shadow-xs"
                  : "bg-surface text-ink-secondary border-border-subtle hover:text-ink"
              }`}
            >
              <Icon size={12} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 8 Mockup Grid Canvas */}
      <div
        className="w-full rounded-3xl p-6 sm:p-8 shadow-xl border transition-colors duration-300 grid grid-cols-1 lg:grid-cols-2 gap-6"
        style={{
          backgroundColor: ground,
          color: inkColor,
          borderColor: isDarkMode ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)",
        }}
      >
        {/* 1. WEBSITE LANDING PAGE */}
        {showSection("website") && (
          <section
            className="rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-md"
            style={{ backgroundColor: surfaceCard, borderColor: `${inkColor}1A` }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-60">
              <span>01 · Website Landing Page</span>
              <span>{headFont}</span>
            </div>
            <div className="rounded-xl border p-5 space-y-4" style={{ backgroundColor: ground, borderColor: `${inkColor}14` }}>
              <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: `${inkColor}12` }}>
                <div className="flex items-center gap-2">
                  <span
                    className="h-6 w-6 rounded-full flex items-center justify-center font-serif text-xs font-bold text-white"
                    style={{ backgroundColor: accent }}
                  >
                    {monogram}
                  </span>
                  <span className="text-xs font-extrabold tracking-widest uppercase">{brandName}</span>
                </div>
                <div className="flex gap-3 text-[10px] font-mono" style={{ color: mutedInk }}>
                  <span>Studio</span>
                  <span>Work</span>
                  <span>Contact</span>
                </div>
              </div>
              <div className="space-y-2 py-2">
                <span className="text-[9px] font-mono uppercase tracking-[0.2em]" style={{ color: accent }}>
                  {tagline}
                </span>
                <h3 className="text-xl font-bold tracking-tight leading-snug">{customHeadline}</h3>
                <p className="text-[11px] leading-relaxed line-clamp-2" style={{ color: mutedInk }}>
                  {customNarrative}
                </p>
                <div className="pt-1">
                  <span
                    className="inline-block px-3.5 py-1.5 rounded-full text-[10px] font-bold text-white shadow-sm"
                    style={{ backgroundColor: accent }}
                  >
                    {customCta}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t" style={{ borderColor: `${inkColor}12` }}>
                {["Precision Craft", "Adaptive Tone", "Global System"].map((feat) => (
                  <div key={feat} className="p-2 rounded-lg border text-[9px] font-mono" style={{ borderColor: `${inkColor}12` }}>
                    <span className="block h-1.5 w-4 rounded-full mb-1" style={{ backgroundColor: accent }} />
                    {feat}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 2. MOBILE APPLICATION */}
        {showSection("mobile") && (
          <section
            className="rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-md"
            style={{ backgroundColor: surfaceCard, borderColor: `${inkColor}1A` }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-60">
              <span>02 · Mobile Application</span>
              <span>iOS · Android Frame</span>
            </div>
            <div className="flex items-center justify-center py-2">
              <div
                className="w-56 rounded-[28px] border-4 p-3.5 shadow-xl space-y-3"
                style={{ backgroundColor: ground, borderColor: `${inkColor}25` }}
              >
                <div className="flex items-center justify-between text-[9px] font-mono" style={{ color: mutedInk }}>
                  <span>9:41</span>
                  <span className="h-1.5 w-10 rounded-full" style={{ backgroundColor: `${inkColor}25` }} />
                  <span>5G</span>
                </div>
                <div className="rounded-2xl p-3 text-white space-y-1.5" style={{ backgroundColor: accent }}>
                  <span className="text-[8px] font-mono uppercase opacity-80">{brandName} Pass</span>
                  <p className="text-xs font-bold leading-snug">{customHeadline}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-xl border text-center" style={{ borderColor: `${inkColor}15` }}>
                    <span className="text-sm font-extrabold block">98%</span>
                    <span className="text-[8px] font-mono" style={{ color: mutedInk }}>COHERENCE</span>
                  </div>
                  <div className="p-2 rounded-xl border text-center" style={{ borderColor: `${inkColor}15` }}>
                    <span className="text-sm font-extrabold block">{rawPalette.length}</span>
                    <span className="text-[8px] font-mono" style={{ color: mutedInk }}>SWATCHES</span>
                  </div>
                </div>
                <div className="flex justify-around pt-2 border-t text-[9px] font-mono" style={{ borderColor: `${inkColor}12`, color: mutedInk }}>
                  <span style={{ color: accent, fontWeight: 700 }}>Home</span>
                  <span>Lookbook</span>
                  <span>Profile</span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. LUXURY BUSINESS CARDS */}
        {showSection("cards") && (
          <section
            className="rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-md"
            style={{ backgroundColor: surfaceCard, borderColor: `${inkColor}1A` }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-60">
              <span>03 · Luxury Business Cards</span>
              <span>Front & Back Tactile</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-3">
              {/* Front Card */}
              <div
                className="aspect-[1.75/1] rounded-xl p-4 flex flex-col justify-between shadow-lg border"
                style={{ backgroundColor: rawPalette[0] || "#191918", color: "#FFFFFF", borderColor: "rgba(255,255,255,0.12)" }}
              >
                <span className="text-[8px] font-mono uppercase tracking-[0.25em]" style={{ color: accent }}>
                  {tagline}
                </span>
                <div className="flex items-end justify-between">
                  <span className="text-lg font-serif tracking-[0.18em] uppercase">{brandName}</span>
                  <span
                    className="h-7 w-7 rounded-full border flex items-center justify-center font-serif text-xs"
                    style={{ borderColor: accent, color: accent }}
                  >
                    {monogram}
                  </span>
                </div>
              </div>
              {/* Back Card */}
              <div
                className="aspect-[1.75/1] rounded-xl p-4 flex flex-col justify-between shadow-md border"
                style={{ backgroundColor: ground, color: inkColor, borderColor: `${inkColor}20` }}
              >
                <div className="flex justify-between items-start">
                  <span className="text-xs font-bold tracking-widest uppercase">{brandName}</span>
                  <span className="text-xs" style={{ color: accent }}>✦</span>
                </div>
                <div className="text-[9px] font-mono space-y-0.5" style={{ color: mutedInk }}>
                  <p>studio@{brandName.toLowerCase().replace(/\s+/g, "")}.design</p>
                  <p>{brandName.toLowerCase().replace(/\s+/g, "")}.studio</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 4. PRODUCT PACKAGING */}
        {showSection("packaging") && (
          <section
            className="rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-md"
            style={{ backgroundColor: surfaceCard, borderColor: `${inkColor}1A` }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-60">
              <span>04 · Product Packaging</span>
              <span>Bottle · Box · Pedestal</span>
            </div>
            <div
              className="relative rounded-2xl p-6 flex items-end justify-center gap-6 overflow-hidden border"
              style={{ backgroundColor: ground, borderColor: `${inkColor}15` }}
            >
              <div className="w-16 h-28 rounded-2xl border border-white/50 bg-white/30 backdrop-blur-md shadow-xl p-2 flex flex-col justify-between items-center text-center">
                <div className="w-6 h-4 rounded-t-md -mt-4 shadow" style={{ backgroundColor: accent }} />
                <span className="text-[8px] font-serif tracking-widest font-bold uppercase text-[#222]">
                  {brandName}
                </span>
                <span className="text-[6px] font-mono text-[#555]">50 ML</span>
              </div>

              <div
                className="w-24 h-40 rounded-xl border shadow-2xl p-3 flex flex-col justify-between"
                style={{ backgroundColor: rawPalette[2] || "#F4EFE6", borderColor: `${accent}66`, color: "#191918" }}
              >
                <span className="text-[7px] font-mono opacity-60 text-right">NO. 01</span>
                <div className="text-center space-y-1">
                  <p className="text-xs font-serif tracking-[0.16em] font-bold uppercase">{brandName}</p>
                  <p className="text-[6px] font-mono uppercase opacity-70">{tagline}</p>
                </div>
                <span className="text-[6px] font-mono text-center opacity-60 border-t border-black/10 pt-1">
                  EDITION 01
                </span>
              </div>
            </div>
          </section>
        )}

        {/* 5. SOCIAL MEDIA POSTS */}
        {showSection("social") && (
          <section
            className="rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-md"
            style={{ backgroundColor: surfaceCard, borderColor: `${inkColor}1A` }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-60">
              <span>05 · Social Media Posts</span>
              <span>Square 1:1 & Story 9:16</span>
            </div>
            <div className="grid grid-cols-12 gap-3 items-center">
              <div
                className="col-span-7 aspect-square rounded-xl p-4 flex flex-col justify-between text-white shadow-md"
                style={{ backgroundColor: accent }}
              >
                <span className="text-[8px] font-mono uppercase opacity-80">Instagram Post</span>
                <p className="text-sm font-bold leading-snug">{customHeadline}</p>
                <span className="text-[8px] font-mono uppercase tracking-widest">{brandName}</span>
              </div>
              <div
                className="col-span-5 aspect-[9/16] max-h-48 rounded-xl p-3 flex flex-col justify-between border shadow-md mx-auto w-full"
                style={{ backgroundColor: rawPalette[0] || "#191918", color: "#FFFFFF", borderColor: `${accent}66` }}
              >
                <span className="text-[7px] font-mono uppercase" style={{ color: accent }}>
                  Story
                </span>
                <div className="space-y-1">
                  <span className="text-base font-serif">{monogram}</span>
                  <p className="text-[9px] leading-tight opacity-85 line-clamp-3">{customNarrative}</p>
                </div>
                <span className="text-[7px] font-mono px-2 py-1 rounded-full text-center text-white" style={{ backgroundColor: accent }}>
                  {customCta}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* 6. EXHIBITION POSTERS */}
        {showSection("poster") && (
          <section
            className="rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-md"
            style={{ backgroundColor: surfaceCard, borderColor: `${inkColor}1A` }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-60">
              <span>06 · Exhibition Poster</span>
              <span>Architectural Format</span>
            </div>
            <div
              className="rounded-xl border p-6 flex flex-col justify-between min-h-48 relative overflow-hidden"
              style={{ backgroundColor: rawPalette[0] || "#191918", color: "#FFFFFF", borderColor: "rgba(255,255,255,0.12)" }}
            >
              <div className="flex justify-between text-[8px] font-mono opacity-60">
                <span>+ 48.8566° N / GRID 12</span>
                <span>{headFont}</span>
              </div>
              <div className="my-4 space-y-1 relative z-10">
                <h4 className="text-2xl font-serif tracking-[0.2em] uppercase">{brandName}</h4>
                <p className="text-[10px] font-mono" style={{ color: accent }}>
                  {customHeadline}
                </p>
              </div>
              <div
                className="h-16 w-16 rounded-full absolute -right-4 -bottom-4 opacity-80"
                style={{ backgroundColor: accent }}
              />
              <span className="text-[8px] font-mono opacity-60">EXHIBITION · SYSTEM STUDY 01</span>
            </div>
          </section>
        )}

        {/* 7. PRESENTATION SLIDES */}
        {showSection("slides") && (
          <section
            className="rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-md"
            style={{ backgroundColor: surfaceCard, borderColor: `${inkColor}1A` }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-60">
              <span>07 · Presentation Slide</span>
              <span>16:9 Executive Keynote</span>
            </div>
            <div
              className="aspect-video rounded-xl border p-5 flex flex-col justify-between shadow-md"
              style={{ backgroundColor: ground, borderColor: `${inkColor}18` }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-mono uppercase tracking-widest" style={{ color: accent }}>
                  01 / Brand Strategy Deck
                </span>
                <span className="text-[9px] font-mono" style={{ color: mutedInk }}>
                  {brandName}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-3 items-center">
                <div className="col-span-7 space-y-1">
                  <h4 className="text-sm font-bold leading-snug">{customHeadline}</h4>
                  <p className="text-[9px] line-clamp-2" style={{ color: mutedInk }}>
                    {customNarrative}
                  </p>
                </div>
                <div className="col-span-5 grid grid-cols-2 gap-1.5">
                  {rawPalette.slice(0, 4).map((hx, idx) => (
                    <div key={idx} className="p-2 rounded-lg border text-[8px] font-mono text-center" style={{ borderColor: `${inkColor}15` }}>
                      <div className="h-4 rounded mb-1" style={{ backgroundColor: hx }} />
                      {hx}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 8. CORPORATE STATIONERY */}
        {showSection("stationery") && (
          <section
            className="rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-md"
            style={{ backgroundColor: surfaceCard, borderColor: `${inkColor}1A` }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-60">
              <span>08 · Corporate Stationery</span>
              <span>A4 Letterhead & Envelope</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div
                className="aspect-[3/4] rounded-xl border p-4 flex flex-col justify-between shadow-sm"
                style={{ backgroundColor: ground, borderColor: `${inkColor}18` }}
              >
                <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: `${inkColor}12` }}>
                  <span className="text-[9px] font-bold tracking-widest uppercase">{brandName}</span>
                  <span className="text-[8px] font-serif" style={{ color: accent }}>
                    {monogram}
                  </span>
                </div>
                <div className="space-y-1.5 opacity-45">
                  <div className="h-1 w-3/4 rounded bg-current" />
                  <div className="h-1 w-full rounded bg-current" />
                  <div className="h-1 w-5/6 rounded bg-current" />
                  <div className="h-1 w-2/3 rounded bg-current" />
                </div>
                <span className="text-[7px] font-mono" style={{ color: mutedInk }}>
                  {tagline}
                </span>
              </div>

              <div
                className="aspect-[4/3] my-auto rounded-xl border p-4 flex flex-col justify-between shadow-sm"
                style={{ backgroundColor: rawPalette[2] || "#EFEAE1", borderColor: `${accent}55`, color: "#191918" }}
              >
                <div className="h-6 w-6 rounded-full flex items-center justify-center text-white text-[10px] font-serif mx-auto" style={{ backgroundColor: accent }}>
                  {monogram}
                </div>
                <span className="text-[8px] font-mono text-center opacity-70 uppercase tracking-widest">
                  {brandName} · Envelope
                </span>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
