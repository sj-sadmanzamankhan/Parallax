"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  AudioLines,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCopy,
  Database,
  Download,
  FileAudio,
  FilePlus2,
  History,
  ImagePlus,
  Layers,
  Maximize2,
  Mic,
  Pause,
  Play,
  Square,
  Trash2,
  Upload,
  Video,
  X,
  XCircle,
} from "lucide-react";
import {
  GEMINI_MODEL_OPTIONS,
  type AudioPayload,
  type AuditSeverity,
  type GeminiModelId,
  type ImagePayload,
  type ParallaxAuditResponse,
  type SavedAuditRecord,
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
        badge: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
        bar: "bg-emerald-400",
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-400" />,
      };
    case "FAIL":
      return {
        badge: "border-rose-500/35 bg-rose-500/10 text-rose-300",
        bar: "bg-rose-400",
        icon: <XCircle className="h-4 w-4 text-rose-400" />,
      };
    default:
      return {
        badge: "border-amber-500/35 bg-amber-500/10 text-amber-300",
        bar: "bg-amber-400",
        icon: <AlertTriangle className="h-4 w-4 text-amber-400" />,
      };
  }
}

const MAX_DIRECT_VIDEO_BYTES = 3 * 1024 * 1024; // 3 MB keeps total payload under Vercel 4.5 MB limit

function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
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

function captureVideoPosterAndMeta(objectUrl: string): Promise<{
  width: number;
  height: number;
  durationSec: number;
  posterUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    video.onloadedmetadata = () => {
      const targetTime = Math.min(0.4, (video.duration || 1) * 0.1);
      video.currentTime = targetTime;
    };

    video.onseeked = () => {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 1080;
      canvas.height = video.videoHeight || 1080;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
      resolve({
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        durationSec: video.duration || 0,
        posterUrl: canvas.toDataURL("image/jpeg", 0.85),
      });
    };

    video.onerror = () => reject(new Error("Could not decode video file."));
  });
}

