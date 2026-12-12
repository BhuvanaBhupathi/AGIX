"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import {
  History,
  Sparkles,
  RotateCcw,
  Plus,
  Check,
  Palette,
  Type as TypeIcon,
} from "lucide-react";
import { useProjects } from "@/lib/projects-context";
import { BrandProject } from "@/lib/data";
import { ProjectSelectorHeader } from "@/components/intelligence/ProjectSelectorHeader";
import { safeStorage } from "@/lib/safe-storage";

interface TimelineCheckpoint {
  id: string;
  versionLabel: string;
  timestamp: string;
  title: string;
  rationale: string;
  dotColor: string;
  glowColor: string;
  palette: string[];
  fonts: { heading: string; body: string };
  tags: string[];
  source: "version" | "snapshot" | "baseline";
}

export default function EvolutionTimelinePage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-xs text-ink-tertiary">Loading Evolution Timeline...</div>}>
      <EvolutionTimelineView />
    </React.Suspense>
  );
}

function EvolutionTimelineView() {
  const searchParams = useSearchParams();
  const requestedProjectId = searchParams.get("projectId") || searchParams.get("project");
  const { projects, directionVersions, clientReviews, applyPaletteToProject } = useProjects();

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

  const [customSnapshots, setCustomSnapshots] = useState<TimelineCheckpoint[]>([]);
  const [selectedId, setSelectedId] = useState<string>("v-active");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProject) return;
    const saved = safeStorage.get<TimelineCheckpoint[]>(
      `agix_timeline_snapshots_${selectedProject.id}`,
      []
    );
    setCustomSnapshots(saved);
    setSelectedId("v-active");
  }, [selectedProject]);

  const checkpoints: TimelineCheckpoint[] = useMemo(() => {
    const proj = selectedProject;
    const brand = proj?.name || "Brand";
    const activePalette =
      proj?.visualPreview?.palette && proj.visualPreview.palette.length >= 2
        ? proj.visualPreview.palette
        : ["#191918", "#8B5CF6", "#D6C7B0", "#F7F7F4"];
    const headFont = proj?.visualPreview?.fontSpecimen || "Instrument Serif";
    const bodyFont = proj?.visualPreview?.secondaryFont || "Satoshi";

    const baseline: TimelineCheckpoint[] = [
      {
        id: "v-brief",
        versionLabel: "v0.1",
        timestamp: "Foundation",
        title: `${brand} · Brief Discovery`,
        rationale:
          proj?.brandBrain?.positioning?.statement ||
          "Captured initial brand brief and core architectural mood keywords.",
        dotColor: "#C026D3",
        glowColor: "rgba(192, 38, 211, 0.55)",
        palette: ["#191918", "#737373", "#E5E5E0", "#FBFBFA"],
        fonts: { heading: headFont, body: "Inter" },
        tags: ["Brand Brain", "Brief"],
        source: "baseline",
      },
      {
        id: "v-palette",
        versionLabel: "v0.4",
        timestamp: "Exploration",
        title: "Chromatic & Contrast Pass",
        rationale:
          "Balanced primary ground against high-luminance accent swatches for editorial legibility.",
        dotColor: "#38BDF8",
        glowColor: "rgba(56, 189, 248, 0.55)",
        palette: [activePalette[0] || "#191918", "#8B5CF6", activePalette[2] || "#D6C7B0", "#F7F7F4"],
        fonts: { heading: headFont, body: bodyFont },
        tags: ["Color Lab", "Contrast"],
        source: "baseline",
      },
      {
        id: "v-active",
        versionLabel: "v1.0",
        timestamp: proj?.lastEdited || "Active",
        title: `${brand} · Live Workspace`,
        rationale: `Current studio baseline (${proj?.currentFocus || "Direction Refinement"}) with ${
          proj?.canvasObjects?.length || 0
        } canvas elements.`,
        dotColor: "#22D3EE",
        glowColor: "rgba(34, 211, 238, 0.75)",
        palette: activePalette,
        fonts: { heading: headFont, body: bodyFont },
        tags: [proj?.status || "Active", headFont],
        source: "baseline",
      },
    ];

    const projectVersionIds = new Set(
      clientReviews
        .filter((r) => r.projectId === proj?.id)
        .map((r) => r.versionId)
    );

    const publishedNodes: TimelineCheckpoint[] = directionVersions
      .filter((v) => projectVersionIds.has(v.id))
      .map((v, idx) => {
        const snapColors: string[] = [];
        let snapHeading = headFont;
        let snapBody = bodyFont;

        (v.snapshot?.members || []).forEach((m) => {
          if (m.type === "color" && m.content?.hex) snapColors.push(m.content.hex);
          if (m.type === "palette" && Array.isArray(m.content?.colors)) {
            m.content.colors.forEach((c: any) => c?.hex && snapColors.push(c.hex));
          }
          if (m.type === "font" && m.content?.fontFamily) {
            if (snapHeading === headFont) snapHeading = m.content.fontFamily;
            else snapBody = m.content.fontFamily;
          }
        });

        const verNum = v.versionNumber ?? v.version ?? idx + 1;
        return {
          id: v.id,
          versionLabel: `Rev ${verNum}`,
          timestamp: new Date(v.createdAt).toLocaleDateString(),
          title: v.snapshot?.name || `Published Revision #${verNum}`,
          rationale: v.notes || v.snapshot?.description || "Published snapshot submitted for client review.",
          dotColor: idx % 2 === 0 ? "#8B5CF6" : "#EC4899",
          glowColor: "rgba(139, 92, 246, 0.6)",
          palette: snapColors.length >= 2 ? snapColors.slice(0, 4) : activePalette,
          fonts: {
            heading: snapHeading,
            body: snapBody,
          },
          tags: ["Published", v.status],
          source: "version",
        };
      });

    return [...baseline, ...publishedNodes, ...customSnapshots];
  }, [selectedProject, directionVersions, clientReviews, customSnapshots]);

  const activeNode = checkpoints.find((c) => c.id === selectedId) || checkpoints[checkpoints.length - 1];

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleCaptureSnapshot = () => {
    if (!selectedProject) return;
    const count = customSnapshots.length + 1;
    const snap: TimelineCheckpoint = {
      id: `snap-${Date.now()}`,
      versionLabel: `Snap ${count}`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      title: `${selectedProject.name} Checkpoint #${count}`,
      rationale: `Captured workspace state (${selectedProject.currentFocus || "Visual Direction"}) cleanly before next iteration.`,
      dotColor: "#10B981",
      glowColor: "rgba(16, 185, 129, 0.65)",
      palette: selectedProject.visualPreview?.palette || ["#191918", "#8B5CF6", "#F7F7F4"],
      fonts: {
        heading: selectedProject.visualPreview?.fontSpecimen || "Instrument Serif",
        body: selectedProject.visualPreview?.secondaryFont || "Satoshi",
      },
      tags: ["Captured", `${selectedProject.canvasObjects?.length || 0} Objects`],
      source: "snapshot",
    };

    const next = [...customSnapshots, snap];
    setCustomSnapshots(next);
    safeStorage.set(`agix_timeline_snapshots_${selectedProject.id}`, next);
    setSelectedId(snap.id);
    showToast(`Captured milestone "${snap.title}".`);
  };

  const handleRestoreCheckpoint = (cp: TimelineCheckpoint) => {
    if (!selectedProject) return;
    applyPaletteToProject(selectedProject.id, {
      name: `${cp.title} Restored`,
      colors: cp.palette.map((hex, i) => ({
        hex,
        label: i === 0 ? "Primary" : i === 1 ? "Accent" : i === 2 ? "Surface" : "Tint",
      })),
    });
    showToast(`Restored "${cp.title}" (${cp.palette.join(" · ")}) to ${selectedProject.name}!`);
  };

  return (
    <div className="relative space-y-6 max-w-7xl mx-auto py-2">
      {/* Ambient background caustics */}
      <div className="pointer-events-none absolute -top-24 right-0 -z-10 h-96 w-96 rounded-full bg-gradient-to-bl from-[#8B5CF6]/15 via-[#A855F7]/10 to-transparent blur-3xl opacity-80 dark:from-[#8B5CF6]/25 dark:via-[#38BDF8]/15" />
      <div className="pointer-events-none absolute top-72 -left-20 -z-10 h-80 w-80 rounded-full bg-gradient-to-tr from-[#6366F1]/10 via-[#C084FC]/5 to-transparent blur-3xl opacity-60 dark:from-[#6366F1]/20 dark:via-[#A855F7]/15" />

      <ProjectSelectorHeader
        badge="Creative Decisions · Evolution Timeline"
        badgeIcon={<History size={12} />}
        title="Creative Evolution Timeline"
        description="Inspect project decision milestones, palette shifts, published versions, and restore previous studio checkpoints."
        projects={projects}
        selectedProject={selectedProject}
        onSelectProject={(proj) => setSelectedProject(proj)}
        actions={
          <button
            type="button"
            onClick={handleCaptureSnapshot}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#191918] via-[#241B35] to-[#191918] dark:from-[#8B5CF6] dark:via-[#6366F1] dark:to-[#38BDF8] text-white text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
          >
            <Plus size={13} />
            <span>Capture Snapshot</span>
          </button>
        }
      />

      {toastMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 rounded-2xl text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2 shadow-2xs">
          <Check size={14} className="text-emerald-500" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Horizontal Connected Timeline Spine */}
      <div className="rounded-[24px] border border-border-subtle bg-surface shadow-subtle p-6 sm:p-8 space-y-8 relative overflow-hidden">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-ink-tertiary">
            {checkpoints.length} Project Checkpoints
          </span>
          <span className="text-xs font-mono text-[#8B5CF6] font-bold">
            Active Focus: {activeNode?.versionLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 relative z-10">
          {checkpoints.map((cp) => {
            const isSelected = activeNode?.id === cp.id;
            return (
              <div
                key={cp.id}
                onClick={() => setSelectedId(cp.id)}
                className={`rounded-2xl p-4 bg-stone-50 dark:bg-[#11131C] border cursor-pointer transition-all hover:scale-[1.01] flex flex-col justify-between gap-3 ${
                  isSelected
                    ? "border-[#8B5CF6] ring-2 ring-[#8B5CF6]/25 shadow-md"
                    : "border-border-subtle hover:border-black/20 dark:hover:border-white/20"
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-stone-200/70 dark:bg-white/[0.08] text-ink font-bold">
                      {cp.versionLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-ink-tertiary">{cp.timestamp}</span>
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: cp.dotColor,
                          boxShadow: `0 0 10px ${cp.glowColor}`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Mini Palette Preview Strip */}
                  <div className="grid grid-cols-4 gap-1 h-6 rounded-lg overflow-hidden border border-black/10">
                    {cp.palette.slice(0, 4).map((hx, idx) => (
                      <div key={`${cp.id}-${idx}`} style={{ backgroundColor: hx }} title={hx} />
                    ))}
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-ink line-clamp-1">{cp.title}</h4>
                    <p className="text-[11px] text-ink-secondary line-clamp-2 mt-0.5 leading-snug">
                      {cp.rationale}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 pt-2 border-t border-border-subtle/70">
                  {cp.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-white dark:bg-white/[0.05] border border-border-subtle text-ink-tertiary"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Checkpoint Inspector & Restore Panel */}
        {activeNode && (
          <div className="rounded-2xl border border-border-subtle bg-stone-50/70 dark:bg-white/[0.03] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-bold text-ink">
                <Sparkles size={14} className="text-[#8B5CF6]" />
                <span>{activeNode.title}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-purple-500/10 text-[#6D28D9] dark:text-[#C4B5FD]">
                  {activeNode.versionLabel} · {activeNode.source}
                </span>
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">{activeNode.rationale}</p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] font-mono text-ink-tertiary">
                <span className="inline-flex items-center gap-1.5">
                  <Palette size={12} className="text-[#EC4899]" />
                  {activeNode.palette.join(" · ")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TypeIcon size={12} className="text-[#38BDF8]" />
                  {activeNode.fonts.heading} + {activeNode.fonts.body}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleRestoreCheckpoint(activeNode)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity shrink-0 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Restore Checkpoint to Project</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
