"use client";

import React from "react";
import { Download, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { WorkspaceData } from "@/types/project";
import { uid } from "@/lib/dateUtils";
import { exportProjectPlanPdf } from "@/lib/pdfEngine";
import { exportSingleSheetExcel } from "@/lib/excelEngine";

interface ProjectPlanViewProps {
  ws: WorkspaceData;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}

export default function ProjectPlanView({ ws, onUpdate }: ProjectPlanViewProps) {
  const handleAdd = () => {
    onUpdate((prev) => ({
      ...prev,
      planSections: [
        ...prev.planSections,
        {
          id: uid("sec"),
          key: `custom_${Date.now()}`,
          title: `${prev.planSections.length + 1}. New Section`,
          content: "",
          includeInPdf: true,
          order: prev.planSections.length + 1,
        },
      ],
    }));
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Master Project Plan</span>
          <button
            onClick={handleAdd}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Section
          </button>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => exportSingleSheetExcel(ws, "plan")}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
          </button>
          <button
            onClick={() => exportProjectPlanPdf(ws)}
            className="inline-flex items-center gap-1.5 rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Download className="h-3.5 w-3.5" /> Export Full PDF
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="w-9 border border-slate-200 bg-slate-100 px-2 py-1.5 text-center text-[11px] font-semibold text-slate-600">#</th>
              <th className="w-64 border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600">Section Title</th>
              <th className="border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600">Plan Content</th>
              <th className="w-16 border border-slate-200 bg-slate-100 px-2 py-1.5 text-center text-[11px] font-semibold text-slate-600">PDF</th>
              <th className="w-9 border border-slate-200 bg-slate-100 px-2 py-1.5" />
            </tr>
          </thead>
          <tbody>
            {ws.planSections.map((sec, i) => (
              <tr key={sec.id} className="hover:bg-blue-50/30">
                <td className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono text-[11px] text-slate-400">
                  {i + 1}
                </td>
                <td className="border border-slate-200 px-2 py-1 align-top">
                  <input
                    value={sec.title}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        planSections: prev.planSections.map((s) =>
                          s.id === sec.id ? { ...s, title: e.target.value } : s
                        ),
                      }))
                    }
                    className="w-full bg-transparent text-xs font-semibold outline-none focus:bg-blue-50/60"
                  />
                </td>
                <td className="border border-slate-200 px-2 py-1">
                  <textarea
                    rows={3}
                    value={sec.content}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        planSections: prev.planSections.map((s) =>
                          s.id === sec.id ? { ...s, content: e.target.value } : s
                        ),
                      }))
                    }
                    className="w-full resize-none bg-transparent text-xs outline-none focus:bg-blue-50/60"
                  />
                </td>
                <td className="border border-slate-200 px-2 py-1 text-center">
                  <input
                    type="checkbox"
                    checked={sec.includeInPdf}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        planSections: prev.planSections.map((s) =>
                          s.id === sec.id ? { ...s, includeInPdf: e.target.checked } : s
                        ),
                      }))
                    }
                    className="accent-blue-600"
                  />
                </td>
                <td className="border border-slate-200 px-2 py-1 text-center">
                  <button
                    onClick={() =>
                      onUpdate((prev) => ({
                        ...prev,
                        planSections: prev.planSections.filter((s) => s.id !== sec.id),
                      }))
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
