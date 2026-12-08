"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, GanttChartSquare, KeyRound, Plus, Upload, User } from "lucide-react";
import {
  STARTER_TEMPLATES,
  TemplateKey,
  createWorkspaceFromTemplate,
  normalizeWorkspace,
} from "@/lib/templates";
import {
  RecentWorkspaceSummary,
  getRecentWorkspaces,
  saveWorkspace,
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
  const [recent, setRecent] = useState<RecentWorkspaceSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("planforge_display_name");
    if (saved && !saved.startsWith("Member-")) setMemberName(saved);
    setRecent(getRecentWorkspaces());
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

  const enterWorkspace = (id: string) => {
    sessionStorage.setItem(`planforge_auth_${id}`, "1");
    router.push(`/w/${encodeURIComponent(id)}`);
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!ensureName()) return;
    const cleaned = joinId.trim().toUpperCase();
    if (!cleaned) {
      setErrorMsg("Please enter a Project Code (e.g. PRJ-7X9K-2M4Q).");
      return;
    }
    enterWorkspace(cleaned);
  };

  const handleCreateTemplate = async (template: TemplateKey) => {
    setErrorMsg(null);
    const user = ensureName();
    if (!user) return;
    setBusy(true);
    try {
      const ws = normalizeWorkspace(
        createWorkspaceFromTemplate(template, projectName || undefined)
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
      enterWorkspace(ws.id);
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
          template: "Files",
          action: `Created workspace from uploaded file "${file.name}"`,
          timestamp: new Date().toISOString(),
        },
      ];
      await saveWorkspace(ws);
      enterWorkspace(ws.id);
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
          <span className="text-xs text-slate-500">Enter Name + Project Code to Collaborate</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-6 py-10">
        {/* Login Card (Name + Project Code) & Direct Upload */}
        <div className="grid gap-6 md:grid-cols-12">
          <form
            onSubmit={handleJoin}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs md:col-span-7"
          >
            <h1 className="text-xl font-bold text-slate-900">Workspace Login</h1>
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
                    placeholder="PRJ-7X9K-2M4Q"
                    className="w-full font-mono text-sm uppercase outline-none placeholder:font-sans placeholder:normal-case"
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
            <span className="mt-1 text-xs text-slate-500">.pod • .xml • .xlsx</span>
            <input
              type="file"
              accept=".pod,.xml,.xlsx,.xls"
              onChange={handleDirectUpload}
              disabled={busy}
              className="hidden"
            />
          </label>
        </div>

        {/* Create New Workspace */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-bold text-slate-800">Or Create a New Project</h2>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Optional project name..."
              className="w-56 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STARTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.key}
                disabled={busy}
                onClick={() => handleCreateTemplate(tpl.key)}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-blue-500"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{tpl.title}</div>
                  <p className="mt-1 text-xs text-slate-500">{tpl.subtitle}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                  <Plus className="h-3.5 w-3.5" /> Create
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Recent Workspaces */}
        {recent.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-bold text-slate-800">Recent Workspaces</h2>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {recent.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    if (ensureName()) enterWorkspace(r.id);
                    else setJoinId(r.id);
                  }}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:border-blue-500"
                >
                  <div className="truncate pr-2">
                    <div className="truncate text-xs font-semibold text-slate-900">{r.name}</div>
                    <div className="font-mono text-[11px] text-blue-600">{r.id}</div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
