import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getServerSupabase() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key || !url.startsWith("http")) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim().toUpperCase();
  if (!id) {
    return NextResponse.json({ error: "Missing workspace id" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ mode: "local", workspace: null }, { status: 200 });
  }

  const { data, error } = await supabase
    .from("workspaces")
    .select("data")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { mode: "cloud", error: error.message, workspace: null },
      { status: 500 }
    );
  }

  return NextResponse.json({ mode: "cloud", workspace: data?.data ?? null });
}

export async function POST(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ mode: "local", ok: true });
  }

  try {
    const body = await req.json();
    const ws = body?.workspace;
    if (!ws || !ws.id) {
      return NextResponse.json({ mode: "cloud", ok: false, error: "Invalid workspace payload" }, { status: 400 });
    }

    const id = String(ws.id).trim().toUpperCase();
    const { error } = await supabase.from("workspaces").upsert(
      {
        id,
        name: ws.name || "Untitled Project",
        description: ws.description || "",
        data: ws,
        updated_at: ws.updatedAt || new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (error) {
      return NextResponse.json({ mode: "cloud", ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ mode: "cloud", ok: true });
  } catch (err) {
    return NextResponse.json(
      { mode: "cloud", ok: false, error: err instanceof Error ? err.message : "Save failed" },
      { status: 500 }
    );
  }
}
