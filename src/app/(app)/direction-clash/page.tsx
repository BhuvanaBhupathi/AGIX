"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import {
  LayoutGrid,
  List,
  Download,
  Check,
  Sparkles,
  Layers,
  Clock,
  Hexagon,
  FolderOpen,
  Share2,
  AlertTriangle,
  Trophy,
} from "lucide-react";
import { useProjects } from "@/lib/projects-context";
import { BrandProject } from "@/lib/data";
import { compareDirections, calculateContrastRatio } from "@/lib/intelligence/ai-engine";
import type { DirectionClashReport } from "@/lib/intelligence/types";
import { ProjectSelectorHeader } from "@/components/intelligence/ProjectSelectorHeader";
import { safeStorage } from "@/lib/safe-storage";

interface DirectionSpreadCard {
  id: string;
  number: string;
  name: string;
  headline: string;
  subheadline: string;
  theme: "active-brand" | "light-sage" | "navy" | "terracotta";
  palette: string[];
  fonts: { heading: string; body: string };
  mood: string;
  audienceFit: number;
  positioningFit: number;
  strengths: string[];
  weaknesses: string[];
  bgPage: string;
  textPrimary: string;
  textSecondary: string;
  accentColor: string;
}

export default function DirectionClashPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-xs text-ink-tertiary">Loading Direction Clash...</div>}>
      <DirectionClashView />
    </React.Suspense>
  );
}

