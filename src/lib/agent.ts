import { GoogleGenAI, Type } from "@google/genai";
import {
  GEMINI_MODEL_OPTIONS,
  type AgentStep,
  type AssetAuditResult,
  type AudioPayload,
  type AuditSeverity,
  type GeminiModelId,
  type ImagePayload,
  type ParallaxAuditResponse,
} from "./types";

const DEFAULT_MODEL_ID: GeminiModelId = "gemini-4-hydrogen";
const VALID_MODEL_IDS = new Set<string>(GEMINI_MODEL_OPTIONS.map((m) => m.id));

function buildModelOrder(preferred?: string): string[] {
  const base: string[] = [
    DEFAULT_MODEL_ID,
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
  ];
  if (preferred && VALID_MODEL_IDS.has(preferred)) {
    return [preferred, ...base.filter((m) => m !== preferred)];
  }
  return base;
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">,
  preferredModel?: string
): Promise<{
  response: Awaited<ReturnType<GoogleGenAI["models"]["generateContent"]>>;
  modelUsed: string;
}> {
  const candidates = buildModelOrder(preferredModel);
  let lastError: unknown;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({ ...params, model });
      return { response, modelUsed: model };
    } catch (err) {
      lastError = err;
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : undefined;
      if (status !== 503 && status !== 429 && status !== 404) {
        throw err;
      }
    }
  }
  throw lastError;
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && !key.includes("your_gemini"));
}

interface Step1Result {
  voiceTranscript: string | null;
  extractedRules: string[];
}

interface Step2Result {
  overallStatus: AuditSeverity;
  assetResults: AssetAuditResult[];
  fixChecklist: string[];
}

async function runConstraintSynthesizer(
  ai: GoogleGenAI,
  briefText: string,
  audio: AudioPayload | null,
  preferredModel?: string
): Promise<{ data: Step1Result; durationMs: number; modelUsed: string }> {
  const t0 = Date.now();
  const parts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [
    {
      text: `You are Agent 1 (Constraint Synthesizer) inside Parallax, a multimodal creative QA studio.
Your job:
1. If an audio voice note is attached, transcribe it accurately into "voiceTranscript". If no audio is attached, set "voiceTranscript" to null.
2. Extract a crisp, deduplicated list of concrete QA rules ("extractedRules") from BOTH the written brief and the spoken voice note.
3. If the spoken voice note updates or overrides anything in the written brief (for example, changing an offer end date, hiding a visual element, or swapping a layout rule), the spoken update takes precedence—mark it clearly with "[Voice Override]".

Written Brief:
${briefText.trim() || "(No written brief provided — rely on voice note.)"}`,
    },
  ];

  if (audio) {
    parts.push({
      inlineData: {
        data: audio.dataBase64,
        mimeType: audio.mimeType,
      },
    });
  }

  const { response, modelUsed } = await generateWithFallback(
    ai,
    {
      contents: [{ role: "user", parts }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            voiceTranscript: { type: Type.STRING, nullable: true },
            extractedRules: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ["voiceTranscript", "extractedRules"],
        },
      },
    },
    preferredModel
  );

  const parsed = JSON.parse(response.text || "{}") as Step1Result;
  return {
    data: {
      voiceTranscript: parsed.voiceTranscript ?? null,
      extractedRules: Array.isArray(parsed.extractedRules)
        ? parsed.extractedRules
        : [],
    },
    durationMs: Date.now() - t0,
    modelUsed,
  };
}

function formatAspectHint(width?: number, height?: number): string {
  if (!width || !height || width <= 0 || height <= 0) return "unknown";
  const ratio = width / height;
  const presets: Array<[string, number]> = [
    ["1:1", 1],
    ["4:5", 4 / 5],
    ["9:16", 9 / 16],
    ["16:9", 16 / 9],
    ["3:4", 3 / 4],
    ["4:3", 4 / 3],
    ["2:3", 2 / 3],
  ];
  let bestLabel = `${width}:${height}`;
  let bestDiff = Infinity;
  for (const [label, target] of presets) {
    const diff = Math.abs(ratio - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestLabel = label;
    }
  }
  return bestDiff <= 0.08
    ? `${width}×${height} (${bestLabel})`
    : `${width}×${height}`;
}

