"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Diamond,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Flame,
  FolderOpen,
  GanttChartSquare,
  GitPullRequest,
  Grid,
  History,
  Home,
  KeyRound,
  LayoutGrid,
  LogOut,
  MessageCircle,
  MessageSquare,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Redo2,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Table2,
  Undo2,
  Upload,
  User,
  UserCheck,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { CustomTemplate, PresenceMember, WorkspaceData } from "@/types/project";
import {
  clearWorkspaceSession,
  getWorkspaceSession,
  loadWorkspace,
  saveWorkspace,
  saveWorkspaceSession,
  subscribeWorkspaceSync,
  uploadFileToWorkspace,
} from "@/lib/storage";
import { parseUploadedTemplateFile } from "@/lib/excelEngine";
import { DEFAULT_CATEGORIES } from "@/lib/templates";
import { BUILT_IN_TEMPLATES } from "@/lib/templateCatalog";
import { isSupabaseConfigured } from "@/lib/supabase";
import { uid } from "@/lib/dateUtils";
import GanttView from "@/components/GanttView";
import FilesDashboardView from "@/components/FilesDashboardView";
import ProjectPlanView from "@/components/ProjectPlanView";
import CharterView from "@/components/CharterView";
import {
  CriticalPathView,
  MilestonesView,
  WbsRegistryView,
} from "@/components/WbsMilestonesCpmViews";
import {
  OrgChartView,
  RequirementRegistryView,
  StakeholderRegistryView,
} from "@/components/PeopleRequirementsViews";
import RiskRbsView from "@/components/RiskRbsView";
import {
  CostProcurementView,
  ResourcePlanningView,
} from "@/components/ResourcesCostViews";
import {
  CommunicationPlanView,
  QualityPlanView,
} from "@/components/QualityCommsViews";
import {
  ActivityLogView,
  BusinessModelCanvasView,
  ChangeLogView,
  CustomTemplateView,
  LessonsLearnedView,
  RaciMatrixView,
  SwotView,
} from "@/components/StrategyPmViews";
import DocumentTemplateView from "@/components/DocumentTemplateView";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  gantt: GanttChartSquare,
  files: FolderOpen,
  plan: FileText,
  charter: Award,
  wbs: Network,
  milestones: Diamond,
  cpm: Flame,
  requirements: ClipboardList,
  bmc: LayoutGrid,
  swot: Grid,
  raci: Table2,
  stakeholders: Users,
  org: Workflow,
  risks: ShieldAlert,
  resources: UserCheck,
  cost: DollarSign,
  quality: CheckCircle2,
  communication: MessageSquare,
  changes: GitPullRequest,
  lessons: BookOpen,
  activity: History,
};

const CUSTOM_PRESETS = [
  { name: "Sprint Backlog", cols: "ID, Story, Assignee, Points, Status, Notes" },
  { name: "Meeting Minutes", cols: "Date, Topic, Decisions, Action Item, Owner, Due" },
  { name: "Issue Tracker", cols: "ID, Issue, Severity, Assigned To, Status, Resolution" },
  { name: "Vendor Comparison", cols: "Vendor, Price, Lead Time, Score, Pros/Cons, Selected" },
];

