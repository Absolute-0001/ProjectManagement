import { PresenceMember, WorkspaceData, WorkspaceFile } from "@/types/project";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";
import { normalizeWorkspace } from "./templates";

const STORAGE_PREFIX = "planforge_ws_";
const RECENT_KEY = "planforge_recent_workspaces";
const USER_NAME_KEY = "planforge_display_name";

export interface RecentWorkspaceSummary {
  id: string;
  name: string;
  updatedAt: string;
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

export function getRecentWorkspaces(): RecentWorkspaceSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function recordRecentWorkspace(ws: Pick<WorkspaceData, "id" | "name" | "updatedAt">): void {
  if (typeof window === "undefined") return;
  const list = getRecentWorkspaces().filter((w) => w.id !== ws.id);
  list.unshift({ id: ws.id, name: ws.name, updatedAt: ws.updatedAt });
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12)));
}

export async function loadWorkspace(workspaceId: string): Promise<WorkspaceData | null> {
  const normalized = workspaceId.trim().toUpperCase();

  // 1. Try Supabase if configured
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("workspaces")
      .select("data")
      .eq("id", normalized)
      .maybeSingle();

    if (!error && data?.data) {
      const ws = normalizeWorkspace(data.data as WorkspaceData);
      if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_PREFIX + normalized, JSON.stringify(ws));
        recordRecentWorkspace(ws);
      }
      return ws;
    }
  }

  // 2. LocalStorage fallback
  if (typeof window !== "undefined") {
    const raw = localStorage.getItem(STORAGE_PREFIX + normalized);
    if (raw) {
      try {
        const ws = normalizeWorkspace(JSON.parse(raw) as WorkspaceData);
        recordRecentWorkspace(ws);
        return ws;
      } catch {
        return null;
      }
    }
  }

  return null;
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
      recordRecentWorkspace(updated);
    } catch {
      // Ignore quota errors if very large local file preview
    }

    // Broadcast to other browser tabs immediately
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(`planforge_sync_${updated.id}`);
      ch.postMessage({ type: "UPDATE", payload: updated, sender: broadcastClientId });
      ch.close();
    }
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from("workspaces").upsert(
      {
        id: updated.id,
        name: updated.name,
        description: updated.description,
        data: updated,
        updated_at: updated.updatedAt,
      },
      { onConflict: "id" }
    );
    if (error) {
      console.error("[PlanForge] Supabase save error:", error.message);
      return { mode: "cloud", ok: false, error: error.message };
    }
    return { mode: "cloud", ok: true };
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
  const supabase = getSupabaseClient();
  let storagePath: string | undefined;
  let dataUrl: string | undefined;

  if (supabase) {
    const path = `${workspaceId}/${fileId}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error } = await supabase.storage
      .from("workspace-files")
      .upload(path, file, { upsert: true });
    if (!error) {
      storagePath = path;
      const { data: pub } = supabase.storage.from("workspace-files").getPublicUrl(path);
      dataUrl = pub.publicUrl;
    }
  }

  // Local dataUrl fallback (for files up to 2.5MB so localStorage stays healthy)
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