async function runVisualFrameInspector(
  ai: GoogleGenAI,
  projectName: string,
  extractedRules: string[],
  images: ImagePayload[],
  preferredModel?: string
): Promise<{ data: Step2Result; durationMs: number; modelUsed: string }> {
  const t0 = Date.now();
  const assetListText = images
    .map((img, idx) => {
      const dims = formatAspectHint(img.width, img.height);
      if (img.keyframes && img.keyframes.length > 0) {
        const dur = img.durationSec ? `, ${img.durationSec.toFixed(1)}s` : "";
        return `Asset ${idx + 1} [VIDEO FILMSTRIP · ${img.keyframes.length} frames]: "${img.name}" (${dims}${dur})`;
      }
      const kind = img.mediaKind === "video" ? "VIDEO" : "IMAGE";
      const dur =
        img.mediaKind === "video" && img.durationSec
          ? `, ${img.durationSec.toFixed(1)}s`
          : "";
      return `Asset ${idx + 1} [${kind}]: "${img.name}" (${dims}${dur}, ${img.mimeType})`;
    })
    .join("\n");

  const parts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [
    {
      text: `You are Agent 2 (Visual Frame Inspector) inside Parallax, a multimodal creative QA studio.
Inspect each uploaded creative (static image or video/reel) carefully against EVERY synthesized QA rule below.
Be honest, specific, and visual—check exact offer numbers/dates, legal disclaimers, element overlap, awkward crops or AI artifacts, and text contrast/readability.

CRITICAL VIDEO / REEL RULE:
- When an asset is marked [VIDEO] or [VIDEO FILMSTRIP], all timestamped frames belong to ONE continuous animated reel/video—do NOT treat individual timestamps as separate static designs.
- Do NOT flag early or mid-animation frames for missing copy, logos, or legal disclaimers if those elements animate in cleanly later in the timeline or on the end-card. Only flag a missing element on a video if it never appears cleanly across the reel/end-card.
- Do NOT flag intentional kinetic/stylized typography animations or logos naturally transitioning out between reel scenes unless text becomes unreadable.
- Note exact timestamps (e.g., "at 12.4s") when reporting video-specific defects like mid-transition overlap, illegible fast cuts, or missing end-card disclaimers.

Project: ${projectName}
Synthesized QA Rules:
${extractedRules.map((r, i) => `${i + 1}. ${r}`).join("\n")}

Uploaded Assets (in order):
${assetListText}

Return one entry in "assetResults" per uploaded asset, keeping "assetName" exact and setting "aspectGuess" to the exact dimensions/ratio provided above.
Score each asset 0-100. Use status "FAIL" for wrong offer dates/prices, missing required disclaimers, or broken/unreadable copy; "FLAG" for minor layout/crop/contrast warnings; "PASS" when all rules are cleanly met.`,
    },
  ];

  for (const img of images) {
    if (img.keyframes && img.keyframes.length > 0) {
      parts.push({
        text: `Frames for VIDEO "${img.name}" (${img.keyframes.length} sampled timestamps):`,
      });
      for (const kf of img.keyframes) {
        parts.push({ text: `[${kf.timestampSec.toFixed(1)}s]` });
        parts.push({
          inlineData: {
            data: kf.dataBase64,
            mimeType: kf.mimeType,
          },
        });
      }
    } else {
      parts.push({
        inlineData: {
          data: img.dataBase64,
          mimeType: img.mimeType,
        },
      });
    }
  }

  const { response, modelUsed } = await generateWithFallback(
    ai,
    {
      contents: [{ role: "user", parts }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallStatus: {
              type: Type.STRING,
              enum: ["PASS", "FLAG", "FAIL"],
            },
          assetResults: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                assetName: { type: Type.STRING },
                aspectGuess: { type: Type.STRING },
                status: { type: Type.STRING, enum: ["PASS", "FLAG", "FAIL"] },
                score: { type: Type.INTEGER },
                summary: { type: Type.STRING },
                issues: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      category: {
                        type: Type.STRING,
                        enum: [
                          "Copy & Dates",
                          "Disclaimer",
                          "Layout & Overlap",
                          "Crop & Artifacts",
                          "Contrast & Readability",
                        ],
                      },
                      severity: {
                        type: Type.STRING,
                        enum: ["PASS", "FLAG", "FAIL"],
                      },
                      finding: { type: Type.STRING },
                      fix: { type: Type.STRING },
                    },
                    required: ["category", "severity", "finding", "fix"],
                  },
                },
              },
              required: [
                "assetName",
                "aspectGuess",
                "status",
                "score",
                "summary",
                "issues",
              ],
            },
          },
          fixChecklist: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["overallStatus", "assetResults", "fixChecklist"],
      },
    },
  }, preferredModel);

  const parsed = JSON.parse(response.text || "{}") as Step2Result;
  return {
    data: {
      overallStatus: parsed.overallStatus ?? "FLAG",
      assetResults: Array.isArray(parsed.assetResults) ? parsed.assetResults : [],
      fixChecklist: Array.isArray(parsed.fixChecklist) ? parsed.fixChecklist : [],
    },
    durationMs: Date.now() - t0,
    modelUsed,
  };
}

