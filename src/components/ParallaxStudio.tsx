"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Aperture,
  ArrowUpRight,
  AudioLines,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Database,
  FileAudio,
  FilePlus2,
  History,
  ImagePlus,
  Layers,
  Maximize2,
  Mic,
  Play,
  Square,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import type {
  AudioPayload,
  AuditSeverity,
  ImagePayload,
  ParallaxAuditResponse,
  SavedAuditRecord,
} from "@/lib/types";

interface LocalImage extends ImagePayload {
  previewUrl: string;
}

const SAMPLE_PROJECT_NAME = "Holiday Sale Paid Social — Multi-Spec";
const SAMPLE_BRIEF = `Campaign: Winter Holiday Sale (1080x1080, 1080x1920, 1080x1350)
Headline Offer: "Save Up to 40%" and "Passes As Low As $6/Month"
Offer Ends: Jan 6 (must NOT say Jan 3)
Required Legal Disclaimer at bottom: "* After down payment. Total price $55.99 + tax. Payment plan terms & restrictions apply."
Visual Rules:
- Keep Season Pass card upfront inside the stocking graphic (no stocking behind ride photos).
- Deep blue gradient must cleanly mask lower-edge foot/leg crops.
- High text contrast on light sky backgrounds.`;

function severityTokens(severity: AuditSeverity) {
  switch (severity) {
    case "PASS":
      return {
        badge:
          "border-[var(--status-pass-border)] bg-[var(--status-pass-bg)] text-[var(--status-pass-fg)]",
        bar: "bg-[#12B76A]",
        icon: <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-pass-fg)]" />,
      };
    case "FAIL":
      return {
        badge:
          "border-[var(--status-fail-border)] bg-[var(--status-fail-bg)] text-[var(--status-fail-fg)]",
        bar: "bg-[#F04438]",
        icon: <XCircle className="h-3.5 w-3.5 text-[var(--status-fail-fg)]" />,
      };
    default:
      return {
        badge:
          "border-[var(--status-flag-border)] bg-[var(--status-flag-bg)] text-[var(--status-flag-fg)]",
        bar: "bg-[#F79009]",
        icon: <AlertTriangle className="h-3.5 w-3.5 text-[var(--status-flag-fg)]" />,
      };
  }
}

