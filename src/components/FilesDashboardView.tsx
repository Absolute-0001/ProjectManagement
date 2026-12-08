"use client";

import React, { useState } from "react";
import {
  Archive,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FolderPlus,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { TemplatePref, WorkspaceData, WorkspaceFile } from "@/types/project";
import { formatFileSize, uid } from "@/lib/dateUtils";
import { uploadFileToWorkspace } from "@/lib/storage";
import { downloadTextFile, exportToProjectLibreXml, parseProjectLibreFile } from "@/lib/projectLibre";
import {
  SingleSheetKey,
  exportCustomTemplateExcel,
  exportSingleSheetExcel,
  exportWorkspaceToExcel,
  importExcelFile,
} from "@/lib/excelEngine";
import { exportCharterPdf, exportProjectPlanPdf } from "@/lib/pdfEngine";
import { downloadAllWorkspaceFilesZip } from "@/lib/zipBundle";
import { DEFAULT_CATEGORIES } from "@/lib/templates";
import { BUILT_IN_TEMPLATES } from "@/lib/templateCatalog";
import ContextMenu from "./ContextMenu";

interface FilesDashboardViewProps {
  ws: WorkspaceData;
  memberName: string;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData, logAction?: string) => void;
  onNavigateTab: (tab: string) => void;
  onOpenNewTemplate: () => void;
}

const CELL = "border border-slate-200 px-2 py-1.5";
const HEAD = "border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600";

interface DashboardTemplateRow {
  tabId: string;
  isCustom: boolean;
  customId?: string;
  label: string;
  category: string;
  format: string;
  hidden: boolean;
  count: string;
  onDownload: () => void;
}

