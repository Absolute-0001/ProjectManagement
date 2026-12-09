import { PresenceMember, WorkspaceData, WorkspaceFile } from "@/types/project";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";
import { normalizeWorkspace } from "./templates";

const STORAGE_PREFIX = "planforge_ws_";
const SESSION_PREFIX = "planforge_session_";
const USER_NAME_KEY = "planforge_display_name";
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface WorkspaceSession {
  name: string;
  expiresAt: number;
  deviceId?: string;
}

export async function saveWorkspaceSession(
  workspaceId: string,
  name: string
): Promise<WorkspaceSession> {
  const normalized = workspaceId.trim().toUpperCase();
  const cleanName = name.trim() || "Member";
  let session: WorkspaceSession = {
    name: cleanName,
    expiresAt: Date.now() + ONE_WEEK_MS,
  };

  if (typeof window !== "undefined") {
    localStorage.setItem(USER_NAME_KEY, cleanName);
    localStorage.removeItem("planforge_recent_workspaces");
    try {
      const resp = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: normalized, name: cleanName }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        name?: string;
        expiresAt?: number;
        deviceId?: string;
      };
      if (json.ok && json.expiresAt) {
        session = {
          name: json.name || cleanName,
          expiresAt: json.expiresAt,
          deviceId: json.deviceId,
        };
      }
    } catch {
      // Fall back to local cache below if offline
    }
    localStorage.setItem(SESSION_PREFIX + normalized, JSON.stringify(session));
  }

  return session;
}

export async function getWorkspaceSession(
  workspaceId: string
): Promise<WorkspaceSession | null> {
  if (typeof window === "undefined") return null;
  const normalized = workspaceId.trim().toUpperCase();

  // 1. Check server-side device session in Supabase first
  try {
    const resp = await fetch(
      `/api/session?workspaceId=${encodeURIComponent(normalized)}`,
      { cache: "no-store" }
    );
    const json = (await resp.json()) as {
      mode?: "cloud" | "local";
      authenticated?: boolean;
      name?: string;
      expiresAt?: number;
      deviceId?: string;
    };
    if (json.authenticated && json.name && json.expiresAt) {
      return {
        name: json.name,
        expiresAt: json.expiresAt,
        deviceId: json.deviceId,
      };
    }
    if (json.mode === "cloud" && json.authenticated === false) {
      // Server says this device has no active session — also clear stale local copy
      localStorage.removeItem(SESSION_PREFIX + normalized);
      return null;
    }
  } catch {
    // Offline fallback below
  }

  // 2. Local fallback when running without Supabase
  try {
    const raw = localStorage.getItem(SESSION_PREFIX + normalized);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceSession;
    if (!parsed?.name || !parsed?.expiresAt || Date.now() > parsed.expiresAt) {
      localStorage.removeItem(SESSION_PREFIX + normalized);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function clearWorkspaceSession(workspaceId: string): Promise<void> {
  if (typeof window === "undefined") return;
  const normalized = workspaceId.trim().toUpperCase();
  localStorage.removeItem(SESSION_PREFIX + normalized);
  try {
    await fetch(`/api/session?workspaceId=${encodeURIComponent(normalized)}`, {
      method: "DELETE",
    });
  } catch {
    // ignore
  }
}

export function getDisplayName(): string {
  if (typeof window === "undefined") return "Guest";
  const existing = localStorage.getItem(USER_NAME_KEY);
  if (existing) return existing;
  const generated = `Member-${Math.floor(100 + Math.random() * 900)}`;
  localStorage.setItem(USER_NAME_KEY, generated);
  return generated;
}

export function setDisplayName(name: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(USER_NAME_KEY, name.trim() || "Guest");
}

export async function loadWorkspace(
  workspaceId: string
): Promise<{ workspace: WorkspaceData | null; mode: "cloud" | "local"; error?: string }> {
  const normalized = workspaceId.trim().toUpperCase();

  // 1. Try server-side /api/workspace (Supabase PostgreSQL)
  if (typeof window !== "undefined") {
    try {
      const resp = await fetch(`/api/workspace?id=${encodeURIComponent(normalized)}`, {
        cache: "no-store",
      });
      const json = (await resp.json()) as {
        mode?: "cloud" | "local";
        workspace?: WorkspaceData | null;
        error?: string;
      };

      if (json.mode === "cloud") {
        if (json.workspace) {
          const ws = normalizeWorkspace(json.workspace);
          try {
            localStorage.setItem(STORAGE_PREFIX + normalized, JSON.stringify(ws));
          } catch {
            // ignore quota
          }
          return { workspace: ws, mode: "cloud" };
        }
        if (json.error) {
          return { workspace: null, mode: "cloud", error: json.error };
        }
        return { workspace: null, mode: "cloud" };
      }
    } catch {
      // Network error — fall through to localStorage fallback
    }
  }

  // 2. LocalStorage fallback (when running locally without Supabase)
  if (typeof window !== "undefined") {
    const raw = localStorage.getItem(STORAGE_PREFIX + normalized);
    if (raw) {
      try {
        const ws = normalizeWorkspace(JSON.parse(raw) as WorkspaceData);
        return { workspace: ws, mode: "local" };
      } catch {
        return { workspace: null, mode: "local" };
      }
    }
  }

  return { workspace: null, mode: "local" };
}

export interface SaveSyncResult {
  mode: "cloud" | "local";
  ok: boolean;
  error?: string;
}

export async function saveWorkspace(
  ws: WorkspaceData,
  broadcastClientId?: string
): Promise<SaveSyncResult> {
  const updated: WorkspaceData = {
    ...ws,
    id: ws.id.trim().toUpperCase(),
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_PREFIX + updated.id, JSON.stringify(updated));
    } catch {
      // Ignore quota errors if very large local file preview
    }

    // Broadcast to other browser tabs immediately
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(`planforge_sync_${updated.id}`);
      ch.postMessage({ type: "UPDATE", payload: updated, sender: broadcastClientId });
      ch.close();
    }

    // Save to server-side /api/workspace (Supabase PostgreSQL)
    try {
      const resp = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace: updated }),
      });
      const json = (await resp.json()) as SaveSyncResult;
      if (json.mode === "cloud") {
        if (!json.ok && json.error) {
          console.error("[PlanForge] Cloud save error:", json.error);
        }
        return json;
      }
    } catch (err) {
      console.error("[PlanForge] Network save error:", err);
      return {
        mode: "cloud",
        ok: false,
        error: err instanceof Error ? err.message : "Network error",
      };
    }
  }

  return { mode: "local", ok: true };
}

