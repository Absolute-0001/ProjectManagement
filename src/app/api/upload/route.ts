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

export async function POST(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ mode: "local", ok: false });
  }

  try {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    const workspaceId = String(form.get("workspaceId") || "").trim().toUpperCase();
    const fileId = String(form.get("fileId") || `file_${Date.now()}`);

    if (!file || !workspaceId) {
      return NextResponse.json({ mode: "cloud", ok: false, error: "Missing file or workspaceId" }, { status: 400 });
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${workspaceId}/${fileId}_${safeName}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error } = await supabase.storage
      .from("workspace-files")
      .upload(storagePath, bytes, {
        contentType: file.type || "application/octet-stream",
        upsert: true,
      });

    if (error) {
      return NextResponse.json({ mode: "cloud", ok: false, error: error.message }, { status: 500 });
    }

    const { data: pub } = supabase.storage.from("workspace-files").getPublicUrl(storagePath);

    return NextResponse.json({
      mode: "cloud",
      ok: true,
      storagePath,
      publicUrl: pub.publicUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { mode: "cloud", ok: false, error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