export default function FilesDashboardView({
  ws,
  memberName,
  onUpdate,
  onNavigateTab,
  onOpenNewTemplate,
}: FilesDashboardViewProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [showHidden, setShowHidden] = useState(true);
  const [ctx, setCtx] = useState<{ x: number; y: number; row: DashboardTemplateRow } | null>(null);

  const categories = ws.categories && ws.categories.length > 0 ? ws.categories : DEFAULT_CATEGORIES;
  const prefs = ws.templatePrefs || {};

  const updatePref = (tabId: string, patch: Partial<TemplatePref>, logAction?: string) => {
    onUpdate(
      (prev) => ({
        ...prev,
        templatePrefs: {
          ...(prev.templatePrefs || {}),
          [tabId]: { ...(prev.templatePrefs?.[tabId] || {}), ...patch },
        },
      }),
      logAction
    );
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategory.trim();
    if (!clean || categories.includes(clean)) return;
    setNewCategory("");
    onUpdate(
      (prev) => ({
        ...prev,
        categories: [...(prev.categories || DEFAULT_CATEGORIES), clean],
      }),
      `Added category "${clean}"`
    );
  };

  const handleDeleteCategory = (cat: string) => {
    if (categories.length <= 1) return;
    const fallback = categories.find((c) => c !== cat) || "Core";
    onUpdate((prev) => {
      const nextPrefs = { ...(prev.templatePrefs || {}) };
      Object.keys(nextPrefs).forEach((k) => {
        if (nextPrefs[k]?.category === cat) nextPrefs[k] = { ...nextPrefs[k], category: fallback };
      });
      const nextCustom = (prev.customTemplates || []).map((ct) =>
        ct.category === cat ? { ...ct, category: fallback } : ct
      );
      return {
        ...prev,
        categories: (prev.categories || DEFAULT_CATEGORIES).filter((c) => c !== cat),
        templatePrefs: nextPrefs,
        customTemplates: nextCustom,
      };
    }, `Removed category "${cat}"`);
  };

  const handleRestoreDefaults = () => {
    onUpdate((prev) => {
      const cleaned: Record<string, TemplatePref> = {};
      Object.entries(prev.templatePrefs || {}).forEach(([k, v]) => {
        cleaned[k] = { ...v, deleted: false, hidden: false };
      });
      return { ...prev, templatePrefs: cleaned };
    }, "Restored hidden & deleted default templates");
    setStatusMsg("All default templates restored and visible.");
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, autoImport: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const uploaded = await uploadFileToWorkspace(ws.id, file, memberName);
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (autoImport && (ext === "pod" || ext === "xml")) {
        const parsed = await parseProjectLibreFile(file);
        onUpdate(
          (prev) => ({
            ...prev,
            tasks: parsed.tasks.length > 0 ? parsed.tasks : prev.tasks,
            dependencies: parsed.dependencies.length > 0 ? parsed.dependencies : prev.dependencies,
            resources: parsed.resources.length > 0 ? parsed.resources : prev.resources,
            assignments: parsed.assignments.length > 0 ? parsed.assignments : prev.assignments,
            files: [uploaded, ...prev.files],
          }),
          `Imported ProjectLibre file "${file.name}"`
        );
        setStatusMsg(`Imported ${parsed.tasks.length} tasks from ${file.name}.`);
      } else if (autoImport && (ext === "xlsx" || ext === "xls")) {
        const imported = await importExcelFile(file);
        onUpdate(
          (prev) => ({
            ...prev,
            tasks: imported.tasks.length > 0 ? [...prev.tasks, ...imported.tasks] : prev.tasks,
            stakeholders: imported.stakeholders.length > 0 ? [...prev.stakeholders, ...imported.stakeholders] : prev.stakeholders,
            requirements: imported.requirements.length > 0 ? [...prev.requirements, ...imported.requirements] : prev.requirements,
            risks: imported.risks.length > 0 ? [...prev.risks, ...imported.risks] : prev.risks,
            resources: imported.resources.length > 0 ? [...prev.resources, ...imported.resources] : prev.resources,
            procurements: imported.procurements.length > 0 ? [...prev.procurements, ...imported.procurements] : prev.procurements,
            files: [uploaded, ...prev.files],
          }),
          `Imported Excel "${file.name}"`
        );
        setStatusMsg(imported.summary);
      } else {
        onUpdate((prev) => ({ ...prev, files: [uploaded, ...prev.files] }), `Uploaded "${file.name}"`);
        setStatusMsg(`Saved "${file.name}" to workspace.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const handleOpenPdfEditor = (f: WorkspaceFile) => {
    const existing = (ws.customTemplates || []).find(
      (t) => t.kind === "pdf" && t.fileName === f.name
    );
    if (existing) {
      onNavigateTab(`custom:${existing.id}`);
      return;
    }
    const newId = uid("tpl");
    onUpdate(
      (prev) => ({
        ...prev,
        customTemplates: [
          ...(prev.customTemplates || []),
          {
            id: newId,
            name: f.name.replace(/\.pdf$/i, ""),
            kind: "pdf",
            category: "Custom Templates",
            columns: [],
            rows: [],
            fileName: f.name,
            fileDataUrl: f.dataUrl,
            pdfAnnotations: [],
            createdBy: memberName,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
      `Opened "${f.name}" in PDF Editor`
    );
    onNavigateTab(`custom:${newId}`);
  };

  const getBuiltInCount = (id: string): string => {
    switch (id) {
      case "gantt": return `${ws.tasks.length} tasks`;
      case "plan": return `${ws.planSections.length} sections`;
      case "charter": return `${14 + (ws.customCharterFields?.length || 0)} fields`;
      case "wbs": return `${ws.tasks.length} rows`;
      case "milestones": return `${ws.tasks.filter((t) => t.isMilestone).length} rows`;
      case "cpm": return `${ws.tasks.filter((t) => !t.isSummary).length} rows`;
      case "requirements": return `${ws.requirements.length} rows`;
      case "bmc": return "9 blocks";
      case "swot": return `${(ws.swot || []).length} rows`;
      case "raci": return `${ws.tasks.length}×${ws.resources.length}`;
      case "stakeholders": return `${ws.stakeholders.length} rows`;
      case "org": return `${ws.orgNodes.length} roles`;
      case "risks": return `${ws.risks.length} rows`;
      case "resources": return `${ws.resources.length} items`;
      case "cost": return `${ws.procurements.length} rows`;
      case "quality": return `${ws.qualityItems.length} rows`;
      case "communication": return `${ws.communications.length} rows`;
      case "changes": return `${(ws.changeRequests || []).length} rows`;
      case "lessons": return `${(ws.lessons || []).length} rows`;
      case "activity": return `${(ws.activityLog || []).length} events`;
      default: return "";
    }
  };

  const getBuiltInDownload = (id: string) => () => {
    if (id === "gantt") {
      downloadTextFile(`${ws.id}_ProjectLibre.xml`, exportToProjectLibreXml(ws));
    } else if (id === "plan") {
      exportProjectPlanPdf(ws);
    } else if (id === "charter") {
      exportCharterPdf(ws);
    } else {
      void exportSingleSheetExcel(ws, id as SingleSheetKey);
    }
  };

  const deletedCount = BUILT_IN_TEMPLATES.filter((b) => prefs[b.id]?.deleted).length;

  const builtInRows: DashboardTemplateRow[] = BUILT_IN_TEMPLATES.filter(
    (b) => !prefs[b.id]?.deleted
  ).map((b) => {
    const p = prefs[b.id] || {};
    return {
      tabId: b.id,
      isCustom: false,
      label: p.label || b.defaultLabel,
      category: p.category || b.defaultCategory,
      format: b.format,
      hidden: Boolean(p.hidden),
      count: getBuiltInCount(b.id),
      onDownload: getBuiltInDownload(b.id),
    };
  });

  const customRows: DashboardTemplateRow[] = (ws.customTemplates || []).map((ct) => {
    const tabId = `custom:${ct.id}`;
    const p = prefs[tabId] || {};
    return {
      tabId,
      isCustom: true,
      customId: ct.id,
      label: p.label || ct.name,
      category: p.category || ct.category || "Custom Templates",
      format: ct.kind === "pdf" ? "PDF" : ct.kind === "doc" ? "DOC" : "XLSX",
      hidden: Boolean(p.hidden),
      count: ct.kind === "pdf" ? "Editable PDF" : ct.kind === "doc" ? "Editable Doc" : `${ct.rows.length} rows`,
      onDownload: () => {
        if (ct.kind === "pdf" && ct.fileDataUrl) {
          const a = document.createElement("a");
          a.href = ct.fileDataUrl;
          a.download = ct.fileName || `${ct.name}.pdf`;
          a.click();
        } else if (ct.kind === "doc") {
          const blob = new Blob([ct.docContent || ""], { type: "application/msword" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${ct.name}.doc`;
          a.click();
          URL.revokeObjectURL(url);
        } else {
          void exportCustomTemplateExcel(ws.id, ct);
        }
      },
    };
  });

  const allTemplateRows = [...builtInRows, ...customRows].filter((r) => showHidden || !r.hidden);

  const handleRenameRow = (row: DashboardTemplateRow, nextLabel: string) => {
    if (row.isCustom && row.customId) {
      onUpdate((prev) => ({
        ...prev,
        customTemplates: (prev.customTemplates || []).map((ct) =>
          ct.id === row.customId ? { ...ct, name: nextLabel } : ct
        ),
        templatePrefs: {
          ...(prev.templatePrefs || {}),
          [row.tabId]: { ...(prev.templatePrefs?.[row.tabId] || {}), label: nextLabel },
        },
      }));
    } else {
      updatePref(row.tabId, { label: nextLabel });
    }
  };

  const handleDeleteRow = (row: DashboardTemplateRow) => {
    if (row.isCustom && row.customId) {
      onUpdate(
        (prev) => ({
          ...prev,
          customTemplates: (prev.customTemplates || []).filter((ct) => ct.id !== row.customId),
        }),
        `Deleted template "${row.label}"`
      );
    } else {
      updatePref(row.tabId, { deleted: true }, `Removed template "${row.label}" from project`);
    }
  };

  return (
    <div className="flex h-full flex-col gap-2.5">
      {/* Top Dashboard Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-900">Dashboard</span>
          <button
            onClick={onOpenNewTemplate}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add / Upload Template
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5 text-blue-600" />
            {busy ? "Importing..." : "Import .pod / .xml / .xlsx"}
            <input type="file" accept=".pod,.xml,.xlsx,.xls" onChange={(e) => handleUpload(e, true)} disabled={busy} className="hidden" />
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" /> Attach File
            <input type="file" onChange={(e) => handleUpload(e, false)} disabled={busy} className="hidden" />
          </label>
          <button
            onClick={() => setShowHidden((v) => !v)}
            className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
          >
            {showHidden ? "Showing Hidden" : "Hidden Filtered"}
          </button>
          {deletedCount > 0 && (
            <button
              onClick={handleRestoreDefaults}
              className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              <RotateCcw className="h-3 w-3" /> Restore ({deletedCount})
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => exportWorkspaceToExcel(ws)}
            className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            Master .xlsx
          </button>
          <button
            onClick={async () => {
              setZipping(true);
              try {
                await downloadAllWorkspaceFilesZip(ws);
                setStatusMsg("Downloaded all workspace files as .zip.");
              } finally {
                setZipping(false);
              }
            }}
            disabled={zipping}
            className="inline-flex items-center gap-1.5 rounded bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Archive className="h-3.5 w-3.5" />
            {zipping ? "Zipping..." : "Download All (.zip)"}
          </button>
        </div>
      </div>

      {/* Category Manager Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
        <span className="font-semibold text-slate-500">Sidebar Categories:</span>
        {categories.map((cat) => (
          <span
            key={cat}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
          >
            {cat}
            {categories.length > 1 && (
              <button
                onClick={() => handleDeleteCategory(cat)}
                className="text-slate-400 hover:text-red-600"
                title={`Remove category "${cat}"`}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}
        <form onSubmit={handleAddCategory} className="ml-auto flex items-center gap-1">
          <input
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="+ New category..."
            className="w-36 rounded border border-slate-200 px-2 py-0.5 text-xs outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <FolderPlus className="h-3 w-3" /> Add
          </button>
        </form>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" /> {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Unified Excel-Style Dashboard Table */}
      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${HEAD} w-9 text-center`}>#</th>
              <th className={HEAD}>Template / File Name (Click to Rename)</th>
              <th className={`${HEAD} w-44`}>Sidebar Category</th>
              <th className={`${HEAD} w-16 text-center`}>Format</th>
              <th className={`${HEAD} w-24`}>Details</th>
              <th className={`${HEAD} w-24 text-center`}>Sidebar</th>
              <th className={`${HEAD} w-40 text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {/* Templates (Built-in + Custom/Uploaded) */}
            {allTemplateRows.map((row, idx) => (
              <tr
                key={row.tabId}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setCtx({ x: e.clientX, y: e.clientY, row });
                }}
                className={`hover:bg-blue-50/30 ${row.hidden ? "bg-slate-50/80 opacity-60" : ""}`}
              >
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>
                  {idx + 1}
                </td>
                <td className={CELL}>
                  <input
                    value={row.label}
                    onChange={(e) => handleRenameRow(row, e.target.value)}
                    className="w-full bg-transparent text-xs font-medium text-slate-800 outline-none focus:rounded focus:bg-white focus:px-1 focus:ring-1 focus:ring-blue-400"
                  />
                </td>
                <td className={CELL}>
                  <select
                    value={row.category}
                    onChange={(e) =>
                      updatePref(row.tabId, { category: e.target.value }, `Moved "${row.label}" to ${e.target.value}`)
                    }
                    className="w-full bg-transparent text-xs text-slate-700 outline-none focus:bg-white"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={`${CELL} text-center`}>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      row.format === "PDF"
                        ? "bg-rose-100 text-rose-700"
                        : row.format === "XLSX"
                        ? "bg-emerald-100 text-emerald-700"
                        : row.format === "DOC"
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-blue-100 text-blue-700"
                    }`}
                  >
                    {row.format}
                  </span>
                </td>
                <td className={`${CELL} font-mono text-slate-500`}>{row.count}</td>
                <td className={`${CELL} text-center`}>
                  <button
                    onClick={() =>
                      updatePref(
                        row.tabId,
                        { hidden: !row.hidden },
                        row.hidden ? `Unhid "${row.label}"` : `Hid "${row.label}" from sidebar`
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                      row.hidden
                        ? "bg-slate-200 text-slate-600 hover:bg-slate-300"
                        : "bg-blue-50 text-blue-700 hover:bg-blue-100"
                    }`}
                    title={row.hidden ? "Show on sidebar" : "Hide from sidebar"}
                  >
                    {row.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {row.hidden ? "Hidden" : "Visible"}
                  </button>
                </td>
                <td className={`${CELL} text-right`}>
                  <div className="inline-flex items-center gap-2.5">
                    <button onClick={() => onNavigateTab(row.tabId)} className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-600">
                      <Edit3 className="h-3 w-3" /> Open
                    </button>
                    <button onClick={row.onDownload} className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline">
                      <Download className="h-3 w-3" /> Save
                    </button>
                    <button
                      onClick={() => handleDeleteRow(row)}
                      className="text-slate-300 hover:text-red-600"
                      title="Delete from workspace"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {/* Uploaded Reference Files */}
            {ws.files.map((f, idx) => (
              <tr key={f.id} className="bg-blue-50/15 hover:bg-blue-50/40">
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>
                  {allTemplateRows.length + idx + 1}
                </td>
                <td className={`${CELL} font-semibold text-slate-800`}>{f.name}</td>
                <td className={`${CELL} text-slate-400`}>Uploaded ({f.uploadedBy})</td>
                <td className={`${CELL} text-center`}>
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                    {f.name.split(".").pop() || "FILE"}
                  </span>
                </td>
                <td className={`${CELL} font-mono text-slate-500`}>{formatFileSize(f.sizeBytes)}</td>
                <td className={`${CELL} text-center text-[11px] text-slate-400`}>File</td>
                <td className={`${CELL} text-right`}>
                  <div className="inline-flex items-center gap-2">
                    {f.name.toLowerCase().endsWith(".pdf") && f.dataUrl && (
                      <button onClick={() => handleOpenPdfEditor(f)} className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline">
                        <Edit3 className="h-3 w-3" /> Edit PDF
                      </button>
                    )}
                    {f.dataUrl && (
                      <a href={f.dataUrl} download={f.name} className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline">
                        <Download className="h-3 w-3" /> Save
                      </a>
                    )}
                    <button
                      onClick={() =>
                        onUpdate((prev) => ({ ...prev, files: prev.files.filter((x) => x.id !== f.id) }), `Removed file "${f.name}"`)
                      }
                      className="text-slate-300 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {ctx && (
        <ContextMenu
          x={ctx.x}
          y={ctx.y}
          onClose={() => setCtx(null)}
          items={[
            { label: "Open / Edit", onClick: () => onNavigateTab(ctx.row.tabId) },
            { label: `Download (${ctx.row.format})`, onClick: () => ctx.row.onDownload() },
            {
              label: ctx.row.hidden ? "Show on Sidebar" : "Hide from Sidebar",
              divider: true,
              onClick: () => updatePref(ctx.row.tabId, { hidden: !ctx.row.hidden }),
            },
            {
              label: "Delete Template",
              danger: true,
              divider: true,
              onClick: () => handleDeleteRow(ctx.row),
            },
          ]}
        />
      )}
    </div>
  );
}
