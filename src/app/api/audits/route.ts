import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/agent";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  const geminiConfigured = isGeminiConfigured();
  const supabaseConfigured = isSupabaseConfigured();
  const supabase = getSupabaseClient();

  if (!supabase) {
    return NextResponse.json({
      geminiConfigured,
      supabaseConfigured,
      audits: [],
    });
  }

  const { data, error } = await supabase
    .from("qa_audits")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(12);

  if (error) {
    return NextResponse.json({
      geminiConfigured,
      supabaseConfigured,
      audits: [],
      warning: error.message,
    });
  }

  return NextResponse.json({
    geminiConfigured,
    supabaseConfigured,
    audits: data ?? [],
  });
}