function buildSimulatedDemoResult(
  projectName: string,
  briefText: string,
  images: ImagePayload[],
  audio: AudioPayload | null
): Omit<ParallaxAuditResponse, "id" | "persistedToSupabase"> {
  const briefLines = briefText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 4)
    .slice(0, 5);

  const rules =
    briefLines.length > 0
      ? briefLines
      : [
          "Verify headline offer figure and Offer Ends date match the latest brief.",
          "Confirm required legal disclaimer is legible at the bottom safe zone.",
          "Ensure hero subject is not obscured by foreground badges or gradients.",
        ];

  if (audio) {
    rules.unshift(
      "[Voice Override (Simulated)] Check spoken audio instructions against exported frame."
    );
  }

  const assetResults: AssetAuditResult[] = images.map((img) => ({
    assetName: img.name,
    aspectGuess:
      img.width && img.height ? `${img.width}x${img.height}` : "1080x1080",
    status: "FLAG",
    score: 76,
    summary:
      "Simulated Demo Mode (add GEMINI_API_KEY in .env.local for live pixel + audio inspection).",
    issues: [
      {
        category: "Copy & Dates",
        severity: "FLAG",
        finding:
          "GEMINI_API_KEY is not configured yet, so live OCR/visual date verification was simulated.",
        fix: "Add GEMINI_API_KEY to .env.local and re-run to inspect actual rendered typography.",
      },
      {
        category: "Layout & Overlap",
        severity: "PASS",
        finding: `Asset "${img.name}" (${img.mimeType}) received and queued for multimodal inspection.`,
        fix: "No layout change needed in demo mode.",
      },
    ],
  }));

  const agentTrace: AgentStep[] = [
    {
      step: 1,
      agent: "Constraint Synthesizer (Audio + Brief)",
      status: "simulated",
      durationMs: 12,
      summary: `Parsed ${rules.length} rules from brief${audio ? " + attached audio stream" : ""}.`,
    },
    {
      step: 2,
      agent: "Visual Frame Inspector (Multimodal QA)",
      status: "simulated",
      durationMs: 18,
      summary: `Evaluated ${images.length} creative(s) in simulated demo mode (no GEMINI_API_KEY).`,
    },
  ];

  return {
    createdAt: new Date().toISOString(),
    mode: "simulated-demo",
    projectName,
    overallStatus: "FLAG",
    voiceTranscript: audio
      ? "[Simulated Demo Mode] Voice recording captured — add GEMINI_API_KEY to transcribe live."
      : null,
    extractedRules: rules,
    assetResults,
    fixChecklist: [
      "Add GEMINI_API_KEY in .env.local for live Gemini 2.5 Flash multimodal vision + audio auditing.",
      ...rules.slice(0, 2).map((r) => `Verify: ${r}`),
    ],
    agentTrace,
  };
}

export async function runParallaxAgent(params: {
  projectName: string;
  briefText: string;
  images: ImagePayload[];
  audio: AudioPayload | null;
  model?: string;
}): Promise<Omit<ParallaxAuditResponse, "id" | "persistedToSupabase">> {
  const { projectName, briefText, images, audio, model } = params;

  if (!isGeminiConfigured()) {
    return buildSimulatedDemoResult(projectName, briefText, images, audio);
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

  const step1 = await runConstraintSynthesizer(ai, briefText, audio, model);
  const step2 = await runVisualFrameInspector(
    ai,
    projectName,
    step1.data.extractedRules,
    images,
    model
  );

  const agentTrace: AgentStep[] = [
    {
      step: 1,
      agent: "Constraint Synthesizer (Audio + Brief)",
      status: "completed",
      durationMs: step1.durationMs,
      summary: `Synthesized ${step1.data.extractedRules.length} QA rules${
        step1.data.voiceTranscript ? " with live voice transcript" : ""
      } via ${step1.modelUsed}.`,
    },
    {
      step: 2,
      agent: "Visual Frame Inspector (Multimodal QA)",
      status: "completed",
      durationMs: step2.durationMs,
      summary: `Inspected ${images.length} creative(s) -> overall ${step2.data.overallStatus} via ${step2.modelUsed}.`,
    },
  ];

  return {
    createdAt: new Date().toISOString(),
    mode: "live-gemini",
    modelUsed: step2.modelUsed,
    projectName,
    overallStatus: step2.data.overallStatus,
    voiceTranscript: step1.data.voiceTranscript,
    extractedRules: step1.data.extractedRules,
    assetResults: step2.data.assetResults,
    fixChecklist: step2.data.fixChecklist,
    agentTrace,
  };
}
