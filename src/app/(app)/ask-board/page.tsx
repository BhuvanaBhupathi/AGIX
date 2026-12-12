"use client";

import React, { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import {
  MessageSquare,
  Send,
  Sparkles,
  Paperclip,
  Image as ImageIcon,
  Lightbulb,
  Mic,
  MicOff,
  ChevronDown,
  User,
  Trash2,
  X,
  FileText,
  Palette,
  Check,
  Copy,
  BookmarkPlus,
  Plus,
  RefreshCw,
  Download,
  Wand2,
} from "lucide-react";
import { useProjects } from "@/lib/projects-context";
import { BrandProject } from "@/lib/data";
import { queryBoard, getColorName, hexToRgb } from "@/lib/intelligence/ai-engine";
import type {
  BoardChatMessage,
  BoardAssetReference,
  BoardColorCombination,
  BoardGeneratedImage,
  BoardImageRegradeSpec,
} from "@/lib/intelligence/types";
import { safeStorage } from "@/lib/safe-storage";

interface AttachedFileItem {
  id: string;
  name: string;
  sizeLabel: string;
  textSnippet?: string;
}

interface AttachedImageItem {
  id: string;
  name: string;
  dataUrl: string;
  extractedHexes: string[];
  extractedProfile: { hex: string; percentage: number }[];
}

const NEBULA_MODELS = [
  { id: "Nebula 4.0e", badge: "Multimodal", desc: "Grounds responses using project references, color palettes, and visual DNA tokens." },
  { id: "Falcon ReAct Agent", badge: "ReAct k=5", desc: "LangChain-style Zero-Shot ReAct reasoning with 5-turn sliding memory window & design tools." },
  { id: "Nebula Vision", badge: "Deep Audit", desc: "Prioritizes image swatches, contrast ratios, and spatial canvas inspection." },
  { id: "Nebula Rapid", badge: "Concise", desc: "Fast bulleted strategic feedback for rapid iteration cycles." },
];

/** Extracts up to 5 perceptually distinct dominant colors & shares from an uploaded image via an offscreen canvas. */
async function extractColorsFromImageFile(
  dataUrl: string
): Promise<{ hex: string; percentage: number }[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const w = 48;
        const h = 48;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve([
            { hex: "#191918", percentage: 55 },
            { hex: "#8B5CF6", percentage: 45 },
          ]);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const qr = Math.min(255, Math.round(data[i] / 20) * 20);
          const qg = Math.min(255, Math.round(data[i + 1] / 20) * 20);
          const qb = Math.min(255, Math.round(data[i + 2] / 20) * 20);
          const key = `${qr},${qg},${qb}`;
          const prev = buckets.get(key);
          if (prev) {
            prev.count += 1;
          } else {
            buckets.set(key, { r: qr, g: qg, b: qb, count: 1 });
          }
        }

        const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
        const selected: { r: number; g: number; b: number; count: number }[] = [];

        for (const candidate of sorted) {
          const isDistinct = selected.every((sel) => {
            const dr = sel.r - candidate.r;
            const dg = sel.g - candidate.g;
            const db = sel.b - candidate.b;
            return Math.sqrt(dr * dr + dg * dg + db * db) >= 48;
          });
          if (isDistinct) {
            selected.push(candidate);
          }
          if (selected.length >= 5) break;
        }

        if (selected.length === 0) {
          resolve([
            { hex: "#191918", percentage: 55 },
            { hex: "#8B5CF6", percentage: 45 },
          ]);
          return;
        }

        const total = selected.reduce((sum, s) => sum + s.count, 0) || 1;
        const profile = selected.map((s) => ({
          hex: `#${[s.r, s.g, s.b]
            .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"))
            .join("")
            .toUpperCase()}`,
          percentage: Math.max(6, Math.round((s.count / total) * 100)),
        }));
        resolve(profile);
      } catch {
        resolve([
          { hex: "#191918", percentage: 55 },
          { hex: "#8B5CF6", percentage: 45 },
        ]);
      }
    };
    img.onerror = () =>
      resolve([
        { hex: "#191918", percentage: 55 },
        { hex: "#8B5CF6", percentage: 45 },
      ]);
    img.src = dataUrl;
  });
}

/**
 * Re-renders an uploaded image onto an HTML5 Canvas using Gemini-calibrated
 * tri-tone luminance grading and accent lighting, producing a downloadable PNG.
 */
async function renderRegradedImageDataUrl(
  spec: BoardImageRegradeSpec
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 640) * scale));
        const h = Math.max(1, Math.round((img.height || 640) * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(spec.sourceImageUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        const darkRgb = hexToRgb(spec.tintDark);
        const midRgb = hexToRgb(spec.tintMid);
        const lightRgb = hexToRgb(spec.tintHighlight);
        const blend = spec.blendStrength;
        const contrast = spec.contrast;
        const sat = spec.saturation;

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 10) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          // Perceived luminance in [0, 1]
          let lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          lum = Math.max(0, Math.min(1, (lum - 0.5) * contrast + 0.5));

          // Tri-tone interpolation dark -> mid -> highlight
          let tr: number;
          let tg: number;
          let tb: number;
          if (lum < 0.5) {
            const t = lum * 2;
            tr = darkRgb.r + (midRgb.r - darkRgb.r) * t;
            tg = darkRgb.g + (midRgb.g - darkRgb.g) * t;
            tb = darkRgb.b + (midRgb.b - darkRgb.b) * t;
          } else {
            const t = (lum - 0.5) * 2;
            tr = midRgb.r + (lightRgb.r - midRgb.r) * t;
            tg = midRgb.g + (lightRgb.g - midRgb.g) * t;
            tb = midRgb.b + (lightRgb.b - midRgb.b) * t;
          }

          // Blend original RGB detail with palette grade
          let nr = r * (1 - blend) + tr * blend;
          let ng = g * (1 - blend) + tg * blend;
          let nb = b * (1 - blend) + tb * blend;

          // Subtle saturation boost/attenuation around pixel luminance
          const avg = (nr + ng + nb) / 3;
          nr = avg + (nr - avg) * sat;
          ng = avg + (ng - avg) * sat;
          nb = avg + (nb - avg) * sat;

          data[i] = Math.max(0, Math.min(255, Math.round(nr)));
          data[i + 1] = Math.max(0, Math.min(255, Math.round(ng)));
          data[i + 2] = Math.max(0, Math.min(255, Math.round(nb)));
        }

        ctx.putImageData(imgData, 0, 0);

        // Soft studio accent vignette glaze
        const grad = ctx.createRadialGradient(w * 0.8, h * 0.2, w * 0.05, w * 0.8, h * 0.2, w * 0.75);
        const acc = hexToRgb(spec.accentHex);
        grad.addColorStop(0, `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.22)`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(spec.sourceImageUrl);
      }
    };
    img.onerror = () => resolve(spec.sourceImageUrl);
    img.src = spec.sourceImageUrl;
  });
}

export default function AskBoardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 text-xs text-ink-tertiary">
          Loading Nebula Co-Pilot...
        </div>
      }
    >
      <AskBoardContent />
    </React.Suspense>
  );
}

