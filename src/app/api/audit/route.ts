import { NextResponse } from "next/server";
import { runParallaxAgent } from "@/lib/agent";
import { getSupabaseClient } from "@/lib/supabase";
import type { AudioPayload, ImagePayload, ParallaxAuditResponse } from "@/lib/types";

interface AuditRequestBody {
  projectName?: string;
  briefText?: string;
  images?: ImagePayload[];
  audio?: AudioPayload | null;
  model?: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as AuditRequestBody;
    const projectName = (body.projectName || "Untitled Campaign").trim();
    const briefText = (body.briefText || "").trim();
    const images = Array.isArray(body.images) ? body.images.slice(0, 4) : [];
    const audio = body.audio ?? null;

    if (images.length === 0) {
      return NextResponse.json(
        { error: "Please upload at least 1 creative image to inspect." },
        { status: 400 }
      );
    }

    if (!briefText && !audio) {
      return NextResponse.json(
        { error: "Provide either a written brief or a recorded voice note." },
        { status: 400 }
      );
    }

    const result = await runParallaxAgent({
      projectName,
      briefText,
      images,
      audio,
      model: body.model,
    });

    let persistedToSupabase = false;
    let savedId: string | undefined;

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("qa_audits")
        .insert({
          project_name: result.projectName,
          brief_text: briefText,
          voice_transcript: result.voiceTranscript,
          asset_count: images.length,
          overall_status: result.overallStatus,
          extracted_rules: result.extractedRules,
          asset_results: result.assetResults,
          agent_trace: result.agentTrace,
          fix_checklist: result.fixChecklist,
        })
        .select("id")
        .single();

      if (!error && data) {
        persistedToSupabase = true;
        savedId = data.id as string;
      } else if (error) {
        console.error("Supabase insert warning:", error.message);
      }
    }

    const response: ParallaxAuditResponse = {
      id: savedId,
      persistedToSupabase,
      ...result,
    };

    return NextResponse.json(response);
  } catch (err) {
    console.error("Parallax /api/audit error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error running multimodal QA.",
      },
      { status: 500 }
    );
  }
}