export async function uploadFileToWorkspace(
  workspaceId: string,
  file: File,
  uploadedBy: string
): Promise<WorkspaceFile> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  let category: WorkspaceFile["category"] = "other";
  if (ext === "pod" || ext === "xml") category = "projectlibre";
  else if (ext === "xlsx" || ext === "xls" || ext === "csv") category = "excel";
  else if (ext === "pdf") category = "pdf";
  else if (["doc", "docx", "txt", "md"].includes(ext)) category = "document";

  const fileId = `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  let storagePath: string | undefined;
  let dataUrl: string | undefined;

  // 1. Upload to Supabase Storage via server-side /api/upload
  if (typeof window !== "undefined") {
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("workspaceId", workspaceId);
      fd.append("fileId", fileId);
      const resp = await fetch("/api/upload", { method: "POST", body: fd });
      const json = (await resp.json()) as {
        mode?: "cloud" | "local";
        ok?: boolean;
        storagePath?: string;
        publicUrl?: string;
      };
      if (json.ok && json.publicUrl) {
        storagePath = json.storagePath;
        dataUrl = json.publicUrl;
      }
    } catch {
      // Fallback below
    }
  }

  // 2. Local dataUrl fallback (if cloud storage unavailable and file <= 2.5MB)
  if (!dataUrl && file.size <= 2.5 * 1024 * 1024) {
    dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  }

  return {
    id: fileId,
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    uploadedBy,
    uploadedAt: new Date().toISOString(),
    category,
    storagePath,
    dataUrl,
  };
}

export function subscribeWorkspaceSync(
  workspaceId: string,
  clientId: string,
  memberName: string,
  activeTab: string,
  onRemoteUpdate: (ws: WorkspaceData) => void,
  onPresenceChange: (members: PresenceMember[]) => void
): () => void {
  const normalized = workspaceId.trim().toUpperCase();
  const colors = ["#2563eb", "#059669", "#d97706", "#7c3aed", "#db2777", "#0891b2"];
  const myColor = colors[Math.abs(clientId.split("").reduce((a, c) => a + c.charCodeAt(0), 0)) % colors.length];

  const cleanups: (() => void)[] = [];

  // 1. Local Multi-Tab BroadcastChannel Sync & Presence
  if (typeof window !== "undefined" && "BroadcastChannel" in window) {
    const ch = new BroadcastChannel(`planforge_sync_${normalized}`);
    const localPeers = new Map<string, PresenceMember>();
    localPeers.set(clientId, {
      clientId,
      name: memberName,
      color: myColor,
      activeTab,
      lastSeen: Date.now(),
    });

    const emitPresence = () => {
      const now = Date.now();
      for (const [k, v] of localPeers.entries()) {
        if (k !== clientId && now - v.lastSeen > 12000) {
          localPeers.delete(k);
        }
      }
      onPresenceChange(Array.from(localPeers.values()));
    };

    ch.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.sender === clientId) return;
      if (msg.type === "UPDATE" && msg.payload) {
        onRemoteUpdate(msg.payload as WorkspaceData);
      } else if (msg.type === "PRESENCE" && msg.member) {
        localPeers.set(msg.member.clientId, { ...msg.member, lastSeen: Date.now() });
        emitPresence();
      } else if (msg.type === "LEAVE" && msg.sender) {
        localPeers.delete(msg.sender);
        emitPresence();
      }
    };

    const ping = () => {
      const me: PresenceMember = {
        clientId,
        name: memberName,
        color: myColor,
        activeTab,
        lastSeen: Date.now(),
      };
      localPeers.set(clientId, me);
      ch.postMessage({ type: "PRESENCE", member: me, sender: clientId });
      emitPresence();
    };

    ping();
    const timer = window.setInterval(ping, 4000);
    cleanups.push(() => {
      window.clearInterval(timer);
      ch.postMessage({ type: "LEAVE", sender: clientId });
      ch.close();
    });
  }

  // 2. Supabase Realtime Postgres Changes + Presence (when configured)
  const supabase = getSupabaseClient();
  if (supabase && isSupabaseConfigured()) {
    const channel = supabase
      .channel(`workspace_${normalized}`, {
        config: { presence: { key: clientId } },
      })
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "workspaces",
          filter: `id=eq.${normalized}`,
        },
        (payload) => {
          const next = payload.new as { data?: WorkspaceData };
          if (next?.data) {
            onRemoteUpdate(next.data);
          }
        }
      )
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<PresenceMember>();
        const list: PresenceMember[] = [];
        Object.values(state).forEach((entries) => {
          entries.forEach((m) => list.push(m));
        });
        if (list.length > 0) onPresenceChange(list);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            clientId,
            name: memberName,
            color: myColor,
            activeTab,
            lastSeen: Date.now(),
          });
        }
      });

    cleanups.push(() => {
      supabase.removeChannel(channel);
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
