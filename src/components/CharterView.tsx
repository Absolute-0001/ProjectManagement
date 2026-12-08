"use client";

import React, { useState } from "react";
import { Download, FileSpreadsheet, Paperclip, Plus, Trash2, Upload } from "lucide-react";
import { ProjectCharter, WorkspaceData } from "@/types/project";
import { exportCharterPdf } from "@/lib/pdfEngine";
import { exportSingleSheetExcel, parseUploadedTemplateFile } from "@/lib/excelEngine";
import { uploadFileToWorkspace } from "@/lib/storage";
import { uid } from "@/lib/dateUtils";

interface CharterViewProps {
  ws: WorkspaceData;
  memberName?: string;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData, logAction?: string) => void;
}

const DEFAULT_FIELDS: { key: keyof ProjectCharter; label: string; multiline?: boolean; type?: string }[] = [
  { key: "projectTitle", label: "Project Title" },
  { key: "sponsor", label: "Executive Sponsor" },
  { key: "projectManager", label: "Project Manager" },
  { key: "preparedDate", label: "Prepared Date", type: "date" },
  { key: "businessCase", label: "Business Case", multiline: true },
  { key: "objectives", label: "Objectives", multiline: true },
  { key: "scopeIn", label: "In-Scope Deliverables", multiline: true },
  { key: "scopeOut", label: "Out-of-Scope", multiline: true },
  { key: "constraints", label: "Constraints", multiline: true },
  { key: "assumptions", label: "Assumptions", multiline: true },
  { key: "budgetSummary", label: "Budget Summary" },
  { key: "successCriteria", label: "Success Criteria" },
  { key: "approvedBy", label: "Approved By" },
  { key: "approvedDate", label: "Approval Date", type: "date" },
];

