"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FileSpreadsheet,
  GanttChartSquare,
  KeyRound,
  Layers,
  Network,
  Plus,
  ShieldCheck,
  Upload,
  User,
} from "lucide-react";
import {
  createWorkspaceFromTemplate,
  normalizeWorkspace,
} from "@/lib/templates";
import {
  saveWorkspace,
  saveWorkspaceSession,
  setDisplayName,
  uploadFileToWorkspace,
} from "@/lib/storage";
import { parseProjectLibreFile } from "@/lib/projectLibre";
import { importExcelFile } from "@/lib/excelEngine";

export default function HomePage() {
  const router = useRouter();
  const [memberName, setMemberName] = useState("");
  const [joinId, setJoinId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("planforge_display_name");
    if (saved && !saved.startsWith("Member-")) setMemberName(saved);
    localStorage.removeItem("planforge_recent_workspaces");
  }, []);

  const ensureName = (): string | null => {
    const clean = memberName.trim();
    if (!clean) {
      setErrorMsg("Please enter your name first to identify your changes in the workspace log.");
      return null;
    }
    setDisplayName(clean);
    return clean;
  };

  const enterWorkspace = async (id: string, user: string) => {
    await saveWorkspaceSession(id, user);
    router.push(`/w/${encodeURIComponent(id)}`);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const user = ensureName();
    if (!user) return;
    const cleaned = joinId.trim().toUpperCase();
    if (!cleaned) {
      setErrorMsg("Please enter a Project Code.");
      return;
    }
    await enterWorkspace(cleaned, user);
  };

  const handleCreateBlank = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const user = ensureName();
    if (!user) return;
    setBusy(true);
    try {
      const ws = normalizeWorkspace(
        createWorkspaceFromTemplate("blank", projectName || undefined)
      );
      ws.activityLog = [
        {
          id: `log_${Date.now()}`,
          user,
          template: "Workspace",
          action: `Created project "${ws.name}" (${ws.id})`,
          timestamp: new Date().toISOString(),
        },
      ];
      await saveWorkspace(ws);
      await enterWorkspace(ws.id, user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create workspace.");
      setBusy(false);
    }
  };

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const user = ensureName();
    if (!user) {
      e.target.value = "";
      return;
    }
    setBusy(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const ws = normalizeWorkspace(
        createWorkspaceFromTemplate("blank", file.name.replace(/\.[^.]+$/, ""))
      );

      if (ext === "pod" || ext === "xml") {
        const parsed = await parseProjectLibreFile(file);
        ws.name = parsed.projectTitle || ws.name;
        ws.charter.projectTitle = ws.name;
        if (parsed.tasks.length > 0) ws.tasks = parsed.tasks;
        ws.dependencies = parsed.dependencies;
        ws.resources = parsed.resources;
        ws.assignments = parsed.assignments;
      } else if (ext === "xlsx" || ext === "xls") {
        const imported = await importExcelFile(file);
        if (imported.tasks.length > 0) ws.tasks = imported.tasks;
        if (imported.stakeholders.length > 0) ws.stakeholders = imported.stakeholders;
        if (imported.requirements.length > 0) ws.requirements = imported.requirements;
        if (imported.risks.length > 0) ws.risks = imported.risks;
        if (imported.resources.length > 0) ws.resources = imported.resources;
        if (imported.procurements.length > 0) ws.procurements = imported.procurements;
      } else {
        throw new Error("Upload a ProjectLibre (.pod / .xml) or Excel (.xlsx) file.");
      }

      const uploaded = await uploadFileToWorkspace(ws.id, file, user);
      ws.files.push(uploaded);
      ws.activityLog = [
        {
          id: `log_${Date.now()}`,
          user,
          template: "Workspace",
          action: `Created workspace from uploaded file "${file.name}"`,
          timestamp: new Date().toISOString(),
        },
      ];
      await saveWorkspace(ws);
      await enterWorkspace(ws.id, user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not parse uploaded file.");
      setBusy(false);
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <GanttChartSquare className="h-5 w-5 text-blue-600" />
            <span>PlanForge PM</span>
          </div>
          <span className="text-xs text-slate-500">Private Workspace Access • Name + Project Code</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-10 px-6 py-10">
        {/* Marketing Hero */}
        <section className="max-w-3xl space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            Gantt-First Collaborative Project Management
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Plan, Schedule, and Collaborate — Without Account Friction.
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
            Bring your desktop <strong>ProjectLibre</strong> and <strong>Excel</strong> schedules
            online in seconds. Share a private, unguessable Project Code with your team to edit
            Gantt timelines, visualize Critical Path card networks, customize PMBOK &amp; Business
            Model Canvas templates, and export everything as PDF, Word, Excel, or a single ZIP.
          </p>
        </section>

        {/* Workspace Login (Name + Project Code) & Direct Upload */}
        <div className="grid gap-6 md:grid-cols-12">
          <form
            onSubmit={handleJoin}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs md:col-span-7"
          >
            <h2 className="text-base font-bold text-slate-900">Enter an Existing Workspace</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Your Name *</label>
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 focus-within:border-blue-500">
                  <User className="h-4 w-4 text-slate-400" />
                  <input
                    value={memberName}
                    onChange={(e) => {
                      setMemberName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="e.g. Alex Rivera"
                    className="w-full text-sm outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Project Code *</label>
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 focus-within:border-blue-500">
                  <KeyRound className="h-4 w-4 text-slate-400" />
                  <input
                    value={joinId}
                    onChange={(e) => {
                      setJoinId(e.target.value.toUpperCase());
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="PRJ-XXXXX-XXXXX-XXXXX-XXXXX"
                    className="w-full font-mono text-xs uppercase outline-none placeholder:font-sans placeholder:normal-case"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Enter Workspace <ArrowRight className="h-4 w-4" />
            </button>

            {errorMsg && (
              <p className="rounded-md bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {errorMsg}
              </p>
            )}
          </form>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-6 text-center transition hover:border-blue-500 md:col-span-5">
            <Upload className="h-6 w-6 text-blue-600" />
            <span className="mt-2 text-sm font-semibold text-slate-900">
              {busy ? "Importing..." : "Upload ProjectLibre or Excel"}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              Start directly from .pod, .xml, or .xlsx
            </span>
            <input
              type="file"
              accept=".pod,.xml,.xlsx,.xls"
              onChange={handleDirectUpload}
              disabled={busy}
              className="hidden"
            />
          </label>
        </div>

        {/* Create Blank Workspace Only */}
        <form
          onSubmit={handleCreateBlank}
          className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900">Create a New Blank Workspace</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Starts with a clean slate and generates a private random Project Code automatically.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Project name (optional)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500 sm:w-56"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {busy ? "Creating..." : "Create Blank Workspace"}
            </button>
          </div>
        </form>

        {/* Marketing Value Pillars */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <GanttChartSquare className="h-5 w-5 text-blue-600" />
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">Spreadsheet + Gantt Sync</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Type directly into WBS rows, drag tasks across phases with auto-numbering, and watch
              timelines and Critical Path update live.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <Network className="h-5 w-5 text-indigo-600" />
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">Card Network &amp; CPM</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Switch to the interactive Card Graph Canvas to trace task dependencies, isolate the
              Critical Path, and export charts to PDF or Word.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">Excel, ProjectLibre &amp; PDF</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Import `.pod`, `.xml`, `.xlsx`, `.docx`, or `.pdf` templates, edit PDFs directly in
              the browser, and download everything as a ZIP.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <ShieldCheck className="h-5 w-5 text-slate-700" />
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">Private &amp; Audit-Logged</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Protected by random Project Codes, 7-day persistent device sessions, and a full
              activity log showing who changed which template.
            </p>
          </div>
        </section>

        {/* Subtle Footer */}
        <footer className="flex items-center justify-between border-t border-slate-200 pt-5 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5" /> PlanForge PM — Collaborative Project Management
          </span>
          <span>Cloud-synced • Real-time • Export-ready</span>
        </footer>
      </main>
    </div>
  );
}