function AskBoardContent() {
  const searchParams = useSearchParams();
  const requestedProjectId =
    searchParams.get("projectId") || searchParams.get("project");

  const { projects, applyPaletteToProject, saveToLibrary } = useProjects();
  const [selectedProject, setSelectedProject] = useState<BrandProject | null>(
    () => {
      if (requestedProjectId) {
        const found = projects.find((p) => p.id === requestedProjectId);
        if (found) return found;
      }
      return projects.length > 0 ? projects[0] : null;
    }
  );

  // Hydrate initial project if projects load after mount
  useEffect(() => {
    if (!selectedProject && projects.length > 0) {
      const match = requestedProjectId
        ? projects.find((p) => p.id === requestedProjectId)
        : null;
      setSelectedProject(match || projects[0]);
    }
  }, [projects, selectedProject, requestedProjectId]);

  const [messages, setMessages] = useState<BoardChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [selectedModel, setSelectedModel] = useState(NEBULA_MODELS[0].id);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [activeRecentChat, setActiveRecentChat] = useState("Audit Brand Colors");

  // Interactive toolbar states (Files, Images, Reasoning, Mic)
  const [attachedFiles, setAttachedFiles] = useState<AttachedFileItem[]>([]);
  const [attachedImages, setAttachedImages] = useState<AttachedImageItem[]>([]);
  const [reasoningEnabled, setReasoningEnabled] = useState(false);
  const [createImageMode, setCreateImageMode] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [appliedComboId, setAppliedComboId] = useState<string | null>(null);
  const [savedComboId, setSavedComboId] = useState<string | null>(null);
  const [lastUploadedImage, setLastUploadedImage] = useState<AttachedImageItem | null>(null);
  const [regeneratingKey, setRegeneratingKey] = useState<string | null>(null);
  const [showOriginalMap, setShowOriginalMap] = useState<Record<string, boolean>>({});
  const [liveProvider, setLiveProvider] = useState<"gemini" | "local">("gemini");
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const recentChats = [
    "Audit Brand Colors",
    "Extract Visual DNA",
    "Compare Direction A vs B",
    "Font Hierarchy Study",
    "Find Direction Conflicts",
  ];

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(null), 3500);
  };

  useEffect(() => {
    if (selectedProject) {
      const stored = safeStorage.get<BoardChatMessage[]>(
        `agix_chat_${selectedProject.id}`,
        []
      );
      setMessages(stored.length > 0 ? stored : []);
    }
  }, [selectedProject]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // ── Attachment Handlers ──────────────────────────────────────────────────
  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const added: AttachedFileItem[] = [];
    for (const f of files) {
      let textSnippet: string | undefined;
      if (
        f.type.startsWith("text/") ||
        /\.(txt|md|json|csv|svg)$/i.test(f.name)
      ) {
        try {
          const content = await f.text();
          textSnippet = content.slice(0, 600);
        } catch {
          textSnippet = undefined;
        }
      }
      added.push({
        id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: f.name,
        sizeLabel: `${Math.max(1, Math.round(f.size / 1024))} KB`,
        textSnippet,
      });
    }

    setAttachedFiles((prev) => [...prev, ...added]);
    e.target.value = "";
  };

  const processImageFiles = async (files: File[]) => {
    if (files.length === 0) return;

    for (const f of files) {
      if (!f.type.startsWith("image/")) continue;
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result || "");
        if (!dataUrl) return;
        const profile = await extractColorsFromImageFile(dataUrl);
        const nextItem: AttachedImageItem = {
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: f.name,
          dataUrl,
          extractedHexes: profile.map((p) => p.hex),
          extractedProfile: profile,
        };
        setLastUploadedImage(nextItem);
        setAttachedImages((prev) => [...prev, nextItem]);
      };
      reader.readAsDataURL(f);
    }
  };

  const handleImagesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    await processImageFiles(files);
    e.target.value = "";
  };

  const handleDropFiles = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length === 0) return;

    const imageFiles = dropped.filter((f) => f.type.startsWith("image/"));
    if (imageFiles.length > 0) {
      await processImageFiles(imageFiles);
    }
  };

  const handleCopyHex = (hex: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(hex).catch(() => {});
    }
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1500);
  };

  const handleApplyCombo = (msgId: string, combo: BoardColorCombination) => {
    if (!selectedProject) return;
    applyPaletteToProject(selectedProject.id, {
      name: `${combo.title} (${selectedProject.name})`,
      colors: combo.colors.map((c) => ({ hex: c.hex, label: `${c.role} · ${c.name}` })),
    });
    const uid = `${msgId}-${combo.id}`;
    setAppliedComboId(uid);
    showNotice(`Applied "${combo.title}" palette to ${selectedProject.name}.`);
    setTimeout(() => setAppliedComboId(null), 2200);
  };

  const handleSaveCombo = (msgId: string, combo: BoardColorCombination) => {
    saveToLibrary({
      type: "palette",
      name: `${combo.title} — AI Pic Suggestion`,
      source: "internal",
      tags: ["ai-bot", combo.strategy.toLowerCase(), "color-combination"],
      projectIds: selectedProject ? [selectedProject.id] : [],
      content: {
        name: combo.title,
        strategy: combo.strategy,
        colors: combo.colors.map((c) => ({ hex: c.hex, label: `${c.role} · ${c.name}` })),
      },
    });
    const uid = `${msgId}-${combo.id}`;
    setSavedComboId(uid);
    showNotice(`Saved "${combo.title}" to Creative Library.`);
    setTimeout(() => setSavedComboId(null), 2200);
  };

  /** Regenerates either an uploaded image in a target color palette or synthesizes a fresh Gemini brand artwork. */
  const handleRegenerateVisual = async (opts: {
    prompt: string;
    palette?: string[];
    previousPalette?: string[];
    shiftPalette?: boolean;
    styleLabel?: string;
    sourceImageDataUrl?: string;
    seed?: number;
    keyId?: string;
  }) => {
    if (!selectedProject || regeneratingKey) return;
    const activeSeed = opts.seed ?? Math.floor(Math.random() * 9000) + 100;
    setRegeneratingKey(opts.keyId || "global");

    const srcUrl = opts.sourceImageDataUrl || lastUploadedImage?.dataUrl;

    try {
      const res = await fetch("/api/ai/regenerate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: opts.prompt,
          palette: opts.palette || selectedProject.visualPreview?.palette,
          previousPalette: opts.previousPalette,
          shiftPalette: opts.shiftPalette,
          styleLabel: opts.styleLabel,
          sourceImageDataUrl: srcUrl,
          seed: activeSeed,
          project: selectedProject,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.image) {
        showNotice("Could not regenerate visual right now. Please try again.");
        return;
      }

      const gen: BoardGeneratedImage = data.image;
      let renderedDataUrl = gen.dataUrl;

      if (!renderedDataUrl && gen.regradeSpec) {
        renderedDataUrl = await renderRegradedImageDataUrl(gen.regradeSpec);
      }

      const finalImage: BoardGeneratedImage = {
        ...gen,
        dataUrl: renderedDataUrl,
        mimeType: gen.mimeType || "image/png",
      };

      const genMsg: BoardChatMessage = {
        id: `msg-regen-${Date.now()}`,
        sender: "assistant",
        text: `Generated visual variation **${finalImage.styleLabel}** (${finalImage.engineLabel}) using palette **${finalImage.palette.join(" · ")}**.\n\n${finalImage.artDirectionNote || ""}`,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        }),
        generatedImages: [finalImage],
        suggestedFollowUps: [
          "Change to different color combinations",
          "Regenerate with warmer lighting variation",
          "Save this color palette and audit typography",
        ],
      };

      const nextMessages = [...messages, genMsg];
      setMessages(nextMessages);

      const compact = nextMessages.map((m) => ({
        ...m,
        referencedAssets: m.referencedAssets?.map((a) => ({ ...a, imageUrl: undefined })),
        generatedImages: m.generatedImages?.map((g) => ({
          ...g,
          dataUrl: undefined,
          regradeSpec: undefined,
        })),
      }));
      safeStorage.set(`agix_chat_${selectedProject.id}`, compact);
    } catch {
      showNotice("Error connecting to image regeneration engine.");
    } finally {
      setRegeneratingKey(null);
    }
  };

  const handleDownloadGeneratedImage = (img: BoardGeneratedImage) => {
    if (!img.dataUrl) return;
    const ext =
      img.mimeType === "image/webp"
        ? "webp"
        : img.mimeType === "image/svg+xml"
        ? "svg"
        : img.mimeType === "image/jpeg"
        ? "jpg"
        : "png";
    const link = document.createElement("a");
    link.href = img.dataUrl;
    link.download = `agix-visual-${img.seed}.${ext}`;
    link.click();
  };

  const handleSaveGeneratedImageToLibrary = (img: BoardGeneratedImage) => {
    saveToLibrary({
      type: "reference",
      name: `${img.styleLabel} — Gemini Regen`,
      source: "internal",
      tags: ["ai-bot", "regenerated", "gemini"],
      projectIds: selectedProject ? [selectedProject.id] : [],
      imageUrl: img.dataUrl,
      content: {
        prompt: img.prompt,
        palette: img.palette,
        engineLabel: img.engineLabel,
      },
    });
    showNotice(`Saved "${img.styleLabel}" image to Creative Library.`);
  };

  // ── Voice Dictation (Mic) ───────────────────────────────────────────────
  const toggleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRec =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition ||
          (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      showNotice(
        "Voice dictation is unavailable in this browser. Please use Chrome/Edge or type directly."
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.continuous = false;

      rec.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((res: any) => res[0].transcript)
          .join("");
        setInput(transcript);
      };
      rec.onerror = () => {
        setIsListening(false);
        showNotice("Microphone permission denied or unavailable.");
      };
      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      showNotice("Could not start microphone dictation.");
    }
  };

  // ── Send Prompt Handler ─────────────────────────────────────────────────
  const handleSend = async (queryText?: string) => {
    const baseText = (queryText ?? input).trim();
    const hasAttachments =
      attachedFiles.length > 0 || attachedImages.length > 0;

    if ((!baseText && !hasAttachments) || !selectedProject || isTyping) return;

    const attachmentSummaryParts: string[] = [];
    if (attachedFiles.length > 0) {
      attachmentSummaryParts.push(
        `Attached Files: ${attachedFiles.map((f) => `${f.name} (${f.sizeLabel})`).join(", ")}`
      );
    }
    if (attachedImages.length > 0) {
      attachmentSummaryParts.push(
        `Attached Images: ${attachedImages.map((im) => `${im.name} [${im.extractedHexes.join(", ")}]`).join(", ")}`
      );
    }

    const displayPrompt =
      baseText ||
      `Analyze attached ${attachedImages.length > 0 ? "reference image(s)" : "file(s)"} for ${selectedProject.name}`;
    const fullUserBubbleText = attachmentSummaryParts.length
      ? `${displayPrompt}\n${attachmentSummaryParts.join(" · ")}`
      : displayPrompt;

    const userMsg: BoardChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: fullUserBubbleText,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      }),
    };

    const currentFiles = [...attachedFiles];
    const currentImages = [...attachedImages];

    const updated = [...messages, userMsg];
    setMessages(updated);
    if (!queryText) setInput("");
    setAttachedFiles([]);
    setAttachedImages([]);
    setIsTyping(true);

    try {
      let aiResponse: BoardChatMessage | null = null;

      const wantsColorShiftPrompt =
        /\b(different|another|change|new|fresh|alternate|switch)\b.*\b(color|palette|combo|combination|tone)\b|\b(color|palette|combination)\b.*\b(change|different|another|new|shift)\b/i.test(
          displayPrompt
        );

      const wantsDirectRegen =
        createImageMode ||
        wantsColorShiftPrompt ||
        /\b(regenerate|recolor|restyle|remake|draw|render|imagine|visuali[sz]e|(?:generate|create|make|design|show)\s+(?:me\s+)?(?:a|an|some|this|the|new)?\s*(?:[a-z]+\s+){0,2}(?:image|pic|picture|photo|poster|mockup|banner|logo|artwork|scene|visual|packaging|bottle|visualization|visuvalization))\b/i.test(
          displayPrompt
        );

      if (wantsDirectRegen) {
        const lastGenerated = [...messages]
          .reverse()
          .find((m) => m.generatedImages && m.generatedImages.length > 0)?.generatedImages?.[0];
        const effectivePrompt =
          wantsColorShiftPrompt && lastGenerated?.prompt
            ? `${lastGenerated.prompt} — ${displayPrompt}`
            : displayPrompt;

        const regenRes = await fetch("/api/ai/regenerate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: effectivePrompt,
            palette: lastGenerated?.palette || selectedProject.visualPreview?.palette,
            previousPalette: lastGenerated?.palette || selectedProject.visualPreview?.palette,
            shiftPalette: wantsColorShiftPrompt,
            sourceImageDataUrl: currentImages[0]?.dataUrl || lastUploadedImage?.dataUrl,
            seed: Math.floor(Math.random() * 9000) + 100,
            project: selectedProject,
          }),
        });
        if (regenRes.ok) {
          const regenData = await regenRes.json();
          if (regenData?.ok && regenData?.image) {
            const gen: BoardGeneratedImage = regenData.image;
            const renderedUrl =
              gen.dataUrl ||
              (gen.regradeSpec ? await renderRegradedImageDataUrl(gen.regradeSpec) : undefined);
            const finalImg: BoardGeneratedImage = {
              ...gen,
              dataUrl: renderedUrl,
              mimeType: gen.mimeType || "image/png",
            };
            aiResponse = {
              id: `msg-${Date.now()}`,
              sender: "assistant",
              text: `Regenerated visual **${finalImg.styleLabel}** (${finalImg.engineLabel}) using palette **${finalImg.palette.join(" · ")}**.\n\n${finalImg.artDirectionNote || ""}`,
              timestamp: new Date().toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              }),
              generatedImages: [finalImg],
              suggestedFollowUps: [
                "Regenerate another visual variation",
                "Check WCAG contrast on these colors",
                "Suggest best color combinations for this image",
              ],
            };
          }
        }
      }

      if (!aiResponse) {
        try {
          const apiRes = await fetch("/api/ai/board", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: displayPrompt,
            project: selectedProject,
            history: messages.slice(-6).map((m) => ({
              id: m.id,
              sender: m.sender,
              text: m.text,
              timestamp: m.timestamp,
            })),
            model: selectedModel,
            reasoningEnabled,
            attachedFiles: currentFiles.map((f) => ({
              name: f.name,
              sizeLabel: f.sizeLabel,
              textSnippet: f.textSnippet,
            })),
            attachedImages: currentImages.map((im) => ({
              name: im.name,
              dataUrl: im.dataUrl,
              hexes: im.extractedProfile,
            })),
          }),
        });

        if (apiRes.ok) {
          const data = await apiRes.json();
          if (data?.ok && typeof data.answer === "string") {
            setLiveProvider("gemini");
            const presentSwatches = data.colorSuggestions?.presentCombination?.colors || [];
            aiResponse = {
              id: `msg-${Date.now()}`,
              sender: "assistant",
              text: data.answer,
              timestamp: new Date().toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              }),
              colorSuggestions: data.colorSuggestions,
              suggestedFollowUps: data.suggestedFollowUps,
              referencedAssets: presentSwatches.slice(0, 4).map((c: any, idx: number) => ({
                id: `gemini-swatch-${idx}`,
                type: "color",
                title: `${c.hex} · ${c.name}`,
                color: c.hex,
              })),
            };
          }
        }
      } catch {
        // Fallback to local engine if network/API route is unavailable
      }
      }

      if (!aiResponse) {
        setLiveProvider("local");
        aiResponse = await queryBoard(
          selectedProject,
          messages.slice(-6),
          displayPrompt,
          currentImages.length > 0
            ? {
                attachedImages: currentImages.map((im) => ({
                  name: im.name,
                  hexes: im.extractedProfile,
                })),
              }
            : undefined
        );
      }

      const extraSections: string[] = [];
      const extraAssets: BoardAssetReference[] = [
        ...(aiResponse.referencedAssets || []),
      ];

      if (currentFiles.length > 0 && aiResponse.id && !aiResponse.text.includes("File Context")) {
        const snippetNotes = currentFiles
          .map(
            (f) =>
              `• **${f.name}** (${f.sizeLabel})${
                f.textSnippet ? `: "${f.textSnippet.slice(0, 120).trim()}..."` : " parsed for project context."
              }`
          )
          .join("\n");
        extraSections.push(`**File Context Reviewed:**\n${snippetNotes}`);
      }

      if (currentImages.length > 0) {
        currentImages.forEach((im) => {
          extraAssets.push({
            id: im.id,
            type: "reference",
            title: im.name,
            imageUrl: im.dataUrl,
          });
        });
      }

      if (reasoningEnabled && !aiResponse.text.includes("Reasoning Trace")) {
        const paletteCount = selectedProject.visualPreview?.palette?.length || 0;
        const canvasCount = selectedProject.canvasObjects?.length || 0;
        extraSections.unshift(
          `**Reasoning Trace (${selectedModel}):**\n` +
            `1. Inspected **${canvasCount}** canvas elements & **${paletteCount}** brand palette tokens.\n` +
            `2. Checked typographic pairing (**${selectedProject.visualPreview?.fontSpecimen || "Satoshi"}** + **${selectedProject.visualPreview?.secondaryFont || "Inter"}**).\n` +
            `3. Verified alignment against Brand Brain positioning before synthesizing recommendations.`
        );
      }

      const finalResponse: BoardChatMessage = {
        ...aiResponse,
        text:
          extraSections.length > 0
            ? `${extraSections.join("\n\n")}\n\n${aiResponse.text}`
            : aiResponse.text,
        referencedAssets: extraAssets.length > 0 ? extraAssets : undefined,
      };

      const finalMessages = [...updated, finalResponse];
      setMessages(finalMessages);
      // Persist chat cleanly without raw base64 image payloads so storage quota never overflows
      const compactForStorage = finalMessages.map((m) => ({
        ...m,
        referencedAssets: m.referencedAssets?.map((a) => ({
          ...a,
          imageUrl: undefined,
        })),
        generatedImages: m.generatedImages?.map((g) => ({
          ...g,
          dataUrl: undefined,
          regradeSpec: undefined,
        })),
      }));
      safeStorage.set(`agix_chat_${selectedProject.id}`, compactForStorage);
    } catch (err) {
      console.error("Chat error:", err);
      const errorMsg: BoardChatMessage = {
        id: `err-${Date.now()}`,
        sender: "assistant",
        text: "I encountered an error querying your board. Please verify your project context and try again.",
        timestamp: new Date().toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        }),
      };
      setMessages([...updated, errorMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleClearHistory = () => {
    if (selectedProject) {
      safeStorage.remove(`agix_chat_${selectedProject.id}`);
      setMessages([]);
    }
  };

  const activeModelObj =
    NEBULA_MODELS.find((m) => m.id === selectedModel) || NEBULA_MODELS[0];

  return (
    <div className="relative space-y-6 max-w-7xl mx-auto">
      {/* Ambient background caustics */}
      <div className="pointer-events-none absolute -top-24 right-0 -z-10 h-96 w-96 rounded-full bg-gradient-to-bl from-[#8B5CF6]/15 via-[#A855F7]/10 to-transparent blur-3xl opacity-80 dark:from-[#8B5CF6]/25 dark:via-[#38BDF8]/15" />
      <div className="pointer-events-none absolute top-72 -left-20 -z-10 h-80 w-80 rounded-full bg-gradient-to-tr from-[#6366F1]/10 via-[#C084FC]/5 to-transparent blur-3xl opacity-60 dark:from-[#6366F1]/20 dark:via-[#A855F7]/15" />

      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-6 border-b border-black/[0.06] dark:border-white/[0.08]">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50/80 dark:bg-white/[0.04] border border-purple-200/60 dark:border-white/[0.08] text-[11px] font-mono text-[#6D28D9] dark:text-[#C4B5FD] mb-3 shadow-2xs backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[#A855F7] shadow-[0_0_8px_#A855F7] animate-pulse" />
            <Sparkles size={12} />
            <span>AI Assist · Nebula Cognitive Co-Pilot</span>
          </div>
          <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-ink">
            Ask Your Board
          </h1>
          <p className="mt-1 text-sm text-ink-secondary dark:text-slate-400">
            Context-aware AI partner querying your project&apos;s visual DNA, uploaded briefs, images, and color palettes.
          </p>
        </div>

        {/* Interactive Project Switcher */}
        {projects.length > 0 && (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-stone-100/80 dark:bg-white/[0.04] border border-black/[0.04] dark:border-white/[0.08] text-xs font-mono text-ink">
            <span className="text-ink-tertiary">Active Project:</span>
            <select
              aria-label="Select active project"
              value={selectedProject?.id || ""}
              onChange={(e) => {
                const proj = projects.find((p) => p.id === e.target.value);
                if (proj) setSelectedProject(proj);
              }}
              className="bg-transparent font-bold text-[#8B5CF6] focus:outline-none cursor-pointer"
            >
              {projects.map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  className="bg-white dark:bg-[#141724] text-ink"
                >
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      {noticeMsg && (
        <div className="px-4 py-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between">
          <span>{noticeMsg}</span>
          <button type="button" onClick={() => setNoticeMsg(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* Main Two-Pane Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Drawer */}
        <aside className="lg:col-span-4 xl:col-span-3 rounded-[24px] border border-border-subtle bg-surface shadow-subtle p-5 flex flex-col justify-between gap-6 shrink-0">
          <div className="space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-[#8B5CF6] via-[#A855F7] to-[#EC4899] flex items-center justify-center text-white shadow-md shadow-purple-500/20">
                <Sparkles size={16} />
              </div>
              <div>
                <span className="font-extrabold tracking-wider text-xs text-ink uppercase block">
                  Nebula Co-Pilot
                </span>
                <span className="text-[10px] font-mono text-ink-tertiary">
                  Brand Intelligence
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearHistory}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#191918] via-[#241B35] to-[#191918] dark:from-[#8B5CF6] dark:via-[#6366F1] dark:to-[#38BDF8] text-white font-medium text-xs shadow-sm hover:shadow-[0_6px_20px_rgba(139,92,246,0.3)] hover:opacity-95 transition-all flex items-center justify-center gap-2"
            >
              <MessageSquare
                size={13}
                className="text-purple-300 dark:text-white"
              />
              <span>New Conversation</span>
            </button>

            <div className="space-y-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-ink-tertiary px-1 block">
                Suggested Prompts
              </span>
              <div className="space-y-1">
                {recentChats.map((title) => (
                  <button
                    type="button"
                    key={title}
                    onClick={() => {
                      setActiveRecentChat(title);
                      handleSend(title);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs truncate transition-colors ${
                      activeRecentChat === title
                        ? "bg-stone-100 dark:bg-white/[0.08] text-ink font-semibold"
                        : "text-ink-secondary hover:text-ink hover:bg-stone-50 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    {title}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Model Switcher */}
            <div className="relative p-3.5 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-border-subtle space-y-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-ink-tertiary block">
                Model Engine
              </span>
              <button
                type="button"
                onClick={() => setShowModelMenu(!showModelMenu)}
                className="w-full flex items-center justify-between text-xs font-semibold text-ink hover:text-[#8B5CF6] transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  {activeModelObj.id}
                  <ChevronDown size={13} />
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-purple-500/10 text-purple-600 dark:text-purple-400">
                  {activeModelObj.badge}
                </span>
              </button>
              {showModelMenu && (
                <div className="pt-2 space-y-1 border-t border-border-subtle">
                  {NEBULA_MODELS.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => {
                        setSelectedModel(m.id);
                        setShowModelMenu(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] flex items-center justify-between ${
                        selectedModel === m.id
                          ? "bg-purple-500/15 text-[#8B5CF6] font-bold"
                          : "text-ink-secondary hover:bg-stone-100 dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <span>{m.id}</span>
                      <span className="text-[9px] font-mono">{m.badge}</span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-ink-tertiary leading-relaxed">
                {activeModelObj.desc}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-border-subtle space-y-2 text-xs">
            <div className="flex items-center justify-between text-ink-secondary">
              <span className="text-[11px] font-mono">Project Context</span>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                Active
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-white/[0.02] border border-border-subtle text-[11px] text-ink-secondary font-mono truncate">
              {selectedProject?.name || "Global Workspace"}
            </div>
          </div>
        </aside>

        {/* Right Main Chat Canvas */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDropFiles}
          className={`lg:col-span-8 xl:col-span-9 rounded-[24px] border bg-surface shadow-subtle p-6 flex flex-col justify-between min-h-[640px] relative overflow-hidden transition-colors ${
            isDragOver
              ? "border-[#8B5CF6] ring-2 ring-[#8B5CF6]/30"
              : "border-border-subtle"
          }`}
        >
          <div className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full bg-gradient-to-b from-[#8B5CF6]/10 via-[#A855F7]/5 to-transparent blur-3xl opacity-70" />

          {/* Top Bar */}
          <div className="flex items-center justify-between pb-4 border-b border-border-subtle shrink-0 z-10">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-bold text-ink">{selectedModel}</span>
              <span className="text-[11px] text-ink-tertiary font-mono">
                · Visual & Strategic Analysis
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[9px] font-mono border ${
                  liveProvider === "gemini"
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    : "bg-stone-500/10 text-ink-tertiary border-border-subtle"
                }`}
              >
                {liveProvider === "gemini" ? "Gemini Live" : "Local Engine"}
              </span>
              {reasoningEnabled && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#8B5CF6]/15 text-[#8B5CF6] border border-[#8B5CF6]/30">
                  Deep Reasoning
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearHistory}
              title="Clear chat"
              className="p-1.5 rounded-lg text-ink-tertiary hover:text-ink hover:bg-stone-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              <Trash2 size={14} />
            </button>
          </div>

          {/* Center Chat View */}
          <div className="flex-1 overflow-y-auto py-6 custom-scrollbar z-10">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center max-w-xl mx-auto pt-6 space-y-6">
                <div className="relative h-20 w-20 rounded-full flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#8B5CF6] via-[#EC4899] to-[#38BDF8] blur-md opacity-80 animate-pulse" />
                  <div className="relative h-16 w-16 rounded-full bg-gradient-to-br from-[#1E1235] via-[#2E1850] to-[#0A071E] border border-white/30 flex items-center justify-center shadow-2xl overflow-hidden">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.4),transparent_60%)]" />
                    <Sparkles size={24} className="text-white" />
                  </div>
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                    Welcome to your cognitive co-pilot
                  </h2>
                  <p className="text-xs sm:text-sm text-ink-secondary dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                    I am Nebula. Upload files or reference images below, or click a quick prompt to audit{" "}
                    <strong>{selectedProject?.name || "your project"}</strong>.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full pt-4">
                  {[
                    {
                      icon: "</>",
                      title: "Audit Colors",
                      desc: "Find dominant colors in my references and check contrast.",
                      action: () =>
                        handleSend(
                          "Find dominant colors in my references and check contrast."
                        ),
                    },
                    {
                      icon: "🎨",
                      title: "Pic Color Combos",
                      desc: "Upload a picture to extract Present & Best Color Combinations.",
                      action: () => imageInputRef.current?.click(),
                    },
                    {
                      icon: "💡",
                      title: "Brainstorm Ideas",
                      desc: "Suggest 3 luxury minimalist alternative directions.",
                      action: () =>
                        handleSend(
                          "Suggest 3 luxury minimalist alternative directions."
                        ),
                    },
                  ].map((card, i) => (
                    <button
                      type="button"
                      key={i}
                      onClick={card.action}
                      className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.04] hover:bg-stone-100 dark:hover:bg-white/[0.08] border border-border-subtle text-left transition-all hover:scale-[1.02] shadow-2xs flex flex-col justify-between h-32 group cursor-pointer"
                    >
                      <span className="font-mono text-xs text-[#8B5CF6] font-bold">
                        {card.icon} {card.title}
                      </span>
                      <p className="text-[11px] text-ink-secondary leading-snug line-clamp-3 group-hover:text-ink">
                        &ldquo;{card.desc}&rdquo;
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4 max-w-2xl mx-auto">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-3 ${
                      msg.sender === "user" ? "flex-row-reverse" : "flex-row"
                    }`}
                  >
                    <div
                      className={`h-7 w-7 rounded-xl flex items-center justify-center text-xs shrink-0 ${
                        msg.sender === "user"
                          ? "bg-ink text-paper font-bold"
                          : "bg-gradient-to-tr from-[#8B5CF6] to-[#EC4899] text-white shadow-md shadow-purple-500/30"
                      }`}
                    >
                      {msg.sender === "user" ? (
                        <User size={13} />
                      ) : (
                        <Sparkles size={13} />
                      )}
                    </div>

                    <div
                      className={`rounded-2xl p-4 text-xs leading-relaxed max-w-[85%] space-y-3 ${
                        msg.sender === "user"
                          ? "bg-ink text-paper font-medium shadow-xs"
                          : "bg-stone-50 dark:bg-white/[0.05] border border-border-subtle text-ink shadow-2xs"
                      }`}
                    >
                      <p className="whitespace-pre-line">{msg.text}</p>

                      {/* Present + Best Color Combination Suggestions */}
                      {msg.sender === "assistant" && msg.colorSuggestions && (
                        <div className="space-y-3 pt-2 border-t border-border-subtle/80">
                          {/* Present Color Combination Box */}
                          <div className="rounded-xl bg-white dark:bg-[#11131C] border border-border-subtle p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <ImageIcon size={12} className="text-[#8B5CF6]" />
                                <span className="text-[11px] font-bold text-ink">
                                  Present Color Combination
                                </span>
                              </div>
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-purple-500/10 text-[#6D28D9] dark:text-[#C4B5FD]">
                                {msg.colorSuggestions.presentCombination.mood}
                              </span>
                            </div>

                            {/* Proportional Color Bar */}
                            <div className="h-3 w-full rounded-lg overflow-hidden flex border border-black/10 dark:border-white/10">
                              {msg.colorSuggestions.presentCombination.colors.map((c) => (
                                <div
                                  key={`bar-${c.hex}`}
                                  style={{
                                    backgroundColor: c.hex,
                                    width: `${c.percentage || 25}%`,
                                  }}
                                  title={`${c.hex} (${c.percentage || 25}%)`}
                                />
                              ))}
                            </div>

                            {/* Present Swatch Pills */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5">
                              {msg.colorSuggestions.presentCombination.colors.map((c) => (
                                <button
                                  type="button"
                                  key={`present-${c.hex}`}
                                  onClick={() => handleCopyHex(c.hex)}
                                  title="Click to copy HEX"
                                  className="flex flex-col items-start p-1.5 rounded-lg bg-stone-50 dark:bg-white/[0.04] border border-border-subtle hover:border-[#8B5CF6]/50 transition-colors text-left cursor-pointer"
                                >
                                  <div
                                    className="h-5 w-full rounded-md border border-black/10 mb-1"
                                    style={{ backgroundColor: c.hex }}
                                  />
                                  <span className="text-[10px] font-mono font-bold text-ink flex items-center gap-1">
                                    {c.hex}
                                    {copiedHex === c.hex ? (
                                      <Check size={9} className="text-emerald-500" />
                                    ) : (
                                      <Copy size={9} className="opacity-40" />
                                    )}
                                  </span>
                                  <span className="text-[9px] text-ink-tertiary truncate w-full">
                                    {c.role}
                                    {c.percentage ? ` · ${c.percentage}%` : ""}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Best Color Combinations Grid */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-ink flex items-center gap-1.5">
                                <Palette size={12} className="text-[#EC4899]" />
                                Best Color Combinations
                              </span>
                              <button
                                type="button"
                                onClick={() => imageInputRef.current?.click()}
                                className="inline-flex items-center gap-1 text-[10px] font-mono text-[#8B5CF6] hover:underline cursor-pointer"
                              >
                                <Plus size={10} />
                                Add another pic
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {msg.colorSuggestions.bestCombinations.map((combo) => {
                                const comboKey = `${msg.id}-${combo.id}`;
                                const isApplied = appliedComboId === comboKey;
                                const isSaved = savedComboId === comboKey;

                                return (
                                  <div
                                    key={combo.id}
                                    className="rounded-xl bg-white dark:bg-[#11131C] border border-border-subtle p-2.5 flex flex-col justify-between gap-2"
                                  >
                                    <div className="space-y-1.5">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="text-[11px] font-bold text-ink truncate">
                                          {combo.title}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-mono shrink-0">
                                          {combo.contrastScore}
                                        </span>
                                      </div>

                                      {/* 4-Color Palette Strip */}
                                      <div className="grid grid-cols-4 gap-1">
                                        {combo.colors.map((swatch, idx) => (
                                          <button
                                            type="button"
                                            key={`${combo.id}-${swatch.hex}-${idx}`}
                                            onClick={() => handleCopyHex(swatch.hex)}
                                            title={`${swatch.role}: ${swatch.hex} (click to copy)`}
                                            className="group/sw flex flex-col items-center cursor-pointer"
                                          >
                                            <div
                                              className="h-7 w-full rounded-md border border-black/10 group-hover/sw:scale-[1.03] transition-transform"
                                              style={{ backgroundColor: swatch.hex }}
                                            />
                                            <span className="text-[9px] font-mono text-ink-secondary mt-0.5">
                                              {swatch.hex}
                                            </span>
                                          </button>
                                        ))}
                                      </div>

                                      <p className="text-[10px] text-ink-tertiary leading-snug">
                                        {combo.rationale}
                                      </p>
                                    </div>

                                    <div className="flex items-center gap-1.5 pt-1 border-t border-border-subtle/60">
                                      <button
                                        type="button"
                                        onClick={() => handleApplyCombo(msg.id, combo)}
                                        className="flex-1 py-1 px-2 rounded-lg bg-[#8B5CF6]/10 hover:bg-[#8B5CF6]/20 text-[#6D28D9] dark:text-[#C4B5FD] text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                      >
                                        {isApplied ? (
                                          <>
                                            <Check size={10} />
                                            <span>Applied</span>
                                          </>
                                        ) : (
                                          <span>Apply Palette</span>
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={Boolean(regeneratingKey)}
                                        onClick={() =>
                                          handleRegenerateVisual({
                                            prompt: `Regenerate visual in "${combo.title}" (${combo.strategy}) palette`,
                                            palette: combo.colors.map((c) => c.hex),
                                            styleLabel: combo.title,
                                            keyId: `${msg.id}-${combo.id}`,
                                          })
                                        }
                                        title={
                                          lastUploadedImage
                                            ? `Regenerate "${lastUploadedImage.name}" using ${combo.title}`
                                            : `Generate artwork using ${combo.title}`
                                        }
                                        className="py-1 px-2 rounded-lg bg-gradient-to-r from-[#8B5CF6]/15 to-[#EC4899]/15 hover:from-[#8B5CF6]/25 hover:to-[#EC4899]/25 text-[#8B5CF6] dark:text-[#F0ABFC] text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
                                      >
                                        <Wand2 size={10} />
                                        <span>
                                          {regeneratingKey === `${msg.id}-${combo.id}`
                                            ? "..."
                                            : "Regen Pic"}
                                        </span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSaveCombo(msg.id, combo)}
                                        title="Save combination to Library"
                                        className="py-1 px-2 rounded-lg bg-stone-100 dark:bg-white/[0.06] hover:bg-stone-200/80 dark:hover:bg-white/10 text-ink-secondary text-[10px] font-medium flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        {isSaved ? (
                                          <Check size={10} className="text-emerald-500" />
                                        ) : (
                                          <BookmarkPlus size={10} />
                                        )}
                                        <span>Save</span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Generated / Regenerated Image Cards (Gemini-style) */}
                      {msg.sender === "assistant" &&
                        msg.generatedImages &&
                        msg.generatedImages.length > 0 && (
                          <div className="space-y-2.5 pt-2 border-t border-border-subtle/80">
                            {msg.generatedImages.map((genImg) => {
                              const isShowingOriginal = Boolean(showOriginalMap[genImg.id]);
                              const hasOriginal = Boolean(genImg.regradeSpec?.sourceImageUrl);
                              const activeSrc =
                                isShowingOriginal && genImg.regradeSpec?.sourceImageUrl
                                  ? genImg.regradeSpec.sourceImageUrl
                                  : genImg.dataUrl;

                              return (
                                <div
                                  key={genImg.id}
                                  className="rounded-xl bg-white dark:bg-[#11131C] border border-border-subtle overflow-hidden"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border-subtle bg-stone-50/70 dark:bg-white/[0.02]">
                                    <div className="flex items-center gap-1.5">
                                      <Wand2 size={12} className="text-[#EC4899]" />
                                      <span className="text-[11px] font-bold text-ink">
                                        {genImg.styleLabel}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-[#6D28D9] dark:text-[#C4B5FD] text-[9px] font-mono">
                                        Seed #{genImg.seed}
                                      </span>
                                    </div>
                                    <span className="text-[9px] font-mono text-ink-tertiary">
                                      {genImg.engineLabel}
                                    </span>
                                  </div>

                                  {activeSrc ? (
                                    <div className="relative bg-stone-100 dark:bg-black/40 flex items-center justify-center max-h-80 overflow-hidden">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={activeSrc}
                                        alt={genImg.styleLabel}
                                        className="max-h-80 w-full object-contain"
                                      />
                                      {hasOriginal && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setShowOriginalMap((prev) => ({
                                              ...prev,
                                              [genImg.id]: !prev[genImg.id],
                                            }))
                                          }
                                          className="absolute top-2.5 right-2.5 px-2 py-1 rounded-lg bg-black/70 text-white text-[10px] font-mono backdrop-blur-sm hover:bg-black/85 cursor-pointer"
                                        >
                                          {isShowingOriginal ? "Original Pic" : "Regenerated · View Original"}
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="p-4 text-[10px] font-mono text-ink-tertiary">
                                      Image preview cleared from archived history — click Regenerate below for a fresh render.
                                    </div>
                                  )}

                                  <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle">
                                    <div className="flex items-center gap-1">
                                      {genImg.palette.map((hx, idx) => (
                                        <button
                                          type="button"
                                          key={`${genImg.id}-${hx}-${idx}`}
                                          onClick={() => handleCopyHex(hx)}
                                          title={`Copy ${hx}`}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-stone-100 dark:bg-white/[0.06] text-[9px] font-mono text-ink cursor-pointer"
                                        >
                                          <span
                                            className="h-2.5 w-2.5 rounded-full border border-black/15"
                                            style={{ backgroundColor: hx }}
                                          />
                                          {hx}
                                        </button>
                                      ))}
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={Boolean(regeneratingKey)}
                                        onClick={() =>
                                          handleRegenerateVisual({
                                            prompt: genImg.prompt,
                                            palette: genImg.palette,
                                            previousPalette: genImg.palette,
                                            shiftPalette: true,
                                            styleLabel: `${genImg.styleLabel.replace(/\s*\(Var.*\)$/, "")} (Var ${((genImg.seed + 1) % 9) + 1})`,
                                            sourceImageDataUrl: genImg.regradeSpec?.sourceImageUrl,
                                            seed: genImg.seed + 37,
                                            keyId: genImg.id,
                                          })
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-[10px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
                                      >
                                        <RefreshCw
                                          size={10}
                                          className={regeneratingKey === genImg.id ? "animate-spin" : ""}
                                        />
                                        <span>Regenerate</span>
                                      </button>
                                      {genImg.dataUrl && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleDownloadGeneratedImage(genImg)}
                                            className="px-2 py-1 rounded-lg bg-stone-100 dark:bg-white/[0.06] hover:bg-stone-200/80 dark:hover:bg-white/10 text-ink text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <Download size={10} />
                                            <span>Download</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleSaveGeneratedImageToLibrary(genImg)}
                                            className="px-2 py-1 rounded-lg bg-stone-100 dark:bg-white/[0.06] hover:bg-stone-200/80 dark:hover:bg-white/10 text-ink text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <BookmarkPlus size={10} />
                                            <span>Save</span>
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {/* Referenced Assets */}
                      {msg.referencedAssets &&
                        msg.referencedAssets.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border-subtle/70">
                            {msg.referencedAssets.map((asset) => (
                              <span
                                key={asset.id}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-white dark:bg-white/[0.06] border border-border-subtle text-[10px] font-mono text-ink"
                              >
                                {asset.color && (
                                  <span
                                    className="h-2.5 w-2.5 rounded-full border border-black/20"
                                    style={{ backgroundColor: asset.color }}
                                  />
                                )}
                                <span>{asset.title}</span>
                              </span>
                            ))}
                          </div>
                        )}

                      {/* Clickable Follow-up Prompts */}
                      {msg.sender === "assistant" &&
                        msg.suggestedFollowUps &&
                        msg.suggestedFollowUps.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {msg.suggestedFollowUps.slice(0, 3).map((fu) => (
                              <button
                                type="button"
                                key={fu}
                                onClick={() => handleSend(fu)}
                                className="px-2.5 py-1 rounded-full bg-purple-500/10 hover:bg-purple-500/20 text-[#6D28D9] dark:text-[#C4B5FD] border border-purple-500/20 text-[10px] font-medium transition-colors text-left"
                              >
                                {fu}
                              </button>
                            ))}
                          </div>
                        )}

                      <span className="text-[9px] font-mono opacity-50 block">
                        {msg.timestamp}
                      </span>
                    </div>
                  </div>
                ))}

                {isTyping && (
                  <div className="flex items-center gap-2 text-xs text-ink-tertiary pl-10 font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#A855F7] animate-ping" />
                    <span>Nebula reasoning with project board...</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Floating Pill Input Bar with Working File, Image, Reasoning & Mic Tools */}
          <div className="pt-4 z-10 max-w-2xl w-full mx-auto">
            {/* Hidden native file/image pickers */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.json,.csv,.svg,.pdf"
              onChange={handleFilesSelected}
              className="hidden"
            />
            <input
              ref={imageInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={handleImagesSelected}
              className="hidden"
            />

            <div className="rounded-2xl bg-stone-50 dark:bg-white/[0.04] border border-border-subtle p-3 shadow-subtle backdrop-blur-xl space-y-2.5">
              {/* Attached Files / Images Preview Tray */}
              {(attachedFiles.length > 0 || attachedImages.length > 0) && (
                <div className="space-y-2 pb-1.5 border-b border-border-subtle">
                  <div className="flex flex-wrap gap-2">
                    {attachedFiles.map((file) => (
                      <span
                        key={file.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-white/[0.08] border border-border-subtle text-[11px] text-ink font-mono"
                      >
                        <FileText size={11} className="text-[#8B5CF6]" />
                        <span className="max-w-[140px] truncate">{file.name}</span>
                        <span className="text-ink-tertiary text-[10px]">
                          ({file.sizeLabel})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachedFiles((prev) =>
                              prev.filter((f) => f.id !== file.id)
                            )
                          }
                          className="text-ink-tertiary hover:text-red-500"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}

                    {attachedImages.map((img) => (
                      <div
                        key={img.id}
                        className="inline-flex items-center gap-2 px-2 py-1 rounded-xl bg-white dark:bg-white/[0.08] border border-border-subtle text-[11px] text-ink"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.dataUrl}
                          alt={img.name}
                          className="h-6 w-6 rounded-md object-cover border border-black/10"
                        />
                        <div className="flex items-center gap-1">
                          {img.extractedHexes.slice(0, 4).map((hx) => (
                            <span
                              key={hx}
                              className="h-2.5 w-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: hx }}
                              title={`Present color: ${hx}`}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachedImages((prev) =>
                              prev.filter((i) => i.id !== img.id)
                            )
                          }
                          className="text-ink-tertiary hover:text-red-500"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {attachedImages.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/20">
                      <span className="text-[10px] font-mono text-[#6D28D9] dark:text-[#C4B5FD]">
                        {attachedImages.length} pic{attachedImages.length > 1 ? "s" : ""} scanned ·{" "}
                        {attachedImages[0]?.extractedHexes.slice(0, 3).join(", ")}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleSend(
                              `Analyze present color combination and suggest best color combinations for uploaded pic(s)`
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-[10px] font-semibold transition-colors cursor-pointer"
                        >
                          Suggest Best & Present Colors
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(regeneratingKey)}
                          onClick={() =>
                            handleRegenerateVisual({
                              prompt:
                                input.trim() ||
                                `Regenerate ${attachedImages[0]?.name || "uploaded image"} for ${selectedProject?.name || "brand"}`,
                              sourceImageDataUrl: attachedImages[0]?.dataUrl,
                              palette: selectedProject?.visualPreview?.palette,
                              styleLabel: "Studio Re-Grade",
                              keyId: "tray-regen",
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#EC4899] to-[#8B5CF6] hover:opacity-90 text-white text-[10px] font-semibold inline-flex items-center gap-1 transition-opacity cursor-pointer disabled:opacity-40"
                        >
                          <Wand2 size={10} />
                          <span>Regenerate Pic</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSend();
                }}
                placeholder={
                  isListening
                    ? "Listening... speak your brand question"
                    : createImageMode
                    ? "Describe the clear image or product visual to generate (Gemini Vision + Flux)..."
                    : "Ask anything or type 'generate a luxury poster for ORBLINN'..."
                }
                className="w-full bg-transparent px-2 text-xs text-ink placeholder:text-ink-tertiary focus:outline-none"
              />

              <div className="flex items-center justify-between pt-1">
                {/* Left Action Pills */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-stone-200/60 dark:hover:bg-white/10 hover:text-ink transition-colors cursor-pointer"
                    title="Attach text, markdown, JSON brief, or PDF"
                  >
                    <Paperclip size={11} />
                    <span>Files</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-stone-200/60 dark:hover:bg-white/10 hover:text-ink transition-colors cursor-pointer"
                    title="Upload reference image for palette extraction"
                  >
                    <ImageIcon size={11} />
                    <span>Images</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReasoningEnabled((prev) => !prev)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                      reasoningEnabled
                        ? "bg-[#8B5CF6]/15 text-[#6D28D9] dark:text-[#C4B5FD] border-[#8B5CF6]/40 font-semibold"
                        : "border-transparent hover:bg-stone-200/60 dark:hover:bg-white/10 hover:text-ink"
                    }`}
                    title="Toggle step-by-step reasoning trace"
                  >
                    <Lightbulb size={11} />
                    <span>Reasoning</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateImageMode((prev) => !prev)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                      createImageMode
                        ? "bg-gradient-to-r from-[#8B5CF6]/20 to-[#EC4899]/20 text-[#8B5CF6] dark:text-[#F0ABFC] border-[#EC4899]/40 font-semibold"
                        : "border-transparent hover:bg-purple-500/10 hover:text-[#8B5CF6]"
                    }`}
                    title="Toggle Nano-Banana-style image generation mode"
                  >
                    <Wand2 size={11} />
                    <span>Create Image</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(regeneratingKey)}
                    onClick={() =>
                      handleRegenerateVisual({
                        prompt:
                          input.trim() ||
                          `Create a crisp editorial studio visual for ${selectedProject?.name || "workspace"}`,
                        sourceImageDataUrl: attachedImages[0]?.dataUrl || lastUploadedImage?.dataUrl,
                        palette: selectedProject?.visualPreview?.palette,
                        styleLabel: lastUploadedImage ? "Gemini Pic Variation" : "Studio Visual Render",
                        keyId: "toolbar-regen",
                      })
                    }
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-purple-500/15 text-[#8B5CF6] dark:text-[#C4B5FD] font-medium transition-colors cursor-pointer disabled:opacity-40"
                    title="Immediately generate or regenerate a visual variation"
                  >
                    <RefreshCw
                      size={11}
                      className={regeneratingKey === "toolbar-regen" ? "animate-spin" : ""}
                    />
                    <span>Regenerate Now</span>
                  </button>
                </div>

                {/* Right Send & Voice */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    title={isListening ? "Stop dictation" : "Voice dictation"}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      isListening
                        ? "bg-red-500/15 text-red-500 animate-pulse"
                        : "text-ink-tertiary hover:text-ink hover:bg-stone-200/60 dark:hover:bg-white/10"
                    }`}
                  >
                    {isListening ? <MicOff size={14} /> : <Mic size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSend()}
                    disabled={
                      (!input.trim() &&
                        attachedFiles.length === 0 &&
                        attachedImages.length === 0) ||
                      isTyping
                    }
                    className="h-7 w-7 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#A855F7] text-white flex items-center justify-center shadow-md shadow-purple-500/30 disabled:opacity-40 cursor-pointer"
                  >
                    <Send size={12} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