function readImageDimensions(
  dataUrl: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.width, height: img.height });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = dataUrl;
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1] || "";
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export default function ParallaxStudio() {
  const [activeTab, setActiveTab] = useState<
    "inspector" | "history" | "architecture"
  >("inspector");

  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(false);
  const [history, setHistory] = useState<SavedAuditRecord[]>([]);

  const [projectName, setProjectName] = useState(SAMPLE_PROJECT_NAME);
  const [briefText, setBriefText] = useState(SAMPLE_BRIEF);
  const [images, setImages] = useState<LocalImage[]>([]);
  const [lightboxImage, setLightboxImage] = useState<LocalImage | null>(null);

  const [audioPayload, setAudioPayload] = useState<AudioPayload | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ParallaxAuditResponse | null>(null);
  const [copiedChecklist, setCopiedChecklist] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const refreshStatusAndHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/audits");
      if (!res.ok) return;
      const data = (await res.json()) as {
        geminiConfigured: boolean;
        supabaseConfigured: boolean;
        audits: SavedAuditRecord[];
      };
      setGeminiConfigured(data.geminiConfigured);
      setSupabaseConfigured(data.supabaseConfigured);
      setHistory(data.audits || []);
    } catch {
      // Ignore silent status fetch issues
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/audits")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            geminiConfigured: boolean;
            supabaseConfigured: boolean;
            audits: SavedAuditRecord[];
          } | null
        ) => {
          if (cancelled || !data) return;
          setGeminiConfigured(data.geminiConfigured);
          setSupabaseConfigured(data.supabaseConfigured);
          setHistory(data.audits || []);
        }
      )
      .catch(() => {
        // Ignore silent status fetch issues
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxImage(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImage]);

  const handleImageFiles = async (fileList: FileList | null) => {
    if (!fileList) return;
    setErrorMsg(null);
    const remaining = Math.max(0, 4 - images.length);
    const selected = Array.from(fileList).slice(0, remaining);

    const parsed: LocalImage[] = [];
    for (const file of selected) {
      if (!file.type.startsWith("image/")) continue;
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const dims = await readImageDimensions(dataUrl);
      parsed.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        mimeType: file.type,
        dataBase64: dataUrl.split(",")[1] || "",
        previewUrl: dataUrl,
        width: dims.width,
        height: dims.height,
      });
    }
    setImages((prev) => [...prev, ...parsed]);
  };

  const generateSampleTestFrame = async () => {
    setErrorMsg(null);
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 0, 1080);
    grad.addColorStop(0, "#dbeafe");
    grad.addColorStop(0.55, "#1e3a8a");
    grad.addColorStop(1, "#09132e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle festive banner block with intentional QA defects for testing
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(80, 100, 920, 420);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 74px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("HOLIDAY SALE", 540, 230);

    ctx.fillStyle = "#fde047";
    ctx.font = "bold 92px sans-serif";
    ctx.fillText("SAVE UP TO 35%", 540, 345);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 42px sans-serif";
    ctx.fillText("Offer Ends Jan 3", 540, 440);

    // Deliberately low-contrast text on light top strip + missing disclaimer at bottom
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 28px sans-serif";
    ctx.fillText("Gift new memories together", 540, 72);

    const dataUrl = canvas.toDataURL("image/png");
    setImages((prev) =>
      prev.length >= 4
        ? prev
        : [
            ...prev,
            {
              id: `sample-${Date.now()}`,
              name: "holiday-sale-sample-1080x1080.png",
              mimeType: "image/png",
              dataBase64: dataUrl.split(",")[1] || "",
              previewUrl: dataUrl,
              width: 1080,
              height: 1080,
            },
          ]
    );
  };

  const startRecording = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const base64 = await blobToBase64(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        setAudioPayload({
          mimeType,
          dataBase64: base64,
          durationSec: recordingSeconds,
        });
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        "Microphone permission denied or unavailable. Upload an .mp3 or .wav file instead."
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  const handleAudioUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    const base64 = await blobToBase64(file);
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    setAudioPayload({
      mimeType: file.type || "audio/mp3",
      dataBase64: base64,
    });
  };

  const runAudit = async () => {
    setErrorMsg(null);
    if (images.length === 0) {
      setErrorMsg("Upload at least 1 creative frame or load the sample frame.");
      return;
    }
    if (!briefText.trim() && !audioPayload) {
      setErrorMsg("Enter a written brief or record a voice override.");
      return;
    }

    setIsRunning(true);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName,
          briefText,
          images: images.map(({ id, name, mimeType, dataBase64, width, height }) => ({
            id,
            name,
            mimeType,
            dataBase64,
            width,
            height,
          })),
          audio: audioPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Audit failed");
      }
      setResult(data as ParallaxAuditResponse);
      refreshStatusAndHistory();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to complete QA audit."
      );
    } finally {
      setIsRunning(false);
    }
  };

  const copyChecklist = async () => {
    if (!result) return;
    const text = [
      `Parallax QA Audit — ${result.projectName} [${result.overallStatus}]`,
      ...result.fixChecklist.map((item, idx) => `${idx + 1}. ${item}`),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopiedChecklist(true);
    setTimeout(() => setCopiedChecklist(false), 1800);
  };

  const loadHistoryRecord = (rec: SavedAuditRecord) => {
    setProjectName(rec.project_name);
    setBriefText(rec.brief_text);
    setResult({
      id: rec.id,
      createdAt: rec.created_at,
      mode: "live-gemini",
      persistedToSupabase: true,
      projectName: rec.project_name,
      overallStatus: rec.overall_status,
      voiceTranscript: rec.voice_transcript,
      extractedRules: rec.extracted_rules,
      assetResults: rec.asset_results,
      fixChecklist: rec.fix_checklist,
      agentTrace: rec.agent_trace,
    });
    setActiveTab("inspector");
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top SaaS Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white">
              <Aperture className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Parallax
              </h1>
              <span className="text-[var(--border-strong)]">/</span>
              <span className="text-sm font-medium text-[var(--text-secondary)]">
                Creative QA Studio
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Compact Infrastructure Telemetry */}
            <div className="hidden items-center gap-3.5 border-r border-[var(--border-hairline)] pr-3.5 sm:flex">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-secondary)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    geminiConfigured ? "bg-[#12B76A]" : "bg-[#F79009]"
                  }`}
                />
                {geminiConfigured ? "Gemini 2.5 Flash" : "Simulated Mode"}
              </span>

              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-secondary)]">
                <Database className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {supabaseConfigured ? "Supabase Connected" : "Supabase Unlinked"}
              </span>
            </div>

            {/* Segmented View Switcher */}
            <nav
              aria-label="Workspace views"
              className="flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1 text-[13px]"
            >
              {(
                [
                  { id: "inspector", label: "Inspector" },
                  { id: "history", label: `Audit History (${history.length})` },
                  { id: "architecture", label: "Pipeline" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3 py-1.5 font-medium transition-all duration-150 ${
                    activeTab === tab.id
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(16,24,40,0.06)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-6 py-6">
        {activeTab === "inspector" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Rail: Multimodal Inputs */}
            <section className="space-y-4 lg:col-span-5">
              {/* Campaign Identifier */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                <div className="mb-2.5 flex items-center justify-between">
                  <label
                    htmlFor="project-name"
                    className="text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Campaign Name
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setProjectName(SAMPLE_PROJECT_NAME);
                      setBriefText(SAMPLE_BRIEF);
                    }}
                    className="text-[13px] font-medium text-[var(--accent-blue)] transition-colors hover:underline"
                  >
                    Reset sample brief
                  </button>
                </div>
                <input
                  id="project-name"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. Holiday Sale Paid Social — Multi-Spec"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:ring-2 focus:ring-[var(--accent-blue)]/15 focus:outline-none"
                />
              </div>

              {/* Creative Assets */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                <div className="mb-3.5 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Exported Creative Assets
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Attach up to 4 frames for visual inspection ({images.length}/4)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={generateSampleTestFrame}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    <FilePlus2 className="h-4 w-4 text-[var(--text-secondary)]" />
                    Load sample frame
                  </button>
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleImageFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-6 text-center transition-colors hover:border-[var(--accent-blue)] hover:bg-[#EFF6FF]/40"
                >
                  <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                    <ImagePlus className="h-5 w-5 text-[var(--text-secondary)]" />
                  </div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Click to upload or drag &amp; drop
                  </p>
                  <p className="mt-1 font-mono text-xs text-[var(--text-muted)]">
                    PNG, JPG, WEBP · 1080×1080, 1080×1920, 1080×1350
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleImageFiles(e.target.files)}
                  />
                </div>

                {images.length > 0 && (
                  <div className="mt-3.5 grid grid-cols-2 gap-3">
                    {images.map((img) => (
                      <div
                        key={img.id}
                        className="group relative overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxImage(img)}
                          className="relative block w-full text-left"
                          title="Click to inspect full resolution"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.previewUrl}
                            alt={img.name}
                            className="h-32 w-full object-cover transition-transform duration-150 group-hover:scale-[1.02]"
                          />
                          <span className="absolute right-2 bottom-2 rounded-md bg-[var(--bg-surface)]/90 p-1 text-[var(--text-primary)] opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                            <Maximize2 className="h-3 w-3" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setImages((prev) => prev.filter((x) => x.id !== img.id))
                          }
                          className="absolute top-2 right-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 p-1 text-[var(--text-secondary)] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 hover:text-[var(--status-fail-fg)]"
                          title="Remove asset"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>

                        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2">
                          <p className="truncate font-mono text-xs font-medium text-[var(--text-primary)]">
                            {img.name}
                          </p>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                            {img.width}×{img.height}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Written Brief + Voice Override */}
              <div className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                <div>
                  <label
                    htmlFor="brief-input"
                    className="mb-2 block text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Written Brief &amp; Brand Rules
                  </label>
                  <textarea
                    id="brief-input"
                    rows={6}
                    value={briefText}
                    onChange={(e) => setBriefText(e.target.value)}
                    placeholder="Paste email feedback, offer dates, disclaimers, or visual guidelines..."
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:ring-2 focus:ring-[var(--accent-blue)]/15 focus:outline-none"
                  />
                </div>

                <div className="border-t border-[var(--border-hairline)] pt-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Voice Override{" "}
                        <span className="font-normal text-[var(--text-muted)]">
                          (Optional)
                        </span>
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        Spoken updates take precedence over the written brief.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                    >
                      <Upload className="h-4 w-4" />
                      Upload audio
                    </button>
                    <input
                      ref={audioInputRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => handleAudioUpload(e.target.files?.[0])}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <Mic className="h-4 w-4 text-[var(--accent-blue)]" />
                        Record voice note
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 font-mono text-[13px] font-medium tabular-nums text-[var(--accent-record)]"
                      >
                        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--accent-record)]" />
                        <Square className="h-3.5 w-3.5 fill-current" />
                        Stop ({recordingSeconds}s)
                      </button>
                    )}

                    {audioUrl && (
                      <div className="flex flex-1 items-center gap-2">
                        <audio controls src={audioUrl} className="h-8 flex-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setAudioPayload(null);
                            setAudioUrl(null);
                          }}
                          className="rounded-md p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--status-fail-fg)]"
                          title="Clear audio"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-[var(--status-fail-border)] bg-[var(--status-fail-bg)] px-4 py-3 text-sm font-medium text-[var(--status-fail-fg)]">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={isRunning}
                onClick={runAudit}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 py-3.5 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(16,24,40,0.12)] transition-colors duration-150 hover:bg-[#1D2939] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Play className="h-4 w-4 fill-current" />
                {isRunning
                  ? "Running 2-Step QA Inspection..."
                  : "Run QA Audit"}
              </button>
            </section>

            {/* Right Stage: Inspection Output */}
            <section className="lg:col-span-7">
              {!result ? (
                <div className="flex h-full min-h-[540px] flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                  <div>
                    <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
                      <span className="font-mono text-xs font-medium text-[var(--text-secondary)] uppercase">
                        Inspection Stage · Idle
                      </span>
                      <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)]">
                        2-Step Pipeline
                      </span>
                    </div>

                    <h2 className="mt-6 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                      Audit creative deliverables before client handoff
                    </h2>
                    <p className="mt-2.5 max-w-[60ch] text-sm leading-relaxed text-[var(--text-secondary)]">
                      Upload 1–4 exported frames and a written brief on the left, or record a live voice override. Parallax synthesizes the final ruleset and inspects every asset for compliance and visual defects.
                    </p>

                    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                            <AudioLines className="h-4 w-4 text-[var(--accent-blue)]" />
                            1. Constraint Synthesizer
                          </span>
                          <span className="font-mono text-xs text-[var(--text-muted)]">
                            BRIEF + MIC
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                          Transcribes spoken feedback and merges voice overrides with written rules into a single source of truth.
                        </p>
                      </div>

                      <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                            <Layers className="h-4 w-4 text-[var(--accent-blue)]" />
                            2. Visual Frame Inspector
                          </span>
                          <span className="font-mono text-xs text-[var(--text-muted)]">
                            VISION + JSON
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                          Audits each frame for copy/date accuracy, legal disclaimers, element overlap, crop safety, and text contrast.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4 text-[13px] text-[var(--text-secondary)]">
                    <span>
                      Tip: Click <strong className="font-semibold text-[var(--text-primary)]">Load sample frame</strong> to test with a 1080×1080 creative containing intentional defects.
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      Auto-saved to Supabase
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Executive Verdict Card */}
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono text-xs font-semibold ${
                              severityTokens(result.overallStatus).badge
                            }`}
                          >
                            {severityTokens(result.overallStatus).icon}
                            OVERALL: {result.overallStatus}
                          </span>
                          <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)]">
                            {result.mode === "live-gemini"
                              ? "Live Gemini 2.5 Flash"
                              : "Simulated Demo"}
                          </span>
                          {result.persistedToSupabase && (
                            <span className="rounded-md border border-[var(--status-pass-border)] bg-[var(--status-pass-bg)] px-2.5 py-1 font-mono text-xs text-[var(--status-pass-fg)]">
                              Saved to Supabase
                            </span>
                          )}
                        </div>
                        <h2 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                          {result.projectName}
                        </h2>
                      </div>

                      <button
                        type="button"
                        onClick={copyChecklist}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        {copiedChecklist ? (
                          <>
                            <Check className="h-4 w-4 text-[var(--status-pass-fg)]" />
                            Copied checklist
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="h-4 w-4 text-[var(--text-secondary)]" />
                            Copy Fix Checklist
                          </>
                        )}
                      </button>
                    </div>

                    {/* 2-Step Agent Trace */}
                    <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
                      {result.agentTrace.map((step) => (
                        <div
                          key={step.step}
                          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5"
                        >
                          <div className="flex items-center justify-between font-mono text-xs">
                            <span className="font-semibold text-[var(--text-primary)]">
                              Step {step.step} · {step.agent}
                            </span>
                            <span className="tabular-nums text-[var(--text-muted)]">
                              {step.durationMs}ms
                            </span>
                          </div>
                          <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
                            {step.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Voice Transcript + Synthesized Rules */}
                  <div className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                    {result.voiceTranscript && (
                      <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4">
                        <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#1D4ED8] uppercase">
                          <FileAudio className="h-4 w-4" />
                          Spoken Voice Override Transcript
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-primary)]">
                          &ldquo;{result.voiceTranscript}&rdquo;
                        </p>
                      </div>
                    )}

                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Synthesized QA Rules ({result.extractedRules.length})
                      </h3>
                      <ul className="mt-3 space-y-2.5">
                        {result.extractedRules.map((rule, idx) => {
                          const isOverride = rule.includes("[Voice Override]");
                          const cleanRule = rule
                            .replace("[Voice Override]", "")
                            .trim();
                          return (
                            <li
                              key={idx}
                              className="flex items-start gap-3 text-sm leading-relaxed text-[var(--text-secondary)]"
                            >
                              <span className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                {isOverride && (
                                  <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#1D4ED8]">
                                    VOICE OVERRIDE
                                  </span>
                                )}
                                <span className="text-[var(--text-primary)]">
                                  {cleanRule}
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>

                  {/* Per-Asset Inspection Cards */}
                  <div className="space-y-4">
                    {result.assetResults.map((asset, i) => {
                      const st = severityTokens(asset.status);
                      return (
                        <div
                          key={i}
                          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
                            <div>
                              <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                                {asset.assetName}
                              </p>
                              <p className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                                {asset.aspectGuess}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-20 overflow-hidden rounded-full bg-[var(--bg-hover)]">
                                  <div
                                    className={`h-full rounded-full ${st.bar}`}
                                    style={{
                                      width: `${Math.min(100, Math.max(0, asset.score))}%`,
                                    }}
                                  />
                                </div>
                                <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                                  {asset.score}/100
                                </span>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs font-semibold ${st.badge}`}
                              >
                                {st.icon}
                                {asset.status}
                              </span>
                            </div>
                          </div>

                          <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-[var(--text-secondary)]">
                            {asset.summary}
                          </p>

                          <div className="mt-4 space-y-3">
                            {asset.issues.map((issue, j) => {
                              const ist = severityTokens(issue.severity);
                              return (
                                <div
                                  key={j}
                                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-xs font-semibold text-[var(--text-primary)] uppercase">
                                      {issue.category}
                                    </span>
                                    <span
                                      className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold ${ist.badge}`}
                                    >
                                      {issue.severity}
                                    </span>
                                  </div>
                                  <p className="mt-2 text-sm font-medium text-[var(--text-primary)]">
                                    {issue.finding}
                                  </p>
                                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                                    <span className="font-mono text-xs font-semibold text-[var(--text-muted)]">
                                      FIX:
                                    </span>{" "}
                                    {issue.fix}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "history" && (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[var(--text-secondary)]" />
                <h2 className="text-lg font-semibold tracking-[-0.02em]">
                  Audit History
                </h2>
              </div>
              <button
                type="button"
                onClick={refreshStatusAndHistory}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                Refresh
              </button>
            </div>

            {!supabaseConfigured ? (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-5 text-sm text-[var(--text-secondary)]">
                <p className="font-semibold text-[var(--text-primary)]">
                  Supabase is not linked yet
                </p>
                <p className="mt-1.5 text-sm leading-relaxed">
                  Run{" "}
                  <code className="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    supabase/schema.sql
                  </code>{" "}
                  in your Supabase SQL Editor and add{" "}
                  <code className="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    NEXT_PUBLIC_SUPABASE_URL
                  </code>{" "}
                  +{" "}
                  <code className="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    NEXT_PUBLIC_SUPABASE_ANON_KEY
                  </code>{" "}
                  to{" "}
                  <code className="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    .env.local
                  </code>
                  .
                </p>
              </div>
            ) : history.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No audits saved yet. Run your first inspection in the Inspector tab.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {history.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => loadHistoryRecord(rec)}
                    className="group flex w-full items-center justify-between gap-4 rounded-lg px-3 py-3.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    <div>
                      <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                        {rec.project_name}
                        <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
                      </p>
                      <p className="mt-1 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {new Date(rec.created_at).toLocaleString()} ·{" "}
                        {rec.asset_count} asset(s)
                        {rec.voice_transcript ? " · + Voice Override" : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold ${
                        severityTokens(rec.overall_status).badge
                      }`}
                    >
                      {rec.overall_status}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "architecture" && (
          <div className="space-y-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="border-b border-[var(--border-hairline)] pb-4">
              <p className="font-mono text-xs font-medium text-[var(--text-secondary)] uppercase">
                System Architecture · Domain #9 Multimodal &amp; Real-Time AI
              </p>
              <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                2-Step Multimodal QA Agent Pipeline
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              {[
                {
                  title: "01. Multimodal Client",
                  sub: "Next.js + MediaRecorder",
                  desc: "Captures 1–4 exported creatives (PNG/JPG/WEBP), written email brief, and live mic audio stream.",
                },
                {
                  title: "02. Agent 1: Synthesizer",
                  sub: "@google/genai · gemini-2.5-flash",
                  desc: "Fuses spoken audio + written brief simultaneously, prioritizing voice overrides into structured QA rules.",
                },
                {
                  title: "03. Agent 2: Frame QA",
                  sub: "@google/genai · Structured JSON",
                  desc: "Inspects all images against synthesized rules for copy/date, disclaimer, overlap, crop, and contrast defects.",
                },
                {
                  title: "04. Persistence & Handoff",
                  sub: "Supabase PostgreSQL (qa_audits)",
                  desc: "Stores audit history, transcripts, scores, and generates a 1-click copyable fix checklist.",
                },
              ].map((node) => (
                <div
                  key={node.title}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4"
                >
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {node.title}
                  </p>
                  <p className="mt-1 font-mono text-xs font-medium text-[var(--accent-blue)]">
                    {node.sub}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {node.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Asset Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/70 p-6 backdrop-blur-[2px]"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {lightboxImage.name}
                </span>
                <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {lightboxImage.width}×{lightboxImage.height}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="rounded-md p-1 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                title="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-[80vh] items-center justify-center bg-[var(--bg-subtle)] p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxImage.previewUrl}
                alt={lightboxImage.name}
                className="max-h-[75vh] max-w-full rounded border border-[var(--border-hairline)] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