export default function CharterView({ ws, memberName = "Member", onUpdate }: CharterViewProps) {
  const c = ws.charter;
  const customFields = ws.customCharterFields || [];
  const [busy, setBusy] = useState(false);

  const updateField = (key: keyof ProjectCharter, value: string) => {
    onUpdate((prev) => ({ ...prev, charter: { ...prev.charter, [key]: value } }));
  };

  const handleAddCustomField = () => {
    onUpdate(
      (prev) => ({
        ...prev,
        customCharterFields: [
          ...(prev.customCharterFields || []),
          { id: uid("cf"), label: "Custom Field", value: "" },
        ],
      }),
      "Added custom Charter field"
    );
  };

  const handleUploadCharter = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const uploaded = await uploadFileToWorkspace(ws.id, file, memberName);
      const ext = file.name.split(".").pop()?.toLowerCase() || "";

      if (ext === "xlsx" || ext === "xls" || ext === "csv") {
        const sheets = await parseUploadedTemplateFile(file);
        const first = sheets[0];
        const parsedFields: { id: string; label: string; value: string }[] = [];
        if (first) {
          const [colA, colB] = first.columns;
          first.rows.forEach((row) => {
            const label = colA ? row[colA] : "";
            const value = colB
              ? row[colB]
              : first.columns
                  .slice(1)
                  .map((k) => row[k])
                  .filter(Boolean)
                  .join(" | ");
            if (label || value) {
              parsedFields.push({ id: uid("cf"), label: label || "Field", value: value || "" });
            }
          });
        }
        onUpdate(
          (prev) => ({
            ...prev,
            customCharterFields: [...(prev.customCharterFields || []), ...parsedFields],
            charterAttachment: uploaded,
            files: [uploaded, ...prev.files],
          }),
          `Uploaded Charter template "${file.name}" (${parsedFields.length} fields imported)`
        );
      } else {
        onUpdate(
          (prev) => ({
            ...prev,
            charterAttachment: uploaded,
            files: [uploaded, ...prev.files],
          }),
          `Attached Charter file "${file.name}"`
        );
      }
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Project Charter</span>
          <button
            onClick={handleAddCustomField}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Field
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5 text-blue-600" />
            {busy ? "Uploading..." : "Upload Own Charter (.xlsx/.csv/.pdf/.docx)"}
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.pdf,.doc,.docx"
              onChange={handleUploadCharter}
              disabled={busy}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => exportSingleSheetExcel(ws, "charter")}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
          </button>
          <button
            onClick={() => exportCharterPdf(ws)}
            className="inline-flex items-center gap-1.5 rounded bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </button>
        </div>
      </div>

      {/* Attached Custom Charter File Banner (if uploaded) */}
      {ws.charterAttachment && (
        <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <Paperclip className="h-3.5 w-3.5 text-blue-600" />
            <span className="font-semibold text-slate-800">
              Uploaded Charter: {ws.charterAttachment.name}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {ws.charterAttachment.dataUrl && (
              <a
                href={ws.charterAttachment.dataUrl}
                download={ws.charterAttachment.name}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-blue-700 hover:underline"
              >
                Download / View
              </a>
            )}
            <button
              onClick={() =>
                onUpdate((prev) => ({ ...prev, charterAttachment: undefined }), "Removed Charter attachment")
              }
              className="text-slate-400 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="w-9 border border-slate-200 bg-slate-100 px-2 py-1.5 text-center text-[11px] font-semibold text-slate-600">#</th>
              <th className="w-56 border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600">Charter Field</th>
              <th className="border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600">Details</th>
              <th className="w-9 border border-slate-200 bg-slate-100" />
            </tr>
          </thead>
          <tbody>
            {DEFAULT_FIELDS.map((f, i) => (
              <tr key={f.key} className="hover:bg-blue-50/30">
                <td className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono text-[11px] text-slate-400">
                  {i + 1}
                </td>
                <td className="border border-slate-200 bg-slate-50/50 px-2 py-1.5 font-semibold text-slate-700">
                  {f.label}
                </td>
                <td className="border border-slate-200 px-2 py-1">
                  {f.multiline ? (
                    <textarea
                      rows={2}
                      value={c[f.key]}
                      onChange={(e) => updateField(f.key, e.target.value)}
                      className="w-full resize-none bg-transparent text-xs outline-none focus:bg-blue-50/60"
                    />
                  ) : (
                    <input
                      type={f.type || "text"}
                      value={c[f.key]}
                      onChange={(e) => updateField(f.key, e.target.value)}
                      className="w-full bg-transparent text-xs outline-none focus:bg-blue-50/60"
                    />
                  )}
                </td>
                <td className="border border-slate-200" />
              </tr>
            ))}

            {/* User-Added / Imported Custom Charter Fields */}
            {customFields.map((cf, idx) => (
              <tr key={cf.id} className="bg-blue-50/15 hover:bg-blue-50/40">
                <td className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono text-[11px] text-slate-400">
                  {DEFAULT_FIELDS.length + idx + 1}
                </td>
                <td className="border border-slate-200 bg-slate-50/50 px-2 py-1">
                  <input
                    value={cf.label}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        customCharterFields: (prev.customCharterFields || []).map((x) =>
                          x.id === cf.id ? { ...x, label: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-full bg-transparent text-xs font-semibold text-blue-800 outline-none focus:bg-white focus:px-1"
                  />
                </td>
                <td className="border border-slate-200 px-2 py-1">
                  <textarea
                    rows={2}
                    value={cf.value}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        customCharterFields: (prev.customCharterFields || []).map((x) =>
                          x.id === cf.id ? { ...x, value: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-full resize-none bg-transparent text-xs outline-none focus:bg-white focus:px-1"
                  />
                </td>
                <td className="border border-slate-200 text-center">
                  <button
                    onClick={() =>
                      onUpdate(
                        (prev) => ({
                          ...prev,
                          customCharterFields: (prev.customCharterFields || []).filter((x) => x.id !== cf.id),
                        }),
                        `Removed Charter field "${cf.label}"`
                      )
                    }
                    className="text-slate-300 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