async function extractVideoFilmstrip(file: File): Promise<LocalImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not decode video file."));
    });

    const duration = Math.max(video.duration || 1, 0.5);
    const frameCount = 10;
    const scale = Math.min(
      1,
      720 / Math.max(video.videoWidth || 720, video.videoHeight || 720)
    );
    const w = Math.max(1, Math.round((video.videoWidth || 720) * scale));
    const h = Math.max(1, Math.round((video.videoHeight || 720) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    const keyframes: NonNullable<ImagePayload["keyframes"]> = [];
    let posterUrl = "";

    for (let i = 0; i < frameCount; i++) {
      const frac = 0.04 + (i / (frameCount - 1)) * 0.92;
      const t = Math.min(duration - 0.05, Math.max(0, duration * frac));
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
        video.currentTime = t;
      });
      ctx?.drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
      if (i === 0) posterUrl = dataUrl;
      keyframes.push({
        timestampSec: Number(t.toFixed(1)),
        mimeType: "image/jpeg",
        dataBase64: dataUrl.split(",")[1] || "",
      });
    }

    return {
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      mimeType: "image/jpeg",
      dataBase64: keyframes[0]?.dataBase64 || "",
      previewUrl: posterUrl,
      width: video.videoWidth || w,
      height: video.videoHeight || h,
      mediaKind: "video",
      durationSec: duration,
      keyframes,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
  const [outputTab, setOutputTab] = useState<"report" | "rules">("report");

  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(false);
  const [selectedModel, setSelectedModel] =
    useState<GeminiModelId>("gemini-4-hydrogen");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const [history, setHistory] = useState<SavedAuditRecord[]>([]);

  const [projectName, setProjectName] = useState(SAMPLE_PROJECT_NAME);
  const [briefText, setBriefText] = useState(SAMPLE_BRIEF);
  const [images, setImages] = useState<LocalImage[]>([]);
  const [selectedPreviewIdx, setSelectedPreviewIdx] = useState<number>(0);
  const [lightboxImage, setLightboxImage] = useState<LocalImage | null>(null);

  const [audioPayload, setAudioPayload] = useState<AudioPayload | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioSpeed, setAudioSpeed] = useState<1 | 1.5 | 2>(1);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ParallaxAuditResponse | null>(null);
  const [loadedFromHistory, setLoadedFromHistory] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);
  const [splashPhase, setSplashPhase] = useState<"in" | "out" | "done">("in");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const briefTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const handleMediaFilesRef = useRef<(files: FileList | File[] | null) => void>(
    () => {}
  );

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
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = setTimeout(() => setSplashPhase("done"), 0);
      return () => clearTimeout(id);
    }
    const tOut = setTimeout(() => setSplashPhase("out"), 850);
    const tDone = setTimeout(() => setSplashPhase("done"), 1180);
    return () => {
      clearTimeout(tOut);
      clearTimeout(tDone);
    };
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
    if (!modelMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        modelMenuRef.current &&
        !modelMenuRef.current.contains(e.target as Node)
      ) {
        setModelMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModelMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [modelMenuOpen]);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxImage(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImage]);

  useEffect(() => {
    if (activeTab !== "inspector") return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = blob.type.split("/")[1] || "png";
            const named = new File(
              [blob],
              `pasted-frame-${Date.now()}.${ext}`,
              { type: blob.type }
            );
            pastedFiles.push(named);
          }
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        handleMediaFilesRef.current(pastedFiles);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [activeTab]);

  const handleMediaFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    setErrorMsg(null);
    let remaining = Math.max(0, 4 - images.length);
    if (remaining === 0) {
      setErrorMsg("Maximum of 4 creative slots reached. Remove an asset to add more.");
      return;
    }

    const parsed: LocalImage[] = [];
    for (const file of Array.from(fileList)) {
      if (remaining <= 0) break;

      if (file.type.startsWith("image/")) {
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
          mediaKind: "image",
        });
        remaining -= 1;
      } else if (file.type.startsWith("video/")) {
        try {
          if (
            file.size <= MAX_DIRECT_VIDEO_BYTES &&
            (file.type === "video/mp4" || file.type === "video/webm")
          ) {
            const videoUrl = URL.createObjectURL(file);
            const [meta, base64] = await Promise.all([
              captureVideoPosterAndMeta(videoUrl),
              blobToBase64(file),
            ]);
            parsed.push({
              id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              name: file.name,
              mimeType: file.type,
              dataBase64: base64,
              previewUrl: meta.posterUrl,
              width: meta.width,
              height: meta.height,
              mediaKind: "video",
              durationSec: meta.durationSec,
            });
            // Store object URL on previewUrl? Keep posterUrl for <img> thumbnail and use dataUrl for <video> playback
            parsed[parsed.length - 1].previewUrl = meta.posterUrl;
            URL.revokeObjectURL(videoUrl);
            remaining -= 1;
          } else {
            const filmstrip = await extractVideoFilmstrip(file);
            parsed.push(filmstrip);
            remaining -= 1;
          }
        } catch {
          setErrorMsg(
            `Could not process video "${file.name}". Try MP4 or WEBM.`
          );
        }
      }
    }
    setImages((prev) => [...prev, ...parsed]);
  };

  useEffect(() => {
    handleMediaFilesRef.current = handleMediaFiles;
  });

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

    ctx.fillStyle = "#D4D4D4";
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

  const runAuditRef = useRef<() => void>(() => {});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        if (activeTab === "inspector" && !isRunning) {
          e.preventDefault();
          runAuditRef.current();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, isRunning]);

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
          images: images.map(
            ({
              id,
              name,
              mimeType,
              dataBase64,
              width,
              height,
              mediaKind,
              durationSec,
              keyframes,
            }) => ({
              id,
              name,
              mimeType,
              dataBase64,
              width,
              height,
              mediaKind,
              durationSec,
              keyframes,
            })
          ),
          audio: audioPayload,
          model: selectedModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Audit failed");
      }
      setResult(data as ParallaxAuditResponse);
      setLoadedFromHistory(false);
      setOutputTab("report");
      refreshStatusAndHistory();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to complete QA audit."
      );
    } finally {
      setIsRunning(false);
    }
  };

  useEffect(() => {
    runAuditRef.current = runAudit;
  });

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
    setLoadedFromHistory(true);
    setActiveTab("inspector");
    setOutputTab("report");
  };

  const activePreviewImage =
    images[selectedPreviewIdx] ?? images[0] ?? null;

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F5F5F5]">
      {splashPhase !== "done" && (
        <div
          onClick={() => setSplashPhase("done")}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0A0A0A] transition-opacity duration-300 ${
            splashPhase === "out" ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
          aria-hidden="true"
        >
          <div className="flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/parallax-logo.svg"
              alt="Parallax"
              draggable={false}
              className="animate-parallax-logo pointer-events-none h-11 w-auto select-none sm:h-12"
            />
            <div className="mt-4 h-[2px] w-44 overflow-hidden rounded-full bg-[#1A1A1A]">
              <div className="animate-parallax-sweep h-full w-full bg-[#87CEFA]" />
            </div>
          </div>
        </div>
      )}
      {/* Single-Row Studio Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[#2A2A2A] bg-[#0A0A0A]">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-6">
            <div className="flex items-center select-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/parallax-logo.svg"
                alt="Parallax"
                draggable={false}
                className="pointer-events-none h-7 w-auto select-none"
              />
            </div>

            <nav aria-label="Workspace views" className="flex items-center gap-1">
              {(
                [
                  { id: "inspector", label: "Inspector" },
                  { id: "history", label: `History (${history.length})` },
                  { id: "architecture", label: "Pipeline" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? "bg-[#87CEFA]/15 text-[#87CEFA]"
                      : "text-[#A3A3A3] hover:bg-[#242424] hover:text-[#F5F5F5]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="hidden items-center gap-3 text-[13px] text-[#A3A3A3] sm:flex">
            <div ref={modelMenuRef} className="relative">
              <button
                type="button"
                disabled={!geminiConfigured}
                onClick={() => setModelMenuOpen((o) => !o)}
                aria-haspopup="listbox"
                aria-expanded={modelMenuOpen}
                className="inline-flex items-center gap-2 rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] px-3 py-1.5 text-[13px] font-medium text-[#F5F5F5] transition-colors hover:border-[#87CEFA]/50 hover:bg-[#242424] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    geminiConfigured ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                <span>
                  {GEMINI_MODEL_OPTIONS.find((m) => m.id === selectedModel)
                    ?.label ?? "Gemini 4 Hydrogen"}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#A3A3A3] transition-transform duration-150 ${
                    modelMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {modelMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Select Gemini model"
                  className="absolute right-0 z-30 mt-1.5 w-64 rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                >
                  {GEMINI_MODEL_OPTIONS.map((m) => {
                    const active = m.id === selectedModel;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setSelectedModel(m.id);
                          setModelMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] transition-colors ${
                          active
                            ? "bg-[#87CEFA]/15 font-semibold text-[#87CEFA]"
                            : "font-medium text-[#D4D4D4] hover:bg-[#242424] hover:text-[#F5F5F5]"
                        }`}
                      >
                        <span>{m.label}</span>
                        {active && (
                          <Check className="h-3.5 w-3.5 text-[#87CEFA]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5" />
              {supabaseConfigured ? "Supabase Synced" : "Unlinked"}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px]">
        {activeTab === "inspector" && (
          <div className="grid min-h-[calc(100vh-57px)] grid-cols-1 lg:grid-cols-12">
            {/* LEFT PANE: INPUT */}
            <section className="space-y-3.5 bg-[#0A0A0A] px-5 py-5 lg:col-span-5 lg:border-r lg:border-[#242424]">
              <div className="flex items-center justify-between gap-3 pb-1">
                <h2 className="text-xs font-bold tracking-[0.06em] text-[#87CEFA] uppercase">
                  Campaign &amp; Inputs
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setProjectName("");
                      setBriefText("");
                      setImages([]);
                      setSelectedPreviewIdx(0);
                      setAudioPayload(null);
                      setAudioUrl(null);
                      setResult(null);
                      setLoadedFromHistory(false);
                      setErrorMsg(null);
                    }}
                    className="text-[13px] font-medium text-[#A3A3A3] transition-colors hover:text-rose-400"
                  >
                    Clear all
                  </button>
                  <span className="text-[#3A3A3A]">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      setProjectName(SAMPLE_PROJECT_NAME);
                      setBriefText(SAMPLE_BRIEF);
                    }}
                    className="text-[13px] font-medium text-[#87CEFA] hover:underline"
                  >
                    Reset sample
                  </button>
                </div>
              </div>

              {/* 1. Campaign Name */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.3)]">
                <label
                  htmlFor="project-name"
                  className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]"
                >
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#87CEFA]/30 bg-[#87CEFA]/15 text-[11px] font-bold text-[#B7E1FC]">
                    1
                  </span>
                  Campaign Name
                </label>
                <input
                  id="project-name"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. CollabAI Black Friday Sale"
                  className="mt-2.5 w-full rounded-lg border border-[#333333] bg-[#000000] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#737373] transition-colors focus:border-[#87CEFA] focus:bg-[#050505] focus:ring-[3px] focus:ring-[#87CEFA]/20 focus:outline-none"
                />
              </div>

              {/* 2. Exported Creative Assets */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.3)]">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#87CEFA]/30 bg-[#87CEFA]/15 text-[11px] font-bold text-[#B7E1FC]">
                      2
                    </span>
                    Assets ({images.length}/4)
                  </label>
                  <button
                    type="button"
                    onClick={generateSampleTestFrame}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#87CEFA]/30 bg-[#87CEFA]/10 px-2.5 py-1 text-xs font-medium text-[#B7E1FC] transition-colors hover:bg-[#9FD7FB]/20"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Load sample
                  </button>
                </div>

                <div
                  tabIndex={0}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleMediaFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`mt-2.5 flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-[#3A3A3A] bg-[#000000] px-3.5 transition-colors hover:border-[#87CEFA] hover:bg-[#050505] focus:border-[#87CEFA] focus:outline-none ${
                    images.length > 0 ? "py-2.5" : "py-4"
                  }`}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#87CEFA]/30 bg-[#87CEFA]/15 text-[#87CEFA]">
                    <ImagePlus className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#F5F5F5]">
                      Upload, drop, or paste (Ctrl+V)
                    </p>
                    {images.length === 0 && (
                      <p className="text-xs text-[#737373]">
                        PNG, JPG, WEBP, or MP4/WEBM video
                      </p>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    multiple
                    className="hidden"
                    onChange={(e) => handleMediaFiles(e.target.files)}
                  />
                </div>

                {images.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {images.map((img, idx) => (
                      <div
                        key={img.id}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors ${
                          selectedPreviewIdx === idx
                            ? "border-[#87CEFA]/60 bg-[#242424]"
                            : "border-[#2A2A2A] bg-[#000000] hover:bg-[#242424]/60"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPreviewIdx(idx);
                            setLightboxImage(img);
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                          title="Click to preview"
                        >
                          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded border border-[#2A2A2A] bg-[#0A0A0A]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.previewUrl}
                              alt={img.name}
                              className="h-full w-full object-cover"
                            />
                            {img.mediaKind === "video" && (
                              <span className="absolute right-0.5 bottom-0.5 rounded bg-[#0A0A0A]/85 p-0.5 text-[#87CEFA]">
                                <Video className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#F5F5F5]">
                              {img.name}
                            </p>
                            <p className="text-[13px] tabular-nums text-[#A3A3A3]">
                              {img.width} × {img.height} px
                              {img.keyframes?.length
                                ? ` · ${img.durationSec?.toFixed(1)}s (${img.keyframes.length} frames)`
                                : img.mediaKind === "video" && img.durationSec
                                  ? ` · ${img.durationSec.toFixed(1)}s video`
                                  : ""}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setLightboxImage(img)}
                            className="rounded-md p-1.5 text-[#A3A3A3] hover:bg-[#2A2A2A] hover:text-[#F5F5F5]"
                            title="Zoom full resolution"
                          >
                            <Maximize2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setImages((prev) =>
                                prev.filter((x) => x.id !== img.id)
                              );
                              setSelectedPreviewIdx(0);
                            }}
                            className="rounded-md p-1.5 text-[#A3A3A3] hover:bg-rose-500/15 hover:text-rose-400"
                            title="Remove asset"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Written Brief */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.3)]">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="brief-input"
                    className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]"
                  >
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#87CEFA]/30 bg-[#87CEFA]/15 text-[11px] font-bold text-[#B7E1FC]">
                      3
                    </span>
                    Brief &amp; Compliance Rules
                  </label>
                  {briefText && (
                    <button
                      type="button"
                      onClick={() => setBriefText("")}
                      className="shrink-0 text-xs font-medium text-[#A3A3A3] hover:text-rose-400"
                    >
                      Clear brief
                    </button>
                  )}
                </div>
                <textarea
                  ref={briefTextareaRef}
                  id="brief-input"
                  rows={4}
                  value={briefText}
                  onChange={(e) => setBriefText(e.target.value)}
                  placeholder="Paste client feedback, offer dates, required disclaimers, or visual rules..."
                  className="mt-2.5 min-h-[120px] w-full resize-y overflow-y-auto rounded-lg border border-[#333333] bg-[#000000] p-3 text-sm leading-relaxed text-[#F5F5F5] placeholder:text-[#737373] transition-colors [field-sizing:content] focus:border-[#87CEFA] focus:bg-[#050505] focus:ring-[3px] focus:ring-[#87CEFA]/20 focus:outline-none"
                />
              </div>

              {/* 4. Live Voice Override */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.3)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#87CEFA]/30 bg-[#87CEFA]/15 text-[11px] font-bold text-[#B7E1FC]">
                      4
                    </span>
                    Voice Override
                    <span className="text-xs font-normal text-[#A3A3A3]">
                      (supersedes brief)
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#A3A3A3] hover:text-[#F5F5F5]"
                  >
                    <Upload className="h-3.5 w-3.5" />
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

                <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={startRecording}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#333333] bg-[#000000] px-3.5 py-2 text-[13px] font-medium text-[#F5F5F5] transition-colors hover:border-[#87CEFA]/50 hover:bg-[#242424]"
                    >
                      <Mic className="h-3.5 w-3.5 text-[#87CEFA]" />
                      Record voice note
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-[13px] font-medium tabular-nums text-rose-300"
                    >
                      <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                      <Square className="h-3 w-3 fill-current" />
                      Stop ({recordingSeconds}s)
                    </button>
                  )}

                  {audioUrl && (
                    <div className="flex flex-1 items-center gap-2.5 rounded-lg border border-[#2A2A2A] bg-[#000000] px-3 py-1.5">
                      <audio
                        ref={audioElRef}
                        src={audioUrl}
                        onLoadedMetadata={(e) => {
                          const d = e.currentTarget.duration;
                          if (Number.isFinite(d) && d > 0) {
                            setAudioDuration(d);
                          } else if (audioPayload?.durationSec) {
                            setAudioDuration(audioPayload.durationSec);
                          }
                        }}
                        onTimeUpdate={(e) =>
                          setAudioTime(e.currentTarget.currentTime)
                        }
                        onEnded={() => {
                          setIsAudioPlaying(false);
                          setAudioTime(0);
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const el = audioElRef.current;
                          if (!el) return;
                          if (isAudioPlaying) {
                            el.pause();
                            setIsAudioPlaying(false);
                          } else {
                            el.play();
                            setIsAudioPlaying(true);
                          }
                        }}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#87CEFA] text-[#0A0A0A] transition-colors hover:bg-[#9FD7FB]"
                        title={isAudioPlaying ? "Pause voice note" : "Play voice note"}
                      >
                        {isAudioPlaying ? (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                      </button>

                      <div
                        onClick={(e) => {
                          const el = audioElRef.current;
                          const dur = audioDuration || audioPayload?.durationSec || 0;
                          if (!el || dur <= 0) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const pct = Math.min(
                            1,
                            Math.max(0, (e.clientX - rect.left) / rect.width)
                          );
                          el.currentTime = pct * dur;
                          setAudioTime(el.currentTime);
                        }}
                        className="relative h-1.5 flex-1 cursor-pointer overflow-hidden rounded-full bg-[#2A2A2A]"
                      >
                        <div
                          className="h-full rounded-full bg-[#87CEFA] transition-[width] duration-75"
                          style={{
                            width: `${
                              (audioDuration || audioPayload?.durationSec || 0) > 0
                                ? Math.min(
                                    100,
                                    (audioTime /
                                      (audioDuration ||
                                        audioPayload?.durationSec ||
                                        1)) *
                                      100
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>

                      <span className="shrink-0 text-xs font-medium tabular-nums text-[#A3A3A3]">
                        {formatAudioTime(audioTime)} /{" "}
                        {formatAudioTime(
                          audioDuration || audioPayload?.durationSec || 0
                        )}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          const next: 1 | 1.5 | 2 =
                            audioSpeed === 1 ? 1.5 : audioSpeed === 1.5 ? 2 : 1;
                          setAudioSpeed(next);
                          if (audioElRef.current) {
                            audioElRef.current.playbackRate = next;
                          }
                        }}
                        className="rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#A3A3A3] transition-colors hover:bg-[#242424] hover:text-[#F5F5F5]"
                        title="Playback speed"
                      >
                        {audioSpeed}x
                      </button>

                      <a
                        href={audioUrl}
                        download={`voice-override.${
                          audioPayload?.mimeType.includes("mp4") ? "m4a" : "webm"
                        }`}
                        className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-[#242424] hover:text-[#F5F5F5]"
                        title="Download voice note"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          audioElRef.current?.pause();
                          setIsAudioPlaying(false);
                          setAudioTime(0);
                          setAudioDuration(0);
                          setAudioPayload(null);
                          setAudioUrl(null);
                        }}
                        className="rounded-md p-1 text-[#A3A3A3] transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                        title="Clear audio"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-300">
                  {errorMsg}
                </div>
              )}

              {/* Primary Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[13px] text-[#A3A3A3]">
                  Tip: Press{" "}
                  <kbd className="rounded border border-[#2A2A2A] bg-[#1A1A1A] px-1.5 py-0.5 text-xs font-medium text-[#D4D4D4]">
                    Ctrl
                  </kbd>{" "}
                  +{" "}
                  <kbd className="rounded border border-[#2A2A2A] bg-[#1A1A1A] px-1.5 py-0.5 text-xs font-medium text-[#D4D4D4]">
                    Enter
                  </kbd>{" "}
                  to run
                </span>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={runAudit}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#87CEFA] px-5 py-3 text-sm font-semibold text-[#0A0A0A] shadow-[0_1px_3px_rgba(14,165,233,0.35)] transition-colors hover:bg-[#9FD7FB] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {isRunning ? "Running QA Audit..." : "Run QA Audit"}
                </button>
              </div>
            </section>

            {/* RIGHT PANE: OUTPUT */}
            <section className="px-6 py-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xs font-bold tracking-[0.06em] text-[#87CEFA] uppercase">
                  Inspection Report
                </h2>

                {result && (
                  <div className="flex items-center gap-2">
                    <div className="flex rounded-lg border border-[#2A2A2A] bg-[#0A0A0A] p-0.5 text-[13px]">
                      <button
                        type="button"
                        onClick={() => setOutputTab("report")}
                        className={`rounded-md px-3 py-1 font-medium transition-colors ${
                          outputTab === "report"
                            ? "bg-[#242424] text-[#87CEFA]"
                            : "text-[#A3A3A3] hover:text-[#F5F5F5]"
                        }`}
                      >
                        QA Report
                      </button>
                      <button
                        type="button"
                        onClick={() => setOutputTab("rules")}
                        className={`rounded-md px-3 py-1 font-medium transition-colors ${
                          outputTab === "rules"
                            ? "bg-[#242424] text-[#87CEFA]"
                            : "text-[#A3A3A3] hover:text-[#F5F5F5]"
                        }`}
                      >
                        Rules &amp; Trace ({result.extractedRules.length})
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={copyChecklist}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] px-3 py-1.5 text-[13px] font-medium text-[#F5F5F5] hover:border-[#87CEFA]/50 hover:bg-[#242424]"
                    >
                      {copiedChecklist ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="h-4 w-4 text-[#A3A3A3]" />
                          Copy Checklist
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Hero Asset Preview Stage (always visible when an image/video is loaded before running) */}
              {activePreviewImage && !result && (
                <div className="mt-4">
                  <div
                    onClick={() => setLightboxImage(activePreviewImage)}
                    className="cursor-pointer overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#1A1A1A]"
                    title="Click to open full-size preview"
                  >
                    {activePreviewImage.mediaKind === "video" &&
                    !activePreviewImage.keyframes?.length ? (
                      <video
                        controls
                        src={`data:${activePreviewImage.mimeType};base64,${activePreviewImage.dataBase64}`}
                        className="max-h-[460px] w-full bg-[#0A0A0A]"
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : activePreviewImage.keyframes?.length ? (
                      <div className="grid grid-cols-5 gap-2 bg-[#0A0A0A] p-3">
                        {activePreviewImage.keyframes.map((kf, idx) => (
                          <div
                            key={idx}
                            className="overflow-hidden rounded border border-[#2A2A2A] bg-[#1A1A1A]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`data:${kf.mimeType};base64,${kf.dataBase64}`}
                              alt={`${activePreviewImage.name} at ${kf.timestampSec}s`}
                              className="h-24 w-full object-cover"
                            />
                            <p className="px-1.5 py-0.5 text-center text-[11px] tabular-nums text-[#A3A3A3]">
                              {kf.timestampSec.toFixed(1)}s
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={activePreviewImage.previewUrl}
                          alt={activePreviewImage.name}
                          className="max-h-[460px] w-full object-contain bg-[#000000]"
                        />
                      </>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-[#A3A3A3]">
                    <span className="font-medium text-[#F5F5F5]">
                      {activePreviewImage.name}
                    </span>
                    <span className="tabular-nums text-[#A3A3A3]">
                      {activePreviewImage.width} × {activePreviewImage.height} px · Ready for inspection
                    </span>
                  </div>
                </div>
              )}

              {!result && !activePreviewImage && (
                <div className="mt-4 rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-7 shadow-[0_1px_3px_rgba(0,0,0,0.3)]">
                  <h3 className="text-base font-semibold text-[#F5F5F5]">
                    No creative loaded yet
                  </h3>
                  <p className="mt-2 max-w-[58ch] text-sm leading-relaxed text-[#A3A3A3]">
                    Upload 1–4 exported ad frames on the left (or click{" "}
                    <strong className="font-semibold text-[#F5F5F5]">
                      Load sample
                    </strong>
                    ), review your brief, and click{" "}
                    <strong className="font-semibold text-[#F5F5F5]">
                      Run QA Audit
                    </strong>
                    .
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-[#2A2A2A] bg-[#000000] p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                        <AudioLines className="h-4 w-4 text-[#87CEFA]" />
                        Step 1 · Constraint Synthesizer
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#A3A3A3]">
                        Transcribes spoken mic notes and prioritizes voice overrides over written brief rules.
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#2A2A2A] bg-[#000000] p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                        <Layers className="h-4 w-4 text-[#87CEFA]" />
                        Step 2 · Visual Frame QA
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#A3A3A3]">
                        Inspects every frame for copy/date errors, missing disclaimers, overlap, crops, and contrast.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {result && outputTab === "report" && (
                <div className="mt-4 space-y-5">
                  {loadedFromHistory && (
                    <div className="rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] px-4 py-2.5 text-[13px] text-[#A3A3A3]">
                      Loaded from Audit History — original media files are not stored in Supabase.
                    </div>
                  )}
                  {/* Overall Verdict Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.3)]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[13px] font-semibold ${
                            severityTokens(result.overallStatus).badge
                          }`}
                        >
                          {severityTokens(result.overallStatus).icon}
                          OVERALL: {result.overallStatus}
                        </span>
                        <span className="text-[13px] text-[#A3A3A3]">
                          {result.mode === "live-gemini"
                            ? `Live · ${result.modelUsed ?? "gemini-4-hydrogen"}`
                            : "Simulated Demo"}
                        </span>
                        {result.persistedToSupabase && (
                          <span className="text-[13px] font-medium text-emerald-400">
                            · Saved to Supabase
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base font-semibold text-[#F5F5F5]">
                        {result.projectName}
                      </h3>
                    </div>
                  </div>

                  {/* Per-Asset Results */}
                  <div className="space-y-5">
                    {result.assetResults.map((asset, i) => {
                      const st = severityTokens(asset.status);
                      const matchedLocal =
                        images.find((im) => im.name === asset.assetName) ??
                        images[i];
                      return (
                        <div
                          key={i}
                          className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.3)]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2A2A2A] pb-4">
                            <div className="flex items-start gap-3.5">
                              {matchedLocal && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxImage(matchedLocal)}
                                  className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[#2A2A2A] bg-[#000000]"
                                  title="Inspect full resolution"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={matchedLocal.previewUrl}
                                    alt={asset.assetName}
                                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                  />
                                </button>
                              )}
                              <div>
                                <p className="text-base font-semibold text-[#F5F5F5]">
                                  {asset.assetName}
                                </p>
                                <p className="mt-0.5 text-[13px] tabular-nums text-[#A3A3A3]">
                                  {asset.aspectGuess}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-2.5">
                                <div className="h-2 w-24 overflow-hidden rounded-full bg-[#2A2A2A]">
                                  <div
                                    className={`h-full rounded-full ${st.bar}`}
                                    style={{
                                      width: `${Math.min(100, Math.max(0, asset.score))}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-sm font-semibold tabular-nums text-[#F5F5F5]">
                                  {asset.score}/100
                                </span>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[13px] font-semibold ${st.badge}`}
                              >
                                {st.icon}
                                {asset.status}
                              </span>
                            </div>
                          </div>

                          <p className="mt-3.5 text-sm leading-relaxed text-[#D4D4D4]">
                            {asset.summary}
                          </p>

                          <div className="mt-4 divide-y divide-[#2A2A2A] rounded-lg border border-[#2A2A2A] bg-[#000000]">
                            {asset.issues.map((issue, j) => {
                              const ist = severityTokens(issue.severity);
                              const accentBorder =
                                issue.severity === "FAIL"
                                  ? "border-l-2 border-l-rose-400"
                                  : issue.severity === "FLAG"
                                    ? "border-l-2 border-l-amber-400"
                                    : "border-l-2 border-l-emerald-400";
                              return (
                                <div key={j} className={`p-4 ${accentBorder}`}>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[13px] font-semibold text-[#F5F5F5]">
                                      {issue.category}
                                    </span>
                                    <span
                                      className={`rounded border px-2 py-0.5 text-xs font-semibold ${ist.badge}`}
                                    >
                                      {issue.severity}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 text-sm text-[#F5F5F5]">
                                    {issue.finding}
                                  </p>
                                  <p className="mt-1 text-sm text-[#A3A3A3]">
                                    <strong className="font-medium text-[#D4D4D4]">
                                      Fix:
                                    </strong>{" "}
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

              {result && outputTab === "rules" && (
                <div className="mt-4 space-y-5">
                  {result.voiceTranscript && (
                    <div className="rounded-xl border border-[#87CEFA]/35 bg-[#87CEFA]/10 p-4">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-[#B7E1FC] uppercase">
                        <FileAudio className="h-4 w-4 text-[#87CEFA]" />
                        Spoken Voice Override Transcript
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#F5F5F5]">
                        &ldquo;{result.voiceTranscript}&rdquo;
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-5">
                    <h3 className="text-base font-semibold text-[#F5F5F5]">
                      Synthesized QA Rules ({result.extractedRules.length})
                    </h3>
                    <ul className="mt-3.5 space-y-3">
                      {result.extractedRules.map((rule, idx) => {
                        const isOverride = rule.includes("[Voice Override]");
                        const cleanRule = rule
                          .replace("[Voice Override]", "")
                          .trim();
                        return (
                          <li
                            key={idx}
                            className="flex items-start gap-3 text-sm leading-relaxed text-[#D4D4D4]"
                          >
                            <span className="mt-0.5 tabular-nums font-medium text-[#737373]">
                              {String(idx + 1).padStart(2, "0")}.
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              {isOverride && (
                                <span className="rounded border border-[#87CEFA]/40 bg-[#87CEFA]/15 px-2 py-0.5 text-xs font-semibold text-[#B7E1FC]">
                                  VOICE OVERRIDE
                                </span>
                              )}
                              <span className="text-[#F5F5F5]">{cleanRule}</span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {result.agentTrace.map((step) => (
                      <div
                        key={step.step}
                        className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-4"
                      >
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-semibold text-[#F5F5F5]">
                            Step {step.step} · {step.agent}
                          </span>
                          <span className="tabular-nums text-[#A3A3A3]">
                            {step.durationMs}ms
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-[#A3A3A3]">
                          {step.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "history" && (
          <div className="px-6 py-7">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <History className="h-5 w-5 text-[#87CEFA]" />
                <h2 className="text-lg font-semibold text-[#F5F5F5]">
                  Audit History
                </h2>
              </div>
              <button
                type="button"
                onClick={refreshStatusAndHistory}
                className="rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] px-4 py-2 text-sm font-medium text-[#F5F5F5] hover:border-[#87CEFA]/50 hover:bg-[#242424]"
              >
                Refresh
              </button>
            </div>

            {!supabaseConfigured ? (
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-6 text-sm text-[#A3A3A3]">
                <p className="font-semibold text-[#F5F5F5]">
                  Supabase is not linked yet
                </p>
                <p className="mt-1.5 leading-relaxed">
                  Run{" "}
                  <code className="rounded bg-[#000000] px-1.5 py-0.5 font-mono text-xs text-[#B7E1FC]">
                    supabase/schema.sql
                  </code>{" "}
                  in your Supabase SQL Editor and add{" "}
                  <code className="rounded bg-[#000000] px-1.5 py-0.5 font-mono text-xs text-[#B7E1FC]">
                    NEXT_PUBLIC_SUPABASE_URL
                  </code>{" "}
                  +{" "}
                  <code className="rounded bg-[#000000] px-1.5 py-0.5 font-mono text-xs text-[#B7E1FC]">
                    NEXT_PUBLIC_SUPABASE_ANON_KEY
                  </code>{" "}
                  to{" "}
                  <code className="rounded bg-[#000000] px-1.5 py-0.5 font-mono text-xs text-[#B7E1FC]">
                    .env.local
                  </code>
                  .
                </p>
              </div>
            ) : history.length === 0 ? (
              <p className="text-sm text-[#A3A3A3]">
                No audits saved yet. Run your first inspection in the Inspector tab.
              </p>
            ) : (
              <div className="divide-y divide-[#2A2A2A] rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] shadow-[0_1px_3px_rgba(0,0,0,0.3)]">
                {history.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => loadHistoryRecord(rec)}
                    className="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#242424]"
                  >
                    <div>
                      <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5F5F5]">
                        {rec.project_name}
                        <ArrowUpRight className="h-4 w-4 text-[#87CEFA] opacity-0 transition-opacity group-hover:opacity-100" />
                      </p>
                      <p className="mt-1 text-[13px] tabular-nums text-[#A3A3A3]">
                        {new Date(rec.created_at).toLocaleString()} ·{" "}
                        {rec.asset_count} asset(s)
                        {rec.voice_transcript ? " · + Voice Override" : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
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
          <div className="px-6 py-7">
            <div className="mb-6">
              <p className="text-sm font-medium text-[#87CEFA]">
                Domain #9 · Multimodal &amp; Real-Time AI Systems
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[#F5F5F5]">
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
                  sub: "@google/genai · gemini-4-hydrogen",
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
                  className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.3)]"
                >
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    {node.title}
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-[#87CEFA]">
                    {node.sub}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#A3A3A3]">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/80 p-6 backdrop-blur-[2px]"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#2A2A2A] px-5 py-3.5">
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-[#F5F5F5]">
                  {lightboxImage.name}
                </span>
                <span className="rounded border border-[#2A2A2A] bg-[#000000] px-2.5 py-0.5 text-xs tabular-nums text-[#A3A3A3]">
                  {lightboxImage.width} × {lightboxImage.height} px
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="rounded-md p-1.5 text-[#A3A3A3] hover:bg-[#242424] hover:text-[#F5F5F5]"
                title="Close preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[80vh] overflow-y-auto bg-[#0A0A0A] p-5">
              {lightboxImage.mediaKind === "video" &&
              !lightboxImage.keyframes?.length ? (
                <div className="flex justify-center">
                  <video
                    controls
                    autoPlay
                    src={`data:${lightboxImage.mimeType};base64,${lightboxImage.dataBase64}`}
                    className="max-h-[75vh] max-w-full rounded border border-[#2A2A2A] bg-[#000000]"
                  />
                </div>
              ) : lightboxImage.keyframes?.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {lightboxImage.keyframes.map((kf, idx) => (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-lg border border-[#2A2A2A] bg-[#1A1A1A]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`data:${kf.mimeType};base64,${kf.dataBase64}`}
                        alt={`${lightboxImage.name} at ${kf.timestampSec}s`}
                        className="aspect-square w-full object-cover"
                      />
                      <p className="border-t border-[#2A2A2A] px-2 py-1 text-center text-xs font-medium tabular-nums text-[#D4D4D4]">
                        {kf.timestampSec.toFixed(1)}s
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={lightboxImage.previewUrl}
                    alt={lightboxImage.name}
                    className="max-h-[75vh] max-w-full rounded border border-[#2A2A2A] object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
