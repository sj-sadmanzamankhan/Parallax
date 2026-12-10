"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  AudioLines,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Database,
  Eye,
  FileAudio,
  History,
  ImagePlus,
  Layers,
  Mic,
  Play,
  Sparkles,
  Square,
  Trash2,
  Upload,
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

function severityStyles(severity: AuditSeverity) {
  switch (severity) {
    case "PASS":
      return {
        badge: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
        dot: "bg-emerald-400",
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-400" />,
      };
    case "FAIL":
      return {
        badge: "bg-rose-500/10 text-rose-300 border-rose-500/30",
        dot: "bg-rose-400",
        icon: <XCircle className="h-4 w-4 text-rose-400" />,
      };
    default:
      return {
        badge: "bg-amber-500/10 text-amber-300 border-amber-500/30",
        dot: "bg-amber-400",
        icon: <AlertTriangle className="h-4 w-4 text-amber-400" />,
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
        "Microphone permission denied or unavailable. You can also upload an .mp3/.wav voice note."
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
      setErrorMsg("Upload at least 1 creative image (or click Load Sample Frame).");
      return;
    }
    if (!briefText.trim() && !audioPayload) {
      setErrorMsg("Enter a written brief or record a voice note.");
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
      setErrorMsg(err instanceof Error ? err.message : "Failed to run audit.");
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
    <div className="min-h-screen bg-[#0b0b0d] text-[#f4f2ed]">
      {/* Studio Top Bar */}
      <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-[#0b0b0d]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04]">
              <Eye className="h-4 w-4 text-[#e7d8c1]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-semibold tracking-[0.14em] uppercase">
                  Parallax
                </h1>
                <span className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-[#a09c94]">
                  v1.0 · Multimodal QA
                </span>
              </div>
              <p className="text-xs text-[#8a867e]">
                Fuse frame, written brief & spoken feedback in real time
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
                geminiConfigured
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  geminiConfigured ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {geminiConfigured ? "Gemini 2.5 Flash Live" : "Demo Mode (No API Key)"}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
                supabaseConfigured
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-white/10 bg-white/[0.03] text-[#a09c94]"
              }`}
            >
              <Database className="h-3 w-3" />
              {supabaseConfigured ? "Supabase Connected" : "Supabase Unlinked"}
            </span>

            <nav className="ml-2 flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5 text-xs">
              {(
                [
                  { id: "inspector", label: "Inspector" },
                  { id: "history", label: `History (${history.length})` },
                  { id: "architecture", label: "Architecture" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3 py-1.5 font-medium transition ${
                    activeTab === tab.id
                      ? "bg-[#f4f2ed] text-[#0b0b0d]"
                      : "text-[#a09c94] hover:text-[#f4f2ed]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {activeTab === "inspector" && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: Multimodal Inputs */}
            <section className="space-y-6 lg:col-span-5">
              {/* Project + Preset */}
              <div className="rounded-xl border border-white/[0.09] bg-[#111114] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <label className="font-mono text-[11px] tracking-wider text-[#a09c94] uppercase">
                    01 · Campaign Frame
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setProjectName(SAMPLE_PROJECT_NAME);
                      setBriefText(SAMPLE_BRIEF);
                    }}
                    className="text-xs text-[#e7d8c1] underline-offset-4 hover:underline"
                  >
                    Reset Sample Brief
                  </button>
                </div>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Campaign or client task name"
                  className="w-full rounded-lg border border-white/10 bg-[#0b0b0d] px-3.5 py-2.5 text-sm text-[#f4f2ed] placeholder:text-[#5c5953] focus:border-[#e7d8c1]/50 focus:outline-none"
                />
              </div>

              {/* Image Dropzone */}
              <div className="rounded-xl border border-white/[0.09] bg-[#111114] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-[11px] tracking-wider text-[#a09c94] uppercase">
                    02 · Exported Artwork ({images.length}/4)
                  </span>
                  <button
                    type="button"
                    onClick={generateSampleTestFrame}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-[#e7d8c1] hover:bg-white/[0.08]"
                  >
                    <Sparkles className="h-3 w-3" />
                    Load Sample Frame
                  </button>
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleImageFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-white/15 bg-[#0b0b0d]/70 px-4 py-6 text-center transition hover:border-[#e7d8c1]/40"
                >
                  <ImagePlus className="mb-2 h-6 w-6 text-[#a09c94]" />
                  <p className="text-sm font-medium text-[#f4f2ed]">
                    Drop 1–4 ad creatives here
                  </p>
                  <p className="mt-1 text-xs text-[#7c7870]">
                    PNG, JPG, WEBP · e.g. 1080×1080, 1080×1920, 1080×1350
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
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    {images.map((img) => (
                      <div
                        key={img.id}
                        className="group relative overflow-hidden rounded-lg border border-white/10 bg-[#0b0b0d]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.previewUrl}
                          alt={img.name}
                          className="h-32 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setImages((prev) => prev.filter((x) => x.id !== img.id))
                          }
                          className="absolute top-2 right-2 rounded-md bg-black/75 p-1 text-white/80 opacity-0 transition group-hover:opacity-100 hover:text-rose-400"
                          title="Remove asset"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <div className="border-t border-white/10 px-2.5 py-1.5">
                          <p className="truncate font-mono text-[11px] text-[#f4f2ed]">
                            {img.name}
                          </p>
                          <p className="font-mono text-[10px] text-[#8a867e]">
                            {img.width}×{img.height}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Brief + Live Voice Note */}
              <div className="rounded-xl border border-white/[0.09] bg-[#111114] p-5 space-y-4">
                <div>
                  <label className="mb-2 block font-mono text-[11px] tracking-wider text-[#a09c94] uppercase">
                    03 · Written Brief & Client Rules
                  </label>
                  <textarea
                    rows={6}
                    value={briefText}
                    onChange={(e) => setBriefText(e.target.value)}
                    placeholder="Paste email feedback, offer dates, disclaimers, or brand rules..."
                    className="w-full rounded-lg border border-white/10 bg-[#0b0b0d] p-3 text-xs leading-relaxed text-[#f4f2ed] placeholder:text-[#5c5953] focus:border-[#e7d8c1]/50 focus:outline-none"
                  />
                </div>

                <div className="border-t border-white/[0.08] pt-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="font-mono text-[11px] tracking-wider text-[#a09c94] uppercase">
                      04 · Live Voice Override (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      className="inline-flex items-center gap-1 text-xs text-[#a09c94] hover:text-[#f4f2ed]"
                    >
                      <Upload className="h-3 w-3" />
                      Upload Audio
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
                        className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-[#f4f2ed] transition hover:bg-white/[0.1]"
                      >
                        <Mic className="h-3.5 w-3.5 text-[#e7d8c1]" />
                        Record Voice Note
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-200"
                      >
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
                          className="rounded p-1.5 text-[#8a867e] hover:text-rose-400"
                          title="Clear audio"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-[11px] text-[#7c7870]">
                    Example: &ldquo;Actually change Offer Ends to Jan 6 and hide the lower legs under the gradient.&rdquo;
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={isRunning}
                onClick={runAudit}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f4f2ed] px-5 py-3.5 text-sm font-semibold text-[#0b0b0d] transition hover:bg-[#e7d8c1] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-current" />
                {isRunning
                  ? "Running 2-Step Multimodal QA Agent..."
                  : "Run Multimodal QA Agent"}
              </button>
            </section>

            {/* Right Column: Agent Trace & Audit Results */}
            <section className="lg:col-span-7">
              {!result ? (
                <div className="flex h-full min-h-[520px] flex-col justify-between rounded-xl border border-white/[0.09] bg-[#111114] p-8">
                  <div>
                    <p className="font-mono text-[11px] tracking-wider text-[#a09c94] uppercase">
                      Awaiting Frame Inspection
                    </p>
                    <h2 className="mt-2 text-2xl font-medium tracking-tight text-[#f4f2ed]">
                      Catch what tired eyes miss before the client sees it.
                    </h2>
                    <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#a09c94]">
                      Parallax executes a 2-step multimodal pipeline in real time:
                    </p>

                    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-lg border border-white/[0.08] bg-[#0b0b0d] p-4">
                        <div className="flex items-center gap-2 text-xs font-medium text-[#e7d8c1]">
                          <AudioLines className="h-4 w-4" />
                          Agent 1 · Constraint Synthesizer
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#8a867e]">
                          Fuses your written brief with live spoken mic feedback, prioritizing voice overrides automatically.
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/[0.08] bg-[#0b0b0d] p-4">
                        <div className="flex items-center gap-2 text-xs font-medium text-[#e7d8c1]">
                          <Layers className="h-4 w-4" />
                          Agent 2 · Visual Frame Inspector
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#8a867e]">
                          Audits every uploaded creative against those rules—dates, disclaimers, overlap, crops, and contrast—then logs to Supabase.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 border-t border-white/[0.08] pt-5 font-mono text-xs text-[#7c7870]">
                    Tip: Click &ldquo;Load Sample Frame&rdquo; on the left, optionally record a quick voice note, and hit Run.
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Verdict Header */}
                  <div className="rounded-xl border border-white/[0.09] bg-[#111114] p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-semibold ${
                              severityStyles(result.overallStatus).badge
                            }`}
                          >
                            {severityStyles(result.overallStatus).icon}
                            OVERALL: {result.overallStatus}
                          </span>
                          <span className="rounded border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-[#a09c94]">
                            {result.mode === "live-gemini"
                              ? "Live Gemini 2.5 Flash"
                              : "Simulated Demo Mode"}
                          </span>
                          {result.persistedToSupabase && (
                            <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                              Saved to Supabase
                            </span>
                          )}
                        </div>
                        <h2 className="mt-3 text-lg font-medium text-[#f4f2ed]">
                          {result.projectName}
                        </h2>
                      </div>

                      <button
                        type="button"
                        onClick={copyChecklist}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#f4f2ed] hover:bg-white/[0.08]"
                      >
                        {copiedChecklist ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="h-3.5 w-3.5" />
                            Copy Fix Checklist
                          </>
                        )}
                      </button>
                    </div>

                    {/* 2-Step Agent Trace */}
                    <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2">
                      {result.agentTrace.map((step) => (
                        <div
                          key={step.step}
                          className="rounded-lg border border-white/[0.08] bg-[#0b0b0d] p-3"
                        >
                          <div className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-[#e7d8c1]">
                              Step {step.step} · {step.agent}
                            </span>
                            <span className="text-[#7c7870]">
                              {step.durationMs}ms
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-[#a09c94]">
                            {step.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Voice Transcript + Synthesized Rules */}
                  <div className="rounded-xl border border-white/[0.09] bg-[#111114] p-6 space-y-4">
                    {result.voiceTranscript && (
                      <div className="rounded-lg border border-[#e7d8c1]/25 bg-[#e7d8c1]/[0.05] p-3.5">
                        <div className="flex items-center gap-2 font-mono text-[11px] text-[#e7d8c1] uppercase">
                          <FileAudio className="h-3.5 w-3.5" />
                          Spoken Voice Note Transcript
                        </div>
                        <p className="mt-1.5 text-sm italic text-[#f4f2ed]">
                          &ldquo;{result.voiceTranscript}&rdquo;
                        </p>
                      </div>
                    )}

                    <div>
                      <h3 className="font-mono text-[11px] tracking-wider text-[#a09c94] uppercase">
                        Synthesized QA Rules ({result.extractedRules.length})
                      </h3>
                      <ul className="mt-2.5 space-y-1.5">
                        {result.extractedRules.map((rule, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs leading-relaxed text-[#d7d3cb]"
                          >
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#e7d8c1]" />
                            <span>{rule}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Per-Asset Cards */}
                  <div className="space-y-4">
                    {result.assetResults.map((asset, i) => {
                      const st = severityStyles(asset.status);
                      return (
                        <div
                          key={i}
                          className="rounded-xl border border-white/[0.09] bg-[#111114] p-6"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="font-mono text-sm font-medium text-[#f4f2ed]">
                                {asset.assetName}
                              </p>
                              <p className="font-mono text-[11px] text-[#8a867e]">
                                Aspect/Dims: {asset.aspectGuess}
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono text-xs text-[#a09c94]">
                                Score:{" "}
                                <strong className="text-[#f4f2ed]">
                                  {asset.score}/100
                                </strong>
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs ${st.badge}`}
                              >
                                {st.icon}
                                {asset.status}
                              </span>
                            </div>
                          </div>

                          <p className="mt-3 text-xs leading-relaxed text-[#b9b5ac]">
                            {asset.summary}
                          </p>

                          <div className="mt-4 space-y-2.5">
                            {asset.issues.map((issue, j) => {
                              const ist = severityStyles(issue.severity);
                              return (
                                <div
                                  key={j}
                                  className="rounded-lg border border-white/[0.07] bg-[#0b0b0d] p-3.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-[11px] text-[#e7d8c1]">
                                      {issue.category}
                                    </span>
                                    <span
                                      className={`rounded border px-2 py-0.5 font-mono text-[10px] ${ist.badge}`}
                                    >
                                      {issue.severity}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 text-xs text-[#f4f2ed]">
                                    {issue.finding}
                                  </p>
                                  <p className="mt-1 text-xs text-[#8a867e]">
                                    Fix: {issue.fix}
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
          <div className="rounded-xl border border-white/[0.09] bg-[#111114] p-6">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#e7d8c1]" />
                <h2 className="text-base font-medium">
                  Persisted Supabase Audit History
                </h2>
              </div>
              <button
                type="button"
                onClick={refreshStatusAndHistory}
                className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-[#a09c94] hover:text-[#f4f2ed]"
              >
                Refresh
              </button>
            </div>

            {!supabaseConfigured ? (
              <div className="rounded-lg border border-white/10 bg-[#0b0b0d] p-6 text-sm text-[#a09c94]">
                <p className="font-medium text-[#f4f2ed]">
                  Supabase is not linked yet.
                </p>
                <p className="mt-1.5 text-xs leading-relaxed">
                  Run <code className="font-mono text-[#e7d8c1]">supabase/schema.sql</code> in your Supabase SQL Editor and add{" "}
                  <code className="font-mono text-[#e7d8c1]">NEXT_PUBLIC_SUPABASE_URL</code> +{" "}
                  <code className="font-mono text-[#e7d8c1]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
                  <code className="font-mono text-[#e7d8c1]">.env.local</code>.
                </p>
              </div>
            ) : history.length === 0 ? (
              <p className="text-sm text-[#8a867e]">
                No audits saved yet. Run your first multimodal inspection in the Inspector tab.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.08]">
                {history.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => loadHistoryRecord(rec)}
                    className="flex w-full items-center justify-between gap-4 py-3.5 text-left transition hover:bg-white/[0.02]"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#f4f2ed]">
                        {rec.project_name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#8a867e]">
                        {new Date(rec.created_at).toLocaleString()} ·{" "}
                        {rec.asset_count} asset(s)
                        {rec.voice_transcript ? " · + Voice Note" : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-xs ${
                        severityStyles(rec.overall_status).badge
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
          <div className="rounded-xl border border-white/[0.09] bg-[#111114] p-8 space-y-6">
            <div>
              <p className="font-mono text-[11px] tracking-wider text-[#a09c94] uppercase">
                System Architecture · Domain #9 Multimodal & Real-Time AI
              </p>
              <h2 className="mt-2 text-xl font-medium">
                2-Step Multimodal QA Agent Pipeline
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              {[
                {
                  title: "1. Multimodal Client",
                  sub: "Next.js + MediaRecorder",
                  desc: "Captures 1–4 exported creatives (PNG/JPG/WEBP), written email brief, and live mic audio stream.",
                },
                {
                  title: "2. Agent 1: Synthesizer",
                  sub: "@google/genai · gemini-2.5-flash",
                  desc: "Fuses spoken audio + written brief simultaneously, prioritizing voice overrides into structured QA rules.",
                },
                {
                  title: "3. Agent 2: Frame QA",
                  sub: "@google/genai · Structured JSON",
                  desc: "Inspects all images against synthesized rules for copy/date, disclaimer, overlap, crop, and contrast defects.",
                },
                {
                  title: "4. Persistence & Handoff",
                  sub: "Supabase PostgreSQL (qa_audits)",
                  desc: "Stores audit history, transcripts, scores, and generates a 1-click copyable fix checklist.",
                },
              ].map((node) => (
                <div
                  key={node.title}
                  className="rounded-lg border border-white/10 bg-[#0b0b0d] p-4"
                >
                  <p className="font-mono text-xs font-semibold text-[#e7d8c1]">
                    {node.title}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-[#7c7870]">
                    {node.sub}
                  </p>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#a09c94]">
                    {node.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
