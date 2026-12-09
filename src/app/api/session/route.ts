import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

const DEVICE_COOKIE = "planforge_device_id";
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_YEAR_SEC = 365 * 24 * 60 * 60;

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
  const workspaceId = req.nextUrl.searchParams.get("workspaceId")?.trim().toUpperCase();
  if (!workspaceId) {
    return NextResponse.json({ authenticated: false }, { status: 400 });
  }

  const deviceId = req.cookies.get(DEVICE_COOKIE)?.value;
  if (!deviceId) {
    return NextResponse.json({ mode: "cloud", authenticated: false });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ mode: "local", authenticated: false });
  }

  const { data, error } = await supabase
    .from("device_sessions")
    .select("member_name, expires_at")
    .eq("device_id", deviceId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ mode: "cloud", authenticated: false });
  }

  const expiresMs = new Date(data.expires_at).getTime();
  if (Date.now() > expiresMs) {
    await supabase
      .from("device_sessions")
      .delete()
      .eq("device_id", deviceId)
      .eq("workspace_id", workspaceId);
    return NextResponse.json({ mode: "cloud", authenticated: false });
  }

  return NextResponse.json({
    mode: "cloud",
    authenticated: true,
    name: data.member_name,
    expiresAt: expiresMs,
    deviceId: deviceId.slice(0, 8),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const workspaceId = String(body?.workspaceId || "").trim().toUpperCase();
    const memberName = String(body?.name || "").trim();
    if (!workspaceId || !memberName) {
      return NextResponse.json({ ok: false, error: "Missing workspaceId or name" }, { status: 400 });
    }

    const existingDeviceId = req.cookies.get(DEVICE_COOKIE)?.value;
    const deviceId = existingDeviceId || crypto.randomUUID();
    const expiresAt = new Date(Date.now() + ONE_WEEK_MS);

    const supabase = getServerSupabase();
    if (supabase) {
      await supabase.from("device_sessions").upsert(
        {
          device_id: deviceId,
          workspace_id: workspaceId,
          member_name: memberName,
          expires_at: expiresAt.toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "device_id,workspace_id" }
      );
    }

    const resp = NextResponse.json({
      mode: supabase ? "cloud" : "local",
      ok: true,
      name: memberName,
      expiresAt: expiresAt.getTime(),
      deviceId: deviceId.slice(0, 8),
    });

    resp.cookies.set(DEVICE_COOKIE, deviceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ONE_YEAR_SEC,
    });

    return resp;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Session error" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const workspaceId = req.nextUrl.searchParams.get("workspaceId")?.trim().toUpperCase();
  const deviceId = req.cookies.get(DEVICE_COOKIE)?.value;
  const supabase = getServerSupabase();

  if (supabase && deviceId && workspaceId) {
    await supabase
      .from("device_sessions")
      .delete()
      .eq("device_id", deviceId)
      .eq("workspace_id", workspaceId);
  }

  return NextResponse.json({ ok: true });
}