export default function WorkspacePage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const workspaceId = decodeURIComponent(params.workspaceId || "").toUpperCase();

  const [ws, setWs] = useState<WorkspaceData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<{
    state: "idle" | "saving" | "synced" | "error" | "local";
    error?: string;
  }>({ state: isSupabaseConfigured() ? "synced" : "local" });
  const [activeTab, setActiveTab] = useState<string>("gantt");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Name + Project Code Login Gate (server-side 7-day device session)
  const [authed, setAuthed] = useState(false);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [deviceIdTag, setDeviceIdTag] = useState<string | undefined>(undefined);
  const [memberName, setMemberName] = useState("");
  const [gateCode, setGateCode] = useState(workspaceId);
  const [gateError, setGateError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);

  const [presence, setPresence] = useState<PresenceMember[]>([]);
  const [copied, setCopied] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [commentText, setCommentText] = useState("");

  // Custom Template Modal
  const [newTplOpen, setNewTplOpen] = useState(false);
  const [newTplName, setNewTplName] = useState("");
  const [newTplCols, setNewTplCols] = useState("Item, Owner, Due Date, Status, Notes");
  const [newTplCategory, setNewTplCategory] = useState("Custom Templates");

  // Quick Search Palette (Ctrl+K)
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Undo / Redo History
  const [undoStack, setUndoStack] = useState<WorkspaceData[]>([]);
  const [redoStack, setRedoStack] = useState<WorkspaceData[]>([]);

  const clientIdRef = useRef<string>(uid("client"));
  const lastLogRef = useRef<{ tpl: string; ts: number }>({ tpl: "", ts: 0 });

  // Check server-side 7-day device session
  useEffect(() => {
    let active = true;
    (async () => {
      const existing = await getWorkspaceSession(workspaceId);
      if (!active) return;
      if (existing) {
        setMemberName(existing.name);
        setSessionExpiresAt(existing.expiresAt);
        setDeviceIdTag(existing.deviceId);
        setAuthed(true);
        return;
      }
      const savedName = localStorage.getItem("planforge_display_name") || "";
      if (savedName && !savedName.startsWith("Member-")) {
        setMemberName(savedName);
      }
    })();
    return () => {
      active = false;
    };
  }, [workspaceId]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setNotFound(false);
      const res = await loadWorkspace(workspaceId);
      if (mounted) {
        if (res.mode === "cloud") {
          setSyncStatus(res.error ? { state: "error", error: res.error } : { state: "synced" });
        } else {
          setSyncStatus({ state: "local" });
        }
        if (!res.workspace) {
          setNotFound(true);
          setWs(null);
        } else {
          setWs(res.workspace);
        }
        setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId || !authed) return;
    return subscribeWorkspaceSync(
      workspaceId,
      clientIdRef.current,
      memberName || "Member",
      activeTab,
      (remoteWs) => {
        setWs((curr) => (!curr || remoteWs.updatedAt >= curr.updatedAt ? remoteWs : curr));
      },
      setPresence
    );
  }, [workspaceId, memberName, activeTab, authed]);

  const categories = useMemo(
    () => (ws?.categories && ws.categories.length > 0 ? ws.categories : DEFAULT_CATEGORIES),
    [ws?.categories]
  );

  // Build dynamic sidebar groups respecting custom categories, custom names, hidden & deleted prefs
  const dynamicSidebarGroups = useMemo(() => {
    if (!ws) return [];
    const prefs = ws.templatePrefs || {};
    const byCat = new Map<
      string,
      { id: string; label: string; kind?: "sheet" | "pdf" | "doc"; isCustom?: boolean }[]
    >();
    categories.forEach((c) => byCat.set(c, []));

    for (const b of BUILT_IN_TEMPLATES) {
      const p = prefs[b.id];
      if (p?.deleted || p?.hidden) continue;
      const cat = p?.category && byCat.has(p.category) ? p.category : b.defaultCategory;
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat)!.push({ id: b.id, label: p?.label || b.defaultLabel });
    }

    for (const ct of ws.customTemplates || []) {
      const id = `custom:${ct.id}`;
      const p = prefs[id];
      if (p?.deleted || p?.hidden) continue;
      const desiredCat = p?.category || ct.category || "Custom Templates";
      const cat = byCat.has(desiredCat) ? desiredCat : categories[0] || "Custom Templates";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat)!.push({
        id,
        label: p?.label || ct.name,
        kind: ct.kind || "sheet",
        isCustom: true,
      });
    }

    return Array.from(byCat.entries())
      .filter(([, items]) => items.length > 0)
      .map(([label, items]) => ({ label, items }));
  }, [ws, categories]);

  const activeTemplateName = useMemo(() => {
    if (activeTab === "files") return "Dashboard";
    const prefLabel = ws?.templatePrefs?.[activeTab]?.label;
    if (prefLabel) return prefLabel;
    if (activeTab.startsWith("custom:")) {
      const id = activeTab.slice(7);
      return ws?.customTemplates?.find((t) => t.id === id)?.name || "Custom Template";
    }
    return BUILT_IN_TEMPLATES.find((b) => b.id === activeTab)?.defaultLabel || "Workspace";
  }, [activeTab, ws?.customTemplates, ws?.templatePrefs]);

  const handleUpdate = useCallback(
    (updater: (prev: WorkspaceData) => WorkspaceData, logAction?: string) => {
      setWs((prev) => {
        if (!prev) return prev;
        setUndoStack((s) => [...s.slice(-24), prev]);
        setRedoStack([]);

        const updated = updater(prev);
        const now = Date.now();
        const user = memberName.trim() || "Member";
        const tpl = activeTemplateName;
        let nextLogs = updated.activityLog || prev.activityLog || [];

        // Append audit entry (coalesce rapid typing on the same template within 4s unless explicit action)
        const shouldLog =
          Boolean(logAction) ||
          lastLogRef.current.tpl !== tpl ||
          now - lastLogRef.current.ts > 4000;

        if (shouldLog) {
          lastLogRef.current = { tpl, ts: now };
          nextLogs = [
            ...nextLogs.slice(-199),
            {
              id: uid("log"),
              user,
              template: tpl,
              action: logAction || `Edited ${tpl}`,
              timestamp: new Date().toISOString(),
            },
          ];
        }

        const next: WorkspaceData = {
          ...updated,
          activityLog: nextLogs,
          updatedAt: new Date().toISOString(),
        };
        setSyncStatus({ state: "saving" });
        void saveWorkspace(next, clientIdRef.current).then((res) => {
          if (res.mode === "local") setSyncStatus({ state: "local" });
          else if (res.ok) setSyncStatus({ state: "synced" });
          else setSyncStatus({ state: "error", error: res.error });
        });
        return next;
      });
    },
    [memberName, activeTemplateName]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0 || !ws) return stack;
      const previous = stack[stack.length - 1];
      setRedoStack((r) => [...r, ws]);
      const restored = { ...previous, updatedAt: new Date().toISOString() };
      setWs(restored);
      void saveWorkspace(restored, clientIdRef.current);
      return stack.slice(0, -1);
    });
  }, [ws]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0 || !ws) return stack;
      const nextState = stack[stack.length - 1];
      setUndoStack((u) => [...u, ws]);
      const restored = { ...nextState, updatedAt: new Date().toISOString() };
      setWs(restored);
      void saveWorkspace(restored, clientIdRef.current);
      return stack.slice(0, -1);
    });
  }, [ws]);

  // Global keyboard shortcuts: Ctrl+K (Search), Ctrl+Z (Undo), Ctrl+Y (Redo)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          e.preventDefault();
          handleRedo();
        }
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setNewTplOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleUndo, handleRedo]);

  const handleGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = memberName.trim();
    const cleanCode = gateCode.trim().toUpperCase();
    if (!cleanName) {
      setGateError("Please enter your name.");
      return;
    }
    if (!cleanCode) {
      setGateError("Please enter the project code.");
      return;
    }
    const sess = await saveWorkspaceSession(cleanCode, cleanName);
    setSessionExpiresAt(sess.expiresAt);
    setDeviceIdTag(sess.deviceId);
    if (cleanCode !== workspaceId) {
      router.push(`/w/${encodeURIComponent(cleanCode)}`);
      return;
    }
    setAuthed(true);
    handleUpdate(
      (prev) => prev,
      `${cleanName} joined workspace ${workspaceId}`
    );
  };

  const handleSignOut = async () => {
    await clearWorkspaceSession(workspaceId);
    setAuthed(false);
    setSettingsOpen(false);
    router.push("/");
  };

  const handleCreateCustomTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTplName.trim();
    const cols = newTplCols
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!name || cols.length === 0) return;

    const emptyRow: Record<string, string> = {};
    cols.forEach((c) => (emptyRow[c] = ""));
    const tpl: CustomTemplate = {
      id: uid("tpl"),
      name,
      kind: "sheet",
      category: newTplCategory || "Custom Templates",
      columns: cols,
      rows: [emptyRow],
      createdBy: memberName || "Member",
      createdAt: new Date().toISOString(),
    };
    handleUpdate(
      (prev) => ({ ...prev, customTemplates: [...(prev.customTemplates || []), tpl] }),
      `Created custom template "${name}"`
    );
    setNewTplName("");
    setNewTplOpen(false);
    setActiveTab(`custom:${tpl.id}`);
  };

  const handleUploadNewTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !ws) return;
    try {
      const uploaded = await uploadFileToWorkspace(ws.id, file, memberName || "Member");
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const baseName = file.name.replace(/\.[^.]+$/, "");
      let created: CustomTemplate[] = [];

      if (ext === "pdf") {
        const dataUrl =
          uploaded.dataUrl ||
          (await new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || ""));
            r.readAsDataURL(file);
          }));
        created = [
          {
            id: uid("tpl"),
            name: baseName,
            kind: "pdf",
            category: newTplCategory || "Custom Templates",
            columns: [],
            rows: [],
            fileName: file.name,
            fileDataUrl: dataUrl,
            pdfAnnotations: [],
            createdBy: memberName || "Member",
            createdAt: new Date().toISOString(),
          },
        ];
      } else if (ext === "docx" || ext === "doc" || ext === "txt" || ext === "md") {
        let content = "";
        if (ext === "docx") {
          const mammoth = await import("mammoth");
          const res = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
          content = res.value || "";
        } else {
          content = await file.text();
        }
        created = [
          {
            id: uid("tpl"),
            name: baseName,
            kind: "doc",
            category: newTplCategory || "Custom Templates",
            columns: [],
            rows: [],
            fileName: file.name,
            fileDataUrl: uploaded.dataUrl,
            docContent: content,
            createdBy: memberName || "Member",
            createdAt: new Date().toISOString(),
          },
        ];
      } else {
        const parsedSheets = await parseUploadedTemplateFile(file);
        created = parsedSheets.map((s) => ({
          id: uid("tpl"),
          name: s.name,
          kind: "sheet",
          category: newTplCategory || "Custom Templates",
          columns: s.columns,
          rows: s.rows,
          createdBy: memberName || "Member",
          createdAt: new Date().toISOString(),
        }));
      }

      handleUpdate(
        (prev) => ({
          ...prev,
          customTemplates: [...(prev.customTemplates || []), ...created],
          files: [uploaded, ...prev.files],
        }),
        `Uploaded template "${file.name}"`
      );
      setNewTplOpen(false);
      if (created[0]) setActiveTab(`custom:${created[0].id}`);
    } finally {
      e.target.value = "";
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/w/${workspaceId}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const body = commentText.trim();
    setCommentText("");
    handleUpdate(
      (prev) => ({
        ...prev,
        comments: [
          ...prev.comments,
          {
            id: uid("cmt"),
            entityType: "workspace",
            entityId: prev.id,
            authorName: memberName || "Member",
            body,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
      `Posted chat comment`
    );
  };

  // Search results for Ctrl+K
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tabs = [
      { type: "Core", label: "Dashboard", tab: "files" },
      ...dynamicSidebarGroups.flatMap((g) =>
        g.items.map((i) => ({ type: g.label, label: i.label, tab: i.id }))
      ),
    ];
    const tasks = (ws?.tasks || []).map((t) => ({
      type: "Task",
      label: `${t.wbsCode} ${t.name}`,
      tab: "gantt",
    }));
    const all = [...tabs, ...tasks];
    return q ? all.filter((x) => x.label.toLowerCase().includes(q)).slice(0, 10) : tabs.slice(0, 10);
  }, [searchQuery, ws, dynamicSidebarGroups]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs font-medium text-slate-500">
        Loading {workspaceId}...
      </div>
    );
  }

  if (notFound || !ws) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-sm space-y-3 rounded-xl border border-slate-200 bg-white p-6 text-center shadow-lg">
          <div className="text-base font-bold text-slate-900">Workspace Not Found</div>
          <p className="text-xs text-slate-500">
            No project exists with code <span className="font-mono font-bold text-slate-800">{workspaceId}</span>. Double-check the code or create a new project.
          </p>
          <button
            onClick={() => router.push("/")}
            className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Back to Workspace Login
          </button>
        </div>
      </div>
    );
  }

  // Name + Project Code Login Gate
  if (!authed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <form
          onSubmit={handleGateSubmit}
          className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-lg"
        >
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <GanttChartSquare className="h-5 w-5 text-blue-600" />
            <span>Join Project Workspace</span>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600">Your Name *</label>
            <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 focus-within:border-blue-500">
              <User className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                value={memberName}
                onChange={(e) => {
                  setMemberName(e.target.value);
                  setGateError(null);
                }}
                placeholder="Enter your name"
                className="w-full text-sm outline-none"
              />
            </div>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600">Project Code *</label>
            <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 focus-within:border-blue-500">
              <KeyRound className="h-4 w-4 text-slate-400" />
              <input
                value={gateCode}
                onChange={(e) => {
                  setGateCode(e.target.value.toUpperCase());
                  setGateError(null);
                }}
                className="w-full font-mono text-sm uppercase outline-none"
              />
            </div>
          </div>
          {gateError && <p className="text-xs font-medium text-red-600">{gateError}</p>}
          <button
            type="submit"
            className="w-full rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Continue to Workspace
          </button>
        </form>
      </div>
    );
  }

  const activeCustomTpl = activeTab.startsWith("custom:")
    ? (ws.customTemplates || []).find((t) => t.id === activeTab.slice(7))
    : undefined;

  return (
    <div className="flex h-screen overflow-hidden bg-slate-100 text-slate-900">
      {/* Collapsible Sidebar */}
      {sidebarOpen && (
        <aside className="flex w-52 shrink-0 flex-col border-r border-slate-200 bg-slate-950 text-slate-300">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
            <button onClick={() => router.push("/")} className="flex items-center gap-2 text-left hover:text-white">
              <GanttChartSquare className="h-4 w-4 text-blue-500" />
              <span className="text-sm font-bold text-white">PlanForge</span>
            </button>
            <button onClick={() => router.push("/")} className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white" title="Home">
              <Home className="h-3.5 w-3.5" />
            </button>
          </div>

          <nav className="flex-1 space-y-3 overflow-y-auto px-2.5 py-3">
            {/* Pinned Dashboard Button */}
            <button
              onClick={() => setActiveTab("files")}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                activeTab === "files"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-blue-400" />
              <span>Dashboard</span>
            </button>

            {/* Dynamic Categories & Visible Templates */}
            {dynamicSidebarGroups.map((group) => (
              <div key={group.label}>
                <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {group.label}
                </div>
                <div className="mt-1 space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = ICON_MAP[item.id];
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => setActiveTab(item.id)}
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition ${
                          active ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        {Icon ? (
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                        ) : item.kind === "pdf" ? (
                          <FileText className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                        ) : item.kind === "doc" ? (
                          <FileText className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                        ) : (
                          <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        )}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <button
              onClick={() => setNewTplOpen(true)}
              className="flex w-full items-center gap-2 rounded-md border border-dashed border-slate-700 px-2 py-1.5 text-xs text-slate-400 hover:border-blue-500 hover:bg-slate-900 hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add / Upload Template
            </button>
          </nav>

          <div className="border-t border-slate-800 px-3 py-2 text-[11px] text-slate-400">
            Signed in as <strong className="text-white">{memberName}</strong>
          </div>
        </aside>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              title="Toggle sidebar"
            >
              {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </button>
            <input
              value={ws.name}
              onChange={(e) =>
                handleUpdate((prev) => ({
                  ...prev,
                  name: e.target.value,
                  charter: { ...prev.charter, projectTitle: e.target.value },
                }))
              }
              className="w-52 rounded border border-transparent px-1.5 py-0.5 text-sm font-bold text-slate-900 outline-none hover:border-slate-200 focus:border-blue-500 sm:w-72"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Live Cloud / Local Sync Indicator */}
            <span
              title={syncStatus.error || (syncStatus.state === "local" ? "Saved locally in browser" : "Synced with Supabase Cloud")}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                syncStatus.state === "error"
                  ? "bg-red-50 text-red-700 border border-red-200"
                  : syncStatus.state === "local"
                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  syncStatus.state === "error"
                    ? "bg-red-500"
                    : syncStatus.state === "local"
                    ? "bg-amber-500"
                    : syncStatus.state === "saving"
                    ? "bg-blue-500 animate-pulse"
                    : "bg-emerald-500"
                }`}
              />
              {syncStatus.state === "error"
                ? "Sync Error"
                : syncStatus.state === "local"
                ? "Local Only"
                : syncStatus.state === "saving"
                ? "Saving..."
                : "Cloud Synced"}
            </span>

            {/* Quick Search (Ctrl+K) */}
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100 md:inline-flex"
              title="Quick jump (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Jump...</span>
              <kbd className="rounded bg-white px-1 text-[10px] font-semibold text-slate-400 border border-slate-200">
                Ctrl+K
              </kbd>
            </button>

            {/* Undo / Redo */}
            <button
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>

            {/* Presence Avatars */}
            <div className="hidden items-center -space-x-1 px-1 sm:flex">
              {presence.slice(0, 4).map((m) => (
                <div
                  key={m.clientId}
                  style={{ backgroundColor: m.color }}
                  className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white"
                  title={m.name}
                >
                  {m.name.slice(0, 2).toUpperCase()}
                </div>
              ))}
            </div>

            <button
              onClick={handleCopyInvite}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs font-semibold text-blue-700 hover:bg-blue-100"
              title={`Copy workspace link (${ws.id})`}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied
                ? "Copied"
                : ws.id.length > 16
                ? `${ws.id.slice(0, 9)}…${ws.id.slice(-5)}`
                : ws.id}
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              title="Project Code & Session Settings"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => setChatOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <MessageCircle className="h-3.5 w-3.5 text-blue-600" />
              {ws.comments.length}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-3">
          {activeTab === "gantt" && <GanttView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "files" && (
            <FilesDashboardView
              ws={ws}
              memberName={memberName}
              onUpdate={handleUpdate}
              onNavigateTab={setActiveTab}
              onOpenNewTemplate={() => setNewTplOpen(true)}
            />
          )}
          {activeTab === "plan" && <ProjectPlanView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "charter" && (
            <CharterView ws={ws} memberName={memberName} onUpdate={handleUpdate} />
          )}
          {activeTab === "wbs" && <WbsRegistryView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "milestones" && <MilestonesView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "cpm" && <CriticalPathView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "stakeholders" && <StakeholderRegistryView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "org" && <OrgChartView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "requirements" && <RequirementRegistryView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "risks" && <RiskRbsView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "resources" && <ResourcePlanningView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "cost" && <CostProcurementView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "quality" && <QualityPlanView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "communication" && <CommunicationPlanView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "bmc" && <BusinessModelCanvasView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "raci" && <RaciMatrixView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "swot" && <SwotView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "changes" && <ChangeLogView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "lessons" && <LessonsLearnedView ws={ws} onUpdate={handleUpdate} />}
          {activeTab === "activity" && <ActivityLogView ws={ws} />}
          {activeCustomTpl &&
            (activeCustomTpl.kind === "pdf" || activeCustomTpl.kind === "doc" ? (
              <DocumentTemplateView
                ws={ws}
                template={activeCustomTpl}
                onUpdate={handleUpdate}
                onDeleteTemplate={(id) => {
                  handleUpdate(
                    (prev) => ({
                      ...prev,
                      customTemplates: (prev.customTemplates || []).filter((t) => t.id !== id),
                    }),
                    `Deleted template "${activeCustomTpl.name}"`
                  );
                  setActiveTab("files");
                }}
              />
            ) : (
              <CustomTemplateView
                ws={ws}
                template={activeCustomTpl}
                onUpdate={handleUpdate}
                onDeleteTemplate={(id) => {
                  handleUpdate(
                    (prev) => ({
                      ...prev,
                      customTemplates: (prev.customTemplates || []).filter((t) => t.id !== id),
                    }),
                    `Deleted custom template "${activeCustomTpl.name}"`
                  );
                  setActiveTab("files");
                }}
              />
            ))}
        </main>
      </div>

      {/* Chat Drawer */}
      {chatOpen && (
        <aside className="flex w-72 shrink-0 flex-col border-l border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2.5 text-xs font-bold">
            <span>Workspace Chat</span>
            <button onClick={() => setChatOpen(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {ws.comments.map((c) => (
              <div key={c.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span className="font-semibold text-slate-700">{c.authorName}</span>
                  <span>{new Date(c.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <p className="mt-1 text-slate-700">{c.body}</p>
              </div>
            ))}
          </div>
          <form onSubmit={handlePostComment} className="flex gap-1.5 border-t border-slate-200 p-2.5">
            <input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Message..."
              className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
            />
            <button type="submit" className="rounded-md bg-blue-600 p-1.5 text-white hover:bg-blue-700">
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </aside>
      )}

      {/* Project Code & Session Settings Modal */}
      {settingsOpen && (
        <div
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Settings className="h-4 w-4 text-blue-600" /> Project Code & Session Settings
              </span>
              <button onClick={() => setSettingsOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="font-semibold text-slate-600">Project Code</label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={ws.id}
                  className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs font-bold text-slate-900 outline-none"
                />
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(ws.id);
                      setCodeCopied(true);
                      setTimeout(() => setCodeCopied(false), 1800);
                    } catch {
                      setCodeCopied(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {codeCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {codeCopied ? "Copied" : "Copy"}
                </button>
              </div>
              <button
                onClick={handleCopyInvite}
                className="w-full rounded-md border border-blue-200 bg-blue-50 py-1.5 font-semibold text-blue-700 hover:bg-blue-100"
              >
                {copied ? "Invite Link Copied!" : "Copy Direct Invite Link"}
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <div className="text-[11px] text-slate-500">
                Signed in as <strong className="text-slate-800">{memberName}</strong>
                {deviceIdTag && <span className="ml-1 font-mono text-[10px]">(Device {deviceIdTag})</span>}
                {sessionExpiresAt && (
                  <div>Device session valid until {new Date(sessionExpiresAt).toLocaleDateString()} (7d)</div>
                )}
              </div>
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-100"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Custom Template Modal */}
      {newTplOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <form
            onSubmit={handleCreateCustomTemplate}
            className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <span className="text-sm font-bold text-slate-900">Add or Upload Template</span>
              <button type="button" onClick={() => setNewTplOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Category Selector for uploaded or created template */}
            <div>
              <label className="font-semibold text-slate-600">Sidebar Category</label>
              <select
                value={newTplCategory}
                onChange={(e) => setNewTplCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 outline-none focus:border-blue-500"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Direct Upload Your Own Template */}
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-blue-200 bg-blue-50/50 px-3 py-3 text-xs font-semibold text-blue-700 transition hover:border-blue-400 hover:bg-blue-50">
              <Upload className="h-4 w-4" />
              Upload Template (.pdf, .docx, .doc, .xlsx, .csv)
              <input
                type="file"
                accept=".pdf,.docx,.doc,.txt,.md,.xlsx,.xls,.csv"
                onChange={handleUploadNewTemplate}
                className="hidden"
              />
            </label>

            <div className="text-center text-[10px] font-semibold uppercase text-slate-400">
              or build a blank sheet
            </div>
            <div>
              <label className="font-semibold text-slate-600">Template Name</label>
              <input
                autoFocus
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                placeholder="e.g. Sprint Backlog, Issue Log..."
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Columns (comma-separated)</label>
              <input
                value={newTplCols}
                onChange={(e) => setNewTplCols(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {CUSTOM_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    setNewTplName(p.name);
                    setNewTplCols(p.cols);
                  }}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                >
                  {p.name}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNewTplOpen(false)} className="rounded-md border border-slate-200 px-3 py-1.5 font-medium text-slate-600">
                Cancel
              </button>
              <button type="submit" className="rounded-md bg-blue-600 px-4 py-1.5 font-semibold text-white hover:bg-blue-700">
                Create Sheet
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Search Palette (Ctrl+K) */}
      {searchOpen && (
        <div
          onClick={() => setSearchOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/40 pt-20 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to template or task..."
                className="w-full text-sm outline-none"
              />
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {searchResults.map((res, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setActiveTab(res.tab);
                    setSearchOpen(false);
                    setSearchQuery("");
                  }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs hover:bg-blue-50"
                >
                  <span className="font-medium text-slate-800">{res.label}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                    {res.type}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
