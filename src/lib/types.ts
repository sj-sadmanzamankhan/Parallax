export type AuditSeverity = "PASS" | "FLAG" | "FAIL";

export const GEMINI_MODEL_OPTIONS = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite (Fast)" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite (Fastest)" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
] as const;

export type GeminiModelId = (typeof GEMINI_MODEL_OPTIONS)[number]["id"];

export interface VideoKeyframe {
  timestampSec: number;
  mimeType: string;
  dataBase64: string;
}

export interface ImagePayload {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  width?: number;
  height?: number;
  mediaKind?: "image" | "video";
  durationSec?: number;
  keyframes?: VideoKeyframe[];
}

export interface AudioPayload {
  mimeType: string;
  dataBase64: string;
  durationSec?: number;
}

export interface AuditIssue {
  category:
    | "Copy & Dates"
    | "Disclaimer"
    | "Layout & Overlap"
    | "Crop & Artifacts"
    | "Contrast & Readability";
  severity: AuditSeverity;
  finding: string;
  fix: string;
}

export interface AssetAuditResult {
  assetName: string;
  aspectGuess: string;
  status: AuditSeverity;
  score: number;
  summary: string;
  issues: AuditIssue[];
}

export interface AgentStep {
  step: number;
  agent: string;
  status: "completed" | "simulated";
  durationMs: number;
  summary: string;
}

export interface ParallaxAuditResponse {
  id?: string;
  createdAt: string;
  mode: "live-gemini" | "simulated-demo";
  modelUsed?: string;
  persistedToSupabase: boolean;
  projectName: string;
  overallStatus: AuditSeverity;
  voiceTranscript: string | null;
  extractedRules: string[];
  assetResults: AssetAuditResult[];
  fixChecklist: string[];
  agentTrace: AgentStep[];
}

export interface SavedAuditRecord {
  id: string;
  created_at: string;
  project_name: string;
  brief_text: string;
  voice_transcript: string | null;
  asset_count: number;
  overall_status: AuditSeverity;
  extracted_rules: string[];
  asset_results: AssetAuditResult[];
  agent_trace: AgentStep[];
  fix_checklist: string[];
}
