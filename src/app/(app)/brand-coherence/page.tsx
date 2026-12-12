"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  Search,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Globe,
  ExternalLink,
  X,
  Copy,
  Check,
} from "lucide-react";
import { useProjects } from "@/lib/projects-context";
import { BrandProject } from "@/lib/data";
import { runBrandCoherenceCheck, getColorName } from "@/lib/intelligence/ai-engine";
import type { BrandCoherenceReport } from "@/lib/intelligence/types";
import type { WebsiteAnalysisPayload } from "@/lib/intelligence/website-analyzer";
import { ProjectSelectorHeader } from "@/components/intelligence/ProjectSelectorHeader";

export default function BrandCoherencePage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 text-xs text-ink-tertiary">
          Loading Brand Coherence Engine...
        </div>
      }
    >
      <BrandCoherenceContent />
    </React.Suspense>
  );
}

function BrandCoherenceContent() {
  const searchParams = useSearchParams();
  const requestedProjectId =
    searchParams.get("projectId") || searchParams.get("project");

  const { projects, applyPaletteToProject } = useProjects();
  const [selectedProject, setSelectedProject] = useState<BrandProject | null>(
    () => {
      if (requestedProjectId) {
        const found = projects.find((p) => p.id === requestedProjectId);
        if (found) return found;
      }
      return projects.length > 0 ? projects[0] : null;
    }
  );

  const [websiteUrl, setWebsiteUrl] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [report, setReport] = useState<BrandCoherenceReport | null>(null);
  const [websiteAnalysis, setWebsiteAnalysis] =
    useState<WebsiteAnalysisPayload | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [paletteSaved, setPaletteSaved] = useState(false);

  // Sync initial project once context hydrates
  useEffect(() => {
    if (!selectedProject && projects.length > 0) {
      setSelectedProject(projects[0]);
    }
  }, [projects, selectedProject]);

  const executeProjectAudit = useCallback(async (project: BrandProject | null) => {
    if (!project) return;
    setIsAnalyzing(true);
    setAuditError(null);
    setWebsiteAnalysis(null);
    try {
      const result = await runBrandCoherenceCheck(project);
      setReport(result);
    } catch (err) {
      console.error("Brand coherence audit failed:", err);
      setAuditError("Unable to evaluate active workspace project.");
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  const executeWebsiteOrProjectAudit = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const target = websiteUrl.trim();
      if (!target) {
        await executeProjectAudit(selectedProject);
        return;
      }

      setIsAnalyzing(true);
      setAuditError(null);
      setPaletteSaved(false);
      try {
        const res = await fetch("/api/ai/analyze-website", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: target,
            activeProjectName: selectedProject?.name,
            activeProjectPalette: selectedProject?.visualPreview?.palette,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.success || !data?.analysis) {
          setAuditError(
            data?.error || `Failed to inspect "${target}" (HTTP ${res.status}).`
          );
          return;
        }
        const analysis = data.analysis as WebsiteAnalysisPayload;
        setWebsiteAnalysis(analysis);
        setReport(analysis.report);
      } catch (err) {
        console.error("Website coherence analysis failed:", err);
        setAuditError(
          err instanceof Error
            ? err.message
            : "Network error while fetching target website."
        );
      } finally {
        setIsAnalyzing(false);
      }
    },
    [websiteUrl, selectedProject, executeProjectAudit]
  );

  useEffect(() => {
    if (selectedProject && !websiteUrl.trim()) {
      executeProjectAudit(selectedProject);
    }
  }, [selectedProject, websiteUrl, executeProjectAudit]);

  const activePalette = useMemo(() => {
    if (websiteAnalysis) {
      return websiteAnalysis.palette.slice(0, 4).map((c) => ({
        hex: c.hex,
        name: c.name,
        role: c.role,
      }));
    }
    const raw =
      selectedProject?.visualPreview?.palette &&
      selectedProject.visualPreview.palette.length > 0
        ? selectedProject.visualPreview.palette
        : ["#191918", "#8B5CF6", "#38BDF8", "#F8FAFC"];
    return raw.slice(0, 4).map((hex) => ({
      hex,
      name: getColorName(hex),
      role: "Workspace Token",
    }));
  }, [websiteAnalysis, selectedProject]);

  const primaryFont = websiteAnalysis
    ? websiteAnalysis.primaryFont
    : selectedProject?.visualPreview?.fontSpecimen || "Satoshi";
  const secondaryFont = websiteAnalysis
    ? websiteAnalysis.secondaryFont
    : selectedProject?.visualPreview?.secondaryFont || "Inter";

  const toneTags = useMemo(() => {
    const rawTraits = websiteAnalysis
      ? websiteAnalysis.toneTags
      : selectedProject?.brandBrain?.personality?.traits &&
        selectedProject.brandBrain.personality.traits.length > 0
      ? selectedProject.brandBrain.personality.traits
      : ["Architectural", "Intentional", "Editorial", "Cohesive"];

    const styles = [
      {
        border: "border-purple-500/40",
        text: "text-purple-700 dark:text-purple-300",
        bg: "bg-purple-500/10",
      },
      {
        border: "border-cyan-500/40",
        text: "text-cyan-700 dark:text-cyan-300",
        bg: "bg-cyan-500/10",
      },
      {
        border: "border-emerald-500/40",
        text: "text-emerald-700 dark:text-emerald-300",
        bg: "bg-emerald-500/10",
      },
      {
        border: "border-amber-500/40",
        text: "text-amber-700 dark:text-amber-300",
        bg: "bg-amber-500/10",
      },
    ];

    return rawTraits.slice(0, 6).map((label, idx) => ({
      label,
      ...styles[idx % styles.length],
    }));
  }, [selectedProject]);

  const confidenceScore = report?.overallScore ?? 0;

  return (
    <div className="relative space-y-6 max-w-7xl mx-auto">
      {/* Ambient background caustics */}
      <div className="pointer-events-none absolute -top-24 right-0 -z-10 h-96 w-96 rounded-full bg-gradient-to-bl from-[#8B5CF6]/15 via-[#A855F7]/10 to-transparent blur-3xl opacity-80 dark:from-[#8B5CF6]/25 dark:via-[#38BDF8]/15" />
      <div className="pointer-events-none absolute top-72 -left-20 -z-10 h-80 w-80 rounded-full bg-gradient-to-tr from-[#6366F1]/10 via-[#C084FC]/5 to-transparent blur-3xl opacity-60 dark:from-[#6366F1]/20 dark:via-[#A855F7]/15" />

      {/* Page Header with Project Switcher */}
      <ProjectSelectorHeader
        badge="Intelligence · Brand Coherence Engine"
        badgeIcon={<ShieldCheck size={13} className="text-[#8B5CF6]" />}
        title="Brand Coherence Engine"
        description="Evaluates color harmony (30%), typography rhythm (25%), visual uniformity (25%), and positioning alignment (20%) across your active project."
        projects={projects}
        selectedProject={selectedProject}
        onSelectProject={(proj) => setSelectedProject(proj)}
      />

      {/* URL / Asset Context Bar */}
      <form
        onSubmit={executeWebsiteOrProjectAudit}
        className="p-4 rounded-[24px] border border-border-subtle bg-surface shadow-subtle flex flex-col sm:flex-row items-center gap-3 justify-between"
      >
        <div className="relative flex-1 w-full">
          <input
            type="text"
            value={websiteUrl}
            onChange={(e) => {
              const nextVal = e.target.value;
              setWebsiteUrl(nextVal);
              if (!nextVal.trim() && websiteAnalysis) {
                setWebsiteAnalysis(null);
                setAuditError(null);
              }
            }}
            placeholder={`Paste any website link (e.g. https://stripe.com) or leave blank to audit ${selectedProject?.name || "brand"}...`}
            className="w-full pl-4 pr-16 py-2.5 rounded-full border border-border-subtle bg-surface-subtle text-xs text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-[#8B5CF6] transition-colors"
          />
          {websiteUrl.trim() && (
            <button
              type="button"
              onClick={() => {
                setWebsiteUrl("");
                setWebsiteAnalysis(null);
                setAuditError(null);
                if (selectedProject) executeProjectAudit(selectedProject);
              }}
              aria-label="Clear URL and audit active project"
              className="absolute right-9 top-1/2 -translate-y-1/2 p-1 rounded-full text-ink-tertiary hover:text-ink hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <X size={13} />
            </button>
          )}
          <Search
            size={15}
            className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-tertiary"
          />
        </div>

        <button
          type="submit"
          disabled={isAnalyzing || (!selectedProject && !websiteUrl.trim())}
          className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-gradient-to-r from-[#191918] via-[#241B35] to-[#191918] dark:from-[#8B5CF6] dark:via-[#6366F1] dark:to-[#38BDF8] hover:from-[#2E1A47] hover:to-[#1E1130] text-white font-medium text-xs transition-all shadow-sm hover:shadow-[0_8px_20px_rgba(139,92,246,0.3)] shrink-0 flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {isAnalyzing ? (
            <>
              <RefreshCw size={13} className="animate-spin text-purple-300 dark:text-white" />
              <span>
                {websiteUrl.trim() ? "Inspecting Live Site..." : "Auditing Brand Assets..."}
              </span>
            </>
          ) : (
            <>
              <Sparkles size={13} className="text-purple-300 dark:text-white" />
              <span>Analyze Brand Coherence</span>
            </>
          )}
        </button>
      </form>

      {auditError && (
        <div className="p-4 rounded-2xl border border-red-500/30 bg-red-500/5 text-xs text-red-600 dark:text-red-400 flex items-start gap-2.5">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Website Analysis Error: </span>
            <span>{auditError}</span>
          </div>
        </div>
      )}

      {websiteAnalysis && (
        <div className="p-4 rounded-[22px] border border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.04] dark:bg-[#8B5CF6]/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl border border-border-subtle bg-surface flex items-center justify-center shrink-0 overflow-hidden">
              {websiteAnalysis.faviconUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={websiteAnalysis.faviconUrl}
                  alt={websiteAnalysis.hostname}
                  className="h-6 w-6 object-contain"
                />
              ) : (
                <Globe size={18} className="text-[#8B5CF6]" />
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-[#8B5CF6]/15 text-[#8B5CF6]">
                  Live Website Audit
                </span>
                <a
                  href={websiteAnalysis.finalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-ink hover:text-[#8B5CF6] inline-flex items-center gap-1 truncate"
                >
                  {websiteAnalysis.hostname}
                  <ExternalLink size={11} />
                </a>
                <span className="text-[10px] font-mono text-ink-tertiary">
                  {websiteAnalysis.telemetry.totalColorTokens} color tokens ·{" "}
                  {websiteAnalysis.telemetry.cssCount} CSS sheets ·{" "}
                  {websiteAnalysis.telemetry.imageCount} imgs
                </span>
              </div>
              <p className="text-xs text-ink-secondary line-clamp-1">
                {websiteAnalysis.title} — {websiteAnalysis.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedProject && (
              <button
                type="button"
                onClick={() => {
                  applyPaletteToProject(selectedProject.id, {
                    name: `${websiteAnalysis.hostname} Audit Palette`,
                    colors: websiteAnalysis.palette.map((c) => ({
                      hex: c.hex,
                      label: c.name,
                    })),
                  });
                  setPaletteSaved(true);
                  setTimeout(() => setPaletteSaved(false), 2000);
                }}
                className="px-3.5 py-2 rounded-full border border-[#8B5CF6]/40 bg-surface text-[11px] font-medium text-[#8B5CF6] hover:bg-[#8B5CF6]/10 transition-colors"
              >
                {paletteSaved
                  ? `Saved to ${selectedProject.name}`
                  : `Apply Colors to ${selectedProject.name}`}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setWebsiteUrl("");
                setWebsiteAnalysis(null);
                setAuditError(null);
                if (selectedProject) executeProjectAudit(selectedProject);
              }}
              className="px-3.5 py-2 rounded-full border border-border-subtle bg-surface text-[11px] font-medium text-ink-secondary hover:text-ink transition-colors"
            >
              Reset to Project
            </button>
          </div>
        </div>
      )}

      {/* Main Two-Column Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Card 1: Extracted Brand Elements */}
        <div className="rounded-[24px] p-6 border border-border-subtle bg-surface shadow-subtle relative overflow-hidden flex flex-col justify-between space-y-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div>
                <h3 className="text-base font-bold text-ink tracking-tight">
                  Extracted Brand Elements
                </h3>
                <p className="text-[11px] text-ink-tertiary font-mono">
                  {websiteAnalysis
                    ? `Live CSS & DOM palette/typography from ${websiteAnalysis.hostname}`
                    : `Live palette & typography from ${selectedProject?.name || "Workspace"}`}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono bg-stone-100/80 dark:bg-white/[0.04] text-ink font-bold border border-border-subtle">
                {activePalette.length} Colors ·{" "}
                {websiteAnalysis
                  ? `${Math.max(1, websiteAnalysis.detectedFonts.length)} Font Signal${
                      websiteAnalysis.detectedFonts.length === 1 ? "" : "s"
                    }`
                  : "2 Typefaces"}
              </span>
            </div>

            {/* Brand Color Palette Swatches */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-ink-secondary">
                  Brand Color Palette
                </h4>
                <span className="text-[10px] font-mono text-ink-tertiary">
                  Click swatch to copy #HEX
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {activePalette.map((c, idx) => (
                  <button
                    type="button"
                    key={`${c.hex}-${idx}`}
                    onClick={() => {
                      navigator.clipboard?.writeText(c.hex);
                      setCopiedHex(c.hex);
                      setTimeout(() => setCopiedHex(null), 1500);
                    }}
                    className="flex flex-col items-center gap-1.5 text-center p-3 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-border-subtle hover:border-[#8B5CF6]/40 transition-colors group"
                  >
                    <div
                      className="h-12 w-12 rounded-full border border-black/10 dark:border-white/20 shadow-md transition-transform group-hover:scale-110"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span className="text-xs font-bold text-ink line-clamp-1">
                      {c.name}
                    </span>
                    <span className="text-[10px] font-mono text-ink-tertiary uppercase inline-flex items-center gap-1">
                      {copiedHex === c.hex ? (
                        <>
                          <Check size={10} className="text-emerald-500" /> Copied
                        </>
                      ) : (
                        <>
                          {c.hex} <Copy size={9} className="opacity-0 group-hover:opacity-70" />
                        </>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="h-px w-full bg-border-subtle" />

            {/* Primary Fonts */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-ink-secondary">
                Primary Fonts
              </h4>

              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-border-subtle">
                  <span className="text-[10px] text-ink-tertiary font-mono uppercase tracking-wider block">
                    {websiteAnalysis ? "Extracted Headline / Hero" : "Headline Specimen"}
                  </span>
                  <p className="text-base font-bold text-ink mt-0.5 line-clamp-2">
                    {websiteAnalysis
                      ? websiteAnalysis.headlineSample
                      : `${selectedProject?.name || "AGIX"}: ${selectedProject?.tagline || "Identity Architecture"}`}
                  </p>
                  <span className="text-[11px] text-[#8B5CF6] font-mono font-medium">
                    {primaryFont}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-border-subtle">
                  <span className="text-[10px] text-ink-tertiary font-mono uppercase tracking-wider block">
                    Secondary / Body System
                  </span>
                  <p className="text-xs font-normal text-ink mt-0.5 line-clamp-3">
                    {websiteAnalysis
                      ? websiteAnalysis.bodySample
                      : selectedProject?.brandBrain?.positioning?.statement ||
                        "Cohesive editorial design system calibrated for clarity and distinction."}
                  </p>
                  <span className="text-[11px] text-[#8B5CF6] font-mono font-medium">
                    {secondaryFont}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Coherence Gauge & Personality Tags */}
        <div className="rounded-[24px] p-6 border border-border-subtle bg-surface shadow-subtle relative overflow-hidden flex flex-col justify-between space-y-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div>
                <h3 className="text-base font-bold text-ink tracking-tight">
                  Coherence Score & Tone
                </h3>
                <p className="text-[11px] text-ink-tertiary font-mono">
                  Weighted 30/25/25/20 system audit
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                Grade {report?.grade || "—"}
              </span>
            </div>

            {/* Speedometer Confidence Arc */}
            <div className="relative flex flex-col items-center justify-center py-2">
              <svg viewBox="0 0 200 120" className="w-56 h-36">
                <defs>
                  <linearGradient
                    id="gaugeGradMerged"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="0%"
                  >
                    <stop offset="0%" stopColor="#EF4444" />
                    <stop offset="50%" stopColor="#F97316" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>

                <path
                  d="M 20 100 A 80 80 0 0 1 180 100"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  strokeLinecap="round"
                  className="text-stone-200 dark:text-white/10"
                />

                <path
                  d="M 20 100 A 80 80 0 0 1 180 100"
                  fill="none"
                  stroke="url(#gaugeGradMerged)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray="251.2"
                  strokeDashoffset={251.2 * (1 - confidenceScore / 100)}
                  style={{ transition: "stroke-dashoffset 0.8s ease" }}
                />

                <line
                  x1="100"
                  y1="100"
                  x2={100 + 65 * Math.cos(Math.PI * (1 + confidenceScore / 100))}
                  y2={100 + 65 * Math.sin(Math.PI * (1 + confidenceScore / 100))}
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  className="text-ink"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="4"
                  fill="currentColor"
                  className="text-ink"
                />
              </svg>

              <div className="absolute bottom-2 text-center">
                <span className="text-2xl font-black text-ink">
                  {confidenceScore}%
                </span>
                <p className="text-[11px] text-ink-tertiary font-medium">
                  Overall Coherence
                </p>
              </div>
            </div>

            {/* Personality / Tone Tags */}
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              {toneTags.map((t) => (
                <div
                  key={t.label}
                  className={`py-2 px-3 rounded-xl border ${t.border} ${t.bg} text-center text-xs font-semibold ${t.text} transition-transform hover:scale-102`}
                >
                  {t.label}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4-Pillar Weighted Breakdown (30 / 25 / 25 / 20) */}
      {report && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {report.criteriaBreakdown.map((item) => (
            <div
              key={item.name}
              className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-2.5 shadow-2xs"
            >
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-ink-tertiary">Weight {item.weight}%</span>
                <span className="font-bold text-[#8B5CF6]">{item.score}%</span>
              </div>
              <h4 className="text-sm font-bold text-ink">{item.name}</h4>
              <div className="h-1.5 w-full rounded-full bg-stone-100 dark:bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8]"
                  style={{ width: `${item.score}%` }}
                />
              </div>
              <p className="text-xs text-ink-secondary dark:text-slate-400 leading-relaxed">
                {item.explanation}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Conflicts & Ranked Remediation */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-[24px] border border-border-subtle bg-surface p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-amber-500" />
              <h3 className="text-sm font-bold text-ink">
                Detected Conflicts ({report.conflicts.length})
              </h3>
            </div>
            <div className="space-y-3">
              {report.conflicts.map((conflict) => (
                <div
                  key={conflict.id}
                  className="p-4 rounded-2xl border border-border-subtle bg-stone-50/70 dark:bg-white/[0.02] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink">
                      {conflict.title}
                    </span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      {conflict.severity} · {conflict.category}
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary dark:text-slate-400">
                    {conflict.description}
                  </p>
                  <p className="text-[11px] font-medium text-[#8B5CF6]">
                    Fix: {conflict.suggestion}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[24px] border border-border-subtle bg-surface p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-500" />
              <h3 className="text-sm font-bold text-ink">
                Impact-Ranked Remediation
              </h3>
            </div>
            <div className="space-y-3">
              {report.actionableSuggestions.map((sug, i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl border border-border-subtle bg-stone-50/70 dark:bg-white/[0.02] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink">
                      {sug.title}
                    </span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-purple-500/10 text-[#8B5CF6]">
                      {sug.impact}
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary dark:text-slate-400">
                    {sug.action}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