function DirectionClashView() {
  const searchParams = useSearchParams();
  const requestedProjectId = searchParams.get("projectId") || searchParams.get("project");
  const { projects, applyPaletteToProject, directionVersions, clientReviews } = useProjects();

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

  const [activeTab, setActiveTab] = useState<"gallery" | "overview" | "brand" | "assets">("gallery");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedConceptId, setSelectedConceptId] = useState<string>("01");
  const [clashReport, setClashReport] = useState<DirectionClashReport | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Restore saved primary direction for selected project
  useEffect(() => {
    if (!selectedProject) return;
    const savedWinner = safeStorage.get<string>(`agix_clash_winner_${selectedProject.id}`, "01");
    setSelectedConceptId(savedWinner || "01");
  }, [selectedProject]);

  // Run AI comparison engine when project changes
  useEffect(() => {
    if (!selectedProject) return;
    let active = true;
    const projectReviewVersionIds = new Set(
      clientReviews
        .filter((r) => r.projectId === selectedProject.id)
        .map((r) => r.versionId)
    );
    const versionIds = directionVersions
      .filter((v) => projectReviewVersionIds.has(v.id))
      .map((v) => v.id);

    compareDirections(
      selectedProject,
      versionIds.length >= 2 ? versionIds : ["dir-a", "dir-b"]
    ).then((res) => {
      if (active) setClashReport(res);
    });

    return () => {
      active = false;
    };
  }, [selectedProject, directionVersions, clientReviews]);

  const concepts: DirectionSpreadCard[] = useMemo(() => {
    const proj = selectedProject;
    const brand = proj?.name || "AGIX";
    const tagline = proj?.tagline || proj?.brandBrain?.positioning?.statement || "Sculpted brand precision.";
    const activePalette =
      proj?.visualPreview?.palette && proj.visualPreview.palette.length >= 2
        ? [
            proj.visualPreview.palette[0],
            proj.visualPreview.palette[1] || "#8B5CF6",
            proj.visualPreview.palette[2] || "#D6C7B0",
            proj.visualPreview.palette[3] || "#F7F7F4",
          ]
        : ["#191918", "#8B5CF6", "#D6C7B0", "#F7F7F4"];

    const reportDirs = clashReport?.directions || [];
    const dirA = reportDirs[0];
    const dirB = reportDirs[1];

    // Direction from active project state + AI-generated competing directions
    return [
      {
        id: "01",
        number: "01",
        name: `${brand} · Active Baseline`,
        headline: proj?.brandBrain?.story?.coreIdea || "Quiet luxury with tactile craft.",
        subheadline: tagline,
        theme: "active-brand",
        palette: activePalette,
        fonts: {
          heading: proj?.visualPreview?.fontSpecimen || "Instrument Serif",
          body: proj?.visualPreview?.secondaryFont || "Satoshi",
        },
        mood: proj?.brandBrain?.personality?.traits?.slice(0, 3).join(", ") || "Editorial, Measured, Refined",
        audienceFit: 95,
        positioningFit: 96,
        strengths: [
          `Uses ${brand}'s live workspace palette (${activePalette.slice(0, 3).join(", ")})`,
          "Zero transition friction with saved Brand Brain copy & type specimens",
        ],
        weaknesses: ["Lower chromatic disruption if entering saturated consumer feeds"],
        bgPage: activePalette[3] || "#FBFBFA",
        textPrimary: activePalette[0] || "#191918",
        textSecondary: "#6B6B68",
        accentColor: activePalette[1] || "#8B5CF6",
      },
      {
        id: "02",
        number: "02",
        name: dirA?.name || "Direction A · Architectural Monolith",
        headline: "Uncompromising clarity. Modern prestige.",
        subheadline: dirA?.personality || "Calculated, high-precision, visionary.",
        theme: "navy",
        palette: dirA?.palette || ["#08090E", "#8B5CF6", "#F8FAFC", "#94A3B8"],
        fonts: dirA?.fonts || { heading: "Satoshi", body: "Inter" },
        mood: dirA?.mood || "Intellectual, Authoritative, Minimalist",
        audienceFit: dirA?.targetAudienceFit ?? 94,
        positioningFit: dirA?.positioningFit ?? 96,
        strengths: dirA?.strengths || ["High-trust strategic positioning", "Crisp typographic hierarchy"],
        weaknesses: dirA?.weaknesses || ["Requires disciplined studio photography"],
        bgPage: "#0A101A",
        textPrimary: "#FFFFFF",
        textSecondary: "#94A3B8",
        accentColor: dirA?.palette?.[1] || "#8B5CF6",
      },
      {
        id: "03",
        number: "03",
        name: dirB?.name || "Direction B · Luminous Neo-Studio",
        headline: "Aerodynamic signal for next-wave buyers.",
        subheadline: dirB?.personality || "Dynamic, innovative, responsive.",
        theme: "light-sage",
        palette: dirB?.palette || ["#07080D", "#38BDF8", "#C084FC", "#F1F5F9"],
        fonts: dirB?.fonts || { heading: "Space Grotesk", body: "Plus Jakarta Sans" },
        mood: dirB?.mood || "Technological, Energetic, Forward-Looking",
        audienceFit: dirB?.targetAudienceFit ?? 89,
        positioningFit: dirB?.positioningFit ?? 91,
        strengths: dirB?.strengths || ["High digital & mobile engagement", "Expressive atmospheric gradients"],
        weaknesses: dirB?.weaknesses || ["May feel too startup-oriented for heritage niches"],
        bgPage: "#FFFFFF",
        textPrimary: "#1D231A",
        textSecondary: "#636E5F",
        accentColor: dirB?.palette?.[1] || "#38BDF8",
      },
      {
        id: "04",
        number: "04",
        name: "Concept 04 · Warm Terracotta Atelier",
        headline: "Organic warmth & material permanence.",
        subheadline: "Sensory storytelling balanced by architectural restraint.",
        theme: "terracotta",
        palette: ["#FAF8F5", "#CC5C33", "#E8C5B0", "#2B1A12"],
        fonts: { heading: "Instrument Serif", body: "Satoshi" },
        mood: "Tactile, Grounded, Human",
        audienceFit: 92,
        positioningFit: 90,
        strengths: ["Strong emotional warmth in editorial & packaging mockups", "Distinctive warm-clay contrast"],
        weaknesses: ["Less suited to purely monochrome SaaS UI dashboards"],
        bgPage: "#FBF9F6",
        textPrimary: "#2B1A12",
        textSecondary: "#7A6961",
        accentColor: "#CC5C33",
      },
    ];
  }, [selectedProject, clashReport]);

  const activeWinner = concepts.find((c) => c.id === selectedConceptId) || concepts[0];
  const projectCanvasObjects = selectedProject?.canvasObjects || [];
  const projectReviewVersionIds = new Set(
    clientReviews
      .filter((r) => r.projectId === selectedProject?.id)
      .map((r) => r.versionId)
  );
  const projectVersions = directionVersions.filter((v) =>
    projectReviewVersionIds.has(v.id)
  );

  const showToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 3500);
  };

  const handleSelectWinner = (id: string) => {
    setSelectedConceptId(id);
    const chosen = concepts.find((c) => c.id === id);
    if (!chosen || !selectedProject) return;

    safeStorage.set(`agix_clash_winner_${selectedProject.id}`, id);
    applyPaletteToProject(selectedProject.id, {
      name: `${chosen.name}`,
      colors: chosen.palette.map((hex, i) => ({
        hex,
        label: i === 0 ? "Primary" : i === 1 ? "Accent" : i === 2 ? "Surface" : "Tint",
      })),
    });

    showToast(`Applied "${chosen.name}" as Primary Direction for ${selectedProject.name}!`);
  };

  const handleExportClash = () => {
    if (!selectedProject) return;
    const payload = {
      project: selectedProject.name,
      activeWinner: activeWinner?.name,
      comparedAt: clashReport?.comparedAt || new Date().toISOString(),
      concepts,
      aiAnalysis: clashReport,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedProject.name.toLowerCase().replace(/\s+/g, "-")}-direction-clash.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded Direction Clash comparison JSON!");
  };

  const handleShare = () => {
    if (typeof window !== "undefined" && navigator.clipboard && selectedProject) {
      const url = `${window.location.origin}/direction-clash?projectId=${encodeURIComponent(
        selectedProject.id
      )}`;
      navigator.clipboard.writeText(url).catch(() => {});
    }
    showToast("Direction Clash share link copied to clipboard!");
  };

  return (
    <div className="relative space-y-6 max-w-7xl mx-auto py-2">
      {/* Ambient background caustics */}
      <div className="pointer-events-none absolute -top-24 right-0 -z-10 h-96 w-96 rounded-full bg-gradient-to-bl from-[#8B5CF6]/15 via-[#A855F7]/10 to-transparent blur-3xl opacity-80 dark:from-[#8B5CF6]/25 dark:via-[#38BDF8]/15" />
      <div className="pointer-events-none absolute top-72 -left-20 -z-10 h-80 w-80 rounded-full bg-gradient-to-tr from-[#6366F1]/10 via-[#C084FC]/5 to-transparent blur-3xl opacity-60 dark:from-[#6366F1]/20 dark:via-[#A855F7]/15" />

      <ProjectSelectorHeader
        badge="Creative Decisions · Direction Clash"
        badgeIcon={<Layers size={12} />}
        title="Direction Clash"
        description="Compare live workspace and AI-synthesized brand directions across typography, contrast, audience fit, and positioning."
        projects={projects}
        selectedProject={selectedProject}
        onSelectProject={(proj) => setSelectedProject(proj)}
        actions={
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-ink-tertiary">Active Winner:</span>
            <span className="px-3 py-1 rounded-full bg-stone-100/80 dark:bg-white/[0.04] border border-black/[0.04] dark:border-white/[0.08] text-xs font-mono font-bold text-ink">
              Concept {selectedConceptId}
            </span>
          </div>
        }
      />

      {savedToast && (
        <div className="bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 rounded-2xl text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2 shadow-2xs animate-fade-in">
          <Check size={14} className="text-emerald-500" />
          <span>{savedToast}</span>
        </div>
      )}

      {/* Main Two-Pane Body */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Sidebar */}
        <aside className="w-full lg:w-64 rounded-[24px] border border-border-subtle bg-surface shadow-subtle p-5 flex flex-col justify-between shrink-0 space-y-6">
          <div className="space-y-6">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl border border-border-subtle bg-stone-100/70 dark:bg-white/[0.04] flex items-center justify-center text-ink font-serif text-sm font-bold">
                {selectedProject?.visualPreview?.monogram || selectedProject?.name?.[0] || "A"}
              </div>
              <div className="min-w-0">
                <span className="font-extrabold tracking-widest text-xs text-ink uppercase block truncate">
                  {selectedProject?.name || "AGIX STUDIO"}
                </span>
                <span className="text-[10px] font-mono text-ink-tertiary block truncate">
                  {selectedProject?.client || "Workspace"}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-widest text-ink-tertiary">
                DIRECTION MATRIX
              </span>
              <h2 className="text-base font-bold text-ink tracking-tight">
                {concepts.length} Contenders
              </h2>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Evaluate live brand directions grounded in {selectedProject?.name || "your project"}.
              </p>
            </div>

            <nav className="space-y-1">
              {[
                { id: "gallery", label: "Gallery", icon: LayoutGrid },
                { id: "overview", label: "AI Verdict", icon: Clock },
                { id: "brand", label: "Brand Matrix", icon: Hexagon },
                { id: "assets", label: `Assets (${projectCanvasObjects.length})`, icon: FolderOpen },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      activeTab === tab.id
                        ? "bg-ink text-paper font-semibold shadow-xs"
                        : "text-ink-secondary hover:text-ink hover:bg-stone-100 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pt-4 border-t border-border-subtle space-y-3">
            <div className="p-3 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-border-subtle space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-widest text-ink-tertiary block">
                Primary Recommendation
              </span>
              <p className="text-xs text-ink font-semibold truncate">
                {clashReport?.recommendation?.recommendedDirectionName || activeWinner?.name}
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportClash}
              className="w-full py-2.5 px-3 rounded-xl bg-stone-100/80 dark:bg-white/[0.06] hover:bg-stone-200/80 dark:hover:bg-white/[0.1] border border-border-subtle text-ink text-xs font-medium flex items-center justify-center gap-2 transition-all shadow-2xs cursor-pointer"
            >
              <Download size={13} />
              <span>Export Comparison JSON</span>
            </button>
          </div>
        </aside>

        {/* Right Main Content */}
        <div className="flex-1 rounded-[24px] border border-border-subtle bg-surface shadow-subtle p-6 space-y-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-subtle">
            <div>
              <span className="text-xs font-bold text-ink block">
                {activeTab === "gallery"
                  ? "Side-by-Side Direction Spreads"
                  : activeTab === "overview"
                  ? "AI Comparative Verdict & Tactical Steps"
                  : activeTab === "brand"
                  ? "Contrast, Typography & Fit Matrix"
                  : "Linked Workspace Canvas Objects"}
              </span>
              <span className="text-[11px] text-ink-tertiary font-mono">
                {selectedProject?.name} · {projectVersions.length} published snapshots
              </span>
            </div>

            <div className="flex items-center gap-3">
              {activeTab === "gallery" && (
                <div className="flex items-center gap-1 bg-stone-100/80 dark:bg-white/[0.04] p-0.5 rounded-xl border border-black/[0.04] dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    title="Grid view"
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === "grid"
                        ? "bg-white dark:bg-white/10 text-ink shadow-xs"
                        : "text-ink-tertiary hover:text-ink"
                    }`}
                  >
                    <LayoutGrid size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    title="List view"
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === "list"
                        ? "bg-white dark:bg-white/10 text-ink shadow-xs"
                        : "text-ink-tertiary hover:text-ink"
                    }`}
                  >
                    <List size={13} />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-stone-100/80 dark:bg-white/[0.04] hover:bg-stone-200 dark:hover:bg-white/[0.08] border border-black/[0.04] dark:border-white/[0.08] text-xs font-medium text-ink transition-colors cursor-pointer"
              >
                <Share2 size={12} />
                <span>Share</span>
              </button>
            </div>
          </div>

          {activeTab === "gallery" && (
            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 xl:grid-cols-2 gap-6"
                  : "space-y-4"
              }
            >
              {concepts.map((concept) => {
                const isSelected = selectedConceptId === concept.id;
                return (
                  <div
                    key={concept.id}
                    onClick={() => handleSelectWinner(concept.id)}
                    className={`relative rounded-2xl p-5 bg-stone-50 dark:bg-[#121420] border transition-all duration-300 cursor-pointer flex flex-col justify-between shadow-subtle ${
                      isSelected
                        ? "border-[#8B5CF6] ring-2 ring-[#8B5CF6]/30 shadow-md"
                        : "border-border-subtle hover:border-black/20 dark:hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3 gap-2">
                      <span className="font-mono text-xs font-bold text-ink truncate">
                        {concept.number} · {concept.name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-stone-200/70 dark:bg-white/[0.08] text-ink font-semibold">
                          {concept.audienceFit}% Fit
                        </span>
                        {isSelected && (
                          <span className="h-2 w-2 rounded-full bg-[#8B5CF6] animate-pulse" />
                        )}
                      </div>
                    </div>

                    {/* Open Booklet Spread Mockup */}
                    <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden shadow-md flex border border-black/15">
                      <div
                        className="w-1/2 p-5 flex flex-col justify-between relative border-r border-black/10"
                        style={{ backgroundColor: concept.bgPage, color: concept.textPrimary }}
                      >
                        <div className="flex items-center gap-1.5">
                          <div className="w-2.5 h-2.5 rotate-45 border border-current" />
                          <span className="text-[8px] font-extrabold tracking-widest uppercase">
                            {selectedProject?.name || "AGIX"}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-sm font-bold leading-tight tracking-tight">
                            {concept.headline}
                          </h3>
                          <p className="text-[9px] leading-relaxed" style={{ color: concept.textSecondary }}>
                            {concept.subheadline}
                          </p>
                        </div>
                        <span className="text-[8px] font-mono" style={{ color: concept.textSecondary }}>
                          {concept.fonts.heading} · {concept.fonts.body}
                        </span>
                      </div>

                      <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-4 bg-gradient-to-r from-black/25 via-black/10 to-transparent pointer-events-none" />

                      <div
                        className="w-1/2 relative overflow-hidden flex flex-col justify-between p-4"
                        style={{ backgroundColor: concept.palette[0] }}
                      >
                        <div
                          className="h-3 w-3 rotate-45 border ml-auto"
                          style={{ borderColor: concept.accentColor }}
                        />
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-4 gap-1">
                            {concept.palette.map((hx, idx) => (
                              <div
                                key={`${concept.id}-${hx}-${idx}`}
                                className="h-6 rounded border border-white/15"
                                style={{ backgroundColor: hx }}
                                title={hx}
                              />
                            ))}
                          </div>
                          <span className="text-[8px] font-mono text-white/75 block">
                            {concept.mood}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-border-subtle flex items-center justify-between text-xs gap-2">
                      <span className="text-[11px] font-mono text-ink-tertiary truncate">
                        {concept.palette.join(" · ")}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectWinner(concept.id);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                          isSelected
                            ? "bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white shadow-sm"
                            : "bg-stone-200/80 dark:bg-white/[0.08] hover:bg-stone-300/80 dark:hover:bg-white/[0.14] text-ink"
                        }`}
                      >
                        {isSelected ? <Check size={12} /> : null}
                        <span>{isSelected ? "Primary Direction" : "Select Winner"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "overview" && clashReport && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-gradient-to-br from-[#8B5CF6]/10 via-transparent to-[#38BDF8]/10 border border-[#8B5CF6]/30 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
                  <Trophy size={15} />
                  <span>Strategic AI Recommendation: {clashReport.recommendation.recommendedDirectionName}</span>
                </div>
                <p className="text-xs text-ink leading-relaxed">{clashReport.recommendation.rationale}</p>
                <div className="space-y-1.5 pt-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-ink-tertiary">
                    Recommended Tactical Next Steps
                  </span>
                  {clashReport.recommendation.tacticalSteps.map((step, i) => (
                    <div key={i} className="text-xs text-ink flex items-start gap-2">
                      <Sparkles size={12} className="text-[#8B5CF6] shrink-0 mt-0.5" />
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-border-subtle space-y-2">
                  <h4 className="text-xs font-bold text-ink">Shared Brand Strengths</h4>
                  {clashReport.similarities.map((s, idx) => (
                    <p key={idx} className="text-xs text-ink-secondary leading-relaxed">• {s}</p>
                  ))}
                </div>
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-border-subtle space-y-2">
                  <h4 className="text-xs font-bold text-ink">Divergent Tensions</h4>
                  {clashReport.differences.map((d, idx) => (
                    <p key={idx} className="text-xs text-ink-secondary leading-relaxed">• {d}</p>
                  ))}
                </div>
              </div>

              {clashReport.inconsistencies.length > 0 && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                    <AlertTriangle size={13} />
                    <span>Detected Consistency Risks</span>
                  </div>
                  {clashReport.inconsistencies.map((inc, idx) => (
                    <p key={idx} className="text-xs text-amber-800 dark:text-amber-200">{inc}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "brand" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle text-[10px] font-mono uppercase text-ink-tertiary">
                    <th className="py-2.5 pr-4">Direction</th>
                    <th className="py-2.5 pr-4">Typography</th>
                    <th className="py-2.5 pr-4">WCAG Contrast</th>
                    <th className="py-2.5 pr-4">Audience Fit</th>
                    <th className="py-2.5">Positioning Fit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {concepts.map((c) => {
                    const contrast = calculateContrastRatio(c.palette[0], c.palette[3] || c.palette[2] || "#FFFFFF");
                    return (
                      <tr key={c.id} className="hover:bg-stone-50 dark:hover:bg-white/[0.02]">
                        <td className="py-3 pr-4 font-semibold text-ink">{c.name}</td>
                        <td className="py-3 pr-4 font-mono text-ink-secondary">
                          {c.fonts.heading} + {c.fonts.body}
                        </td>
                        <td className="py-3 pr-4 font-mono">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            {contrast}:1
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono font-bold text-ink">{c.audienceFit}%</td>
                        <td className="py-3 font-mono font-bold text-[#8B5CF6]">{c.positioningFit}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "assets" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {projectCanvasObjects.length === 0 ? (
                <p className="text-xs text-ink-tertiary col-span-full py-6 text-center">
                  No canvas assets attached to {selectedProject?.name} yet.
                </p>
              ) : (
                projectCanvasObjects.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-border-subtle space-y-2"
                  >
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#8B5CF6]/10 text-[#8B5CF6]">
                      {item.type}
                    </span>
                    <p className="text-xs font-bold text-ink truncate">
                      {item.content?.title || item.content?.name || item.content?.fontFamily || item.content?.hex || item.id}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
