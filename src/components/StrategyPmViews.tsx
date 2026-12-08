"use client";

import React, { useState } from "react";
import { Download, FileSpreadsheet, Plus, Trash2, Upload, X } from "lucide-react";
import {
  BusinessModelCanvas,
  ChangeRequest,
  CustomTemplate,
  LessonItem,
  RaciRole,
  SwotItem,
  WorkspaceData,
} from "@/types/project";
import { todayStr, uid } from "@/lib/dateUtils";
import { defaultBmc } from "@/lib/templates";
import { exportCustomTemplateExcel, exportSingleSheetExcel, parseUploadedTemplateFile } from "@/lib/excelEngine";
import { exportChartToDoc, exportChartToPdf } from "@/lib/chartExport";
import ContextMenu from "./ContextMenu";

interface ViewProps {
  ws: WorkspaceData;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData, logAction?: string) => void;
}

const CELL = "border border-slate-200 px-2 py-1";
const HEAD = "border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600";
const INPUT = "w-full bg-transparent text-xs outline-none focus:bg-blue-50/70";

/* ==================== BUSINESS MODEL CANVAS ==================== */
const BMC_BLOCKS: { key: keyof BusinessModelCanvas; label: string; colSpan?: string }[] = [
  { key: "keyPartners", label: "Key Partners" },
  { key: "keyActivities", label: "Key Activities" },
  { key: "valuePropositions", label: "Value Propositions" },
  { key: "customerRelationships", label: "Customer Relationships" },
  { key: "customerSegments", label: "Customer Segments" },
  { key: "keyResources", label: "Key Resources" },
  { key: "channels", label: "Channels" },
  { key: "costStructure", label: "Cost Structure" },
  { key: "revenueStreams", label: "Revenue Streams" },
];

export function BusinessModelCanvasView({ ws, onUpdate }: ViewProps) {
  const [mode, setMode] = useState<"canvas" | "sheet">("canvas");
  const bmc = ws.bmc || defaultBmc();

  const updateBlock = (key: keyof BusinessModelCanvas, val: string) => {
    onUpdate(
      (prev) => ({ ...prev, bmc: { ...(prev.bmc || defaultBmc()), [key]: val } }),
      `Updated BMC: ${key}`
    );
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Business Model Canvas</span>
          <div className="inline-flex rounded border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button onClick={() => setMode("canvas")} className={`rounded px-2 py-0.5 ${mode === "canvas" ? "bg-white font-semibold shadow-2xs" : "text-slate-500"}`}>
              Canvas
            </button>
            <button onClick={() => setMode("sheet")} className={`rounded px-2 py-0.5 ${mode === "sheet" ? "bg-white font-semibold shadow-2xs" : "text-slate-500"}`}>
              Sheet
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              exportChartToPdf({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: "Business Model Canvas",
                container: null,
                tableHeaders: ["Building Block", "Details"],
                tableRows: BMC_BLOCKS.map((b) => [b.label, bmc[b.key]]),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            onClick={() =>
              exportChartToDoc({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: "Business Model Canvas",
                container: null,
                tableHeaders: ["Building Block", "Details"],
                tableRows: BMC_BLOCKS.map((b) => [b.label, bmc[b.key]]),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Download className="h-3.5 w-3.5" /> .doc
          </button>
          <button
            onClick={() => exportSingleSheetExcel(ws, "bmc")}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> .xlsx
          </button>
        </div>
      </div>

      {mode === "sheet" ? (
        <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${HEAD} w-9 text-center`}>#</th>
                <th className={`${HEAD} w-48`}>Building Block</th>
                <th className={HEAD}>Details</th>
              </tr>
            </thead>
            <tbody>
              {BMC_BLOCKS.map((b, i) => (
                <tr key={b.key} className="hover:bg-blue-50/30">
                  <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                  <td className={`${CELL} bg-slate-50/40 font-semibold text-slate-700`}>{b.label}</td>
                  <td className={CELL}>
                    <textarea rows={2} value={bmc[b.key]} onChange={(e) => updateBlock(b.key, e.target.value)} className={`${INPUT} resize-none`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-1 gap-2 overflow-auto md:grid-cols-10">
          {/* Classic 5-column top (each 2 cols) + 2-column bottom (each 5 cols) */}
          <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-2.5 md:col-span-2 md:row-span-2">
            <div className="text-[11px] font-bold uppercase text-blue-700">Key Partners</div>
            <textarea value={bmc.keyPartners} onChange={(e) => updateBlock("keyPartners", e.target.value)} className="mt-1.5 flex-1 resize-none text-xs outline-none" />
          </div>

          <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-2.5 md:col-span-2">
            <div className="text-[11px] font-bold uppercase text-blue-700">Key Activities</div>
            <textarea value={bmc.keyActivities} onChange={(e) => updateBlock("keyActivities", e.target.value)} className="mt-1.5 flex-1 resize-none text-xs outline-none" />
          </div>

          <div className="flex flex-col rounded-lg border border-indigo-200 bg-indigo-50/30 p-2.5 md:col-span-2 md:row-span-2">
            <div className="text-[11px] font-bold uppercase text-indigo-700">Value Propositions</div>
            <textarea value={bmc.valuePropositions} onChange={(e) => updateBlock("valuePropositions", e.target.value)} className="mt-1.5 flex-1 resize-none bg-transparent text-xs outline-none" />
          </div>

          <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-2.5 md:col-span-2">
            <div className="text-[11px] font-bold uppercase text-teal-700">Customer Relationships</div>
            <textarea value={bmc.customerRelationships} onChange={(e) => updateBlock("customerRelationships", e.target.value)} className="mt-1.5 flex-1 resize-none text-xs outline-none" />
          </div>

          <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-2.5 md:col-span-2 md:row-span-2">
            <div className="text-[11px] font-bold uppercase text-teal-700">Customer Segments</div>
            <textarea value={bmc.customerSegments} onChange={(e) => updateBlock("customerSegments", e.target.value)} className="mt-1.5 flex-1 resize-none text-xs outline-none" />
          </div>

          <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-2.5 md:col-span-2">
            <div className="text-[11px] font-bold uppercase text-blue-700">Key Resources</div>
            <textarea value={bmc.keyResources} onChange={(e) => updateBlock("keyResources", e.target.value)} className="mt-1.5 flex-1 resize-none text-xs outline-none" />
          </div>

          <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-2.5 md:col-span-2">
            <div className="text-[11px] font-bold uppercase text-teal-700">Channels</div>
            <textarea value={bmc.channels} onChange={(e) => updateBlock("channels", e.target.value)} className="mt-1.5 flex-1 resize-none text-xs outline-none" />
          </div>

          <div className="flex flex-col rounded-lg border border-rose-200 bg-rose-50/20 p-2.5 md:col-span-5">
            <div className="text-[11px] font-bold uppercase text-rose-700">Cost Structure</div>
            <textarea rows={3} value={bmc.costStructure} onChange={(e) => updateBlock("costStructure", e.target.value)} className="mt-1.5 flex-1 resize-none bg-transparent text-xs outline-none" />
          </div>

          <div className="flex flex-col rounded-lg border border-emerald-200 bg-emerald-50/20 p-2.5 md:col-span-5">
            <div className="text-[11px] font-bold uppercase text-emerald-700">Revenue Streams</div>
            <textarea rows={3} value={bmc.revenueStreams} onChange={(e) => updateBlock("revenueStreams", e.target.value)} className="mt-1.5 flex-1 resize-none bg-transparent text-xs outline-none" />
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== RACI MATRIX ==================== */
const RACI_CYCLE: RaciRole[] = ["", "R", "A", "C", "I"];
const RACI_BADGE: Record<RaciRole, string> = {
  "": "text-slate-300",
  R: "bg-blue-100 text-blue-800 font-bold",
  A: "bg-rose-100 text-rose-800 font-bold",
  C: "bg-amber-100 text-amber-800 font-bold",
  I: "bg-emerald-100 text-emerald-800 font-bold",
};

export function RaciMatrixView({ ws, onUpdate }: ViewProps) {
  const cycleCell = (taskId: string, resourceId: string) => {
    const curr = ws.raci?.[taskId]?.[resourceId] || "";
    const next = RACI_CYCLE[(RACI_CYCLE.indexOf(curr) + 1) % RACI_CYCLE.length];
    onUpdate(
      (prev) => ({
        ...prev,
        raci: {
          ...(prev.raci || {}),
          [taskId]: { ...(prev.raci?.[taskId] || {}), [resourceId]: next },
        },
      }),
      `Set RACI role to "${next || "None"}"`
    );
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-bold text-slate-800">RACI Matrix</span>
          <span className="text-[11px] text-slate-500">Click any cell to cycle R / A / C / I</span>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "raci")}
          className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
        </button>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${HEAD} w-14`}>WBS</th>
              <th className={HEAD}>Task / Deliverable</th>
              {ws.resources.map((r) => (
                <th key={r.id} className={`${HEAD} w-28 text-center`}>
                  {r.name || r.role}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ws.tasks.map((t) => (
              <tr key={t.id} className={t.isSummary ? "bg-slate-50 font-semibold" : "hover:bg-blue-50/20"}>
                <td className={`${CELL} font-mono text-slate-500`}>{t.wbsCode}</td>
                <td className={CELL}>{t.name}</td>
                {ws.resources.map((r) => {
                  const val = ws.raci?.[t.id]?.[r.id] || "";
                  return (
                    <td
                      key={r.id}
                      onClick={() => cycleCell(t.id, r.id)}
                      className={`${CELL} cursor-pointer text-center select-none transition hover:opacity-80 ${RACI_BADGE[val]}`}
                    >
                      {val || "·"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ==================== SWOT ANALYSIS ==================== */
export function SwotView({ ws, onUpdate }: ViewProps) {
  const [mode, setMode] = useState<"sheet" | "grid">("sheet");
  const [ctx, setCtx] = useState<{ x: number; y: number; item: SwotItem } | null>(null);
  const items = ws.swot || [];

  const handleAdd = (quadrant: SwotItem["quadrant"] = "Strengths") => {
    const item: SwotItem = { id: uid("sw"), quadrant, title: "", impact: "Medium", notes: "" };
    onUpdate((prev) => ({ ...prev, swot: [...(prev.swot || []), item] }), "Added SWOT row");
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">SWOT Analysis</span>
          <button onClick={() => handleAdd("Strengths")} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
          <div className="inline-flex rounded border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button onClick={() => setMode("sheet")} className={`rounded px-2 py-0.5 ${mode === "sheet" ? "bg-white font-semibold shadow-2xs" : "text-slate-500"}`}>Sheet</button>
            <button onClick={() => setMode("grid")} className={`rounded px-2 py-0.5 ${mode === "grid" ? "bg-white font-semibold shadow-2xs" : "text-slate-500"}`}>2×2 Grid</button>
          </div>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "swot")}
          className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
        </button>
      </div>

      {mode === "grid" ? (
        <div className="grid flex-1 gap-2 md:grid-cols-2">
          {(["Strengths", "Weaknesses", "Opportunities", "Threats"] as SwotItem["quadrant"][]).map((q) => (
            <div key={q} className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>{q}</span>
                <button onClick={() => handleAdd(q)} className="text-blue-600 hover:underline">+ Add</button>
              </div>
              <div className="mt-2 space-y-1.5">
                {items.filter((i) => i.quadrant === q).map((i) => (
                  <div key={i.id} className="rounded bg-slate-50 px-2.5 py-1.5">
                    <div className="font-semibold text-slate-800">{i.title || "Untitled"}</div>
                    {i.notes && <div className="text-[11px] text-slate-500">{i.notes}</div>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${HEAD} w-9 text-center`}>#</th>
                <th className={`${HEAD} w-32`}>Quadrant</th>
                <th className={HEAD}>Item</th>
                <th className={`${HEAD} w-24`}>Impact</th>
                <th className={HEAD}>Notes</th>
                <th className={`${HEAD} w-9`} />
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr
                  key={item.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtx({ x: e.clientX, y: e.clientY, item });
                  }}
                  className="hover:bg-blue-50/30"
                >
                  <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{idx + 1}</td>
                  <td className={CELL}>
                    <select value={item.quadrant} onChange={(e) => onUpdate((prev) => ({ ...prev, swot: (prev.swot || []).map((x) => (x.id === item.id ? { ...x, quadrant: e.target.value as SwotItem["quadrant"] } : x)) }))} className={INPUT}>
                      <option>Strengths</option>
                      <option>Weaknesses</option>
                      <option>Opportunities</option>
                      <option>Threats</option>
                    </select>
                  </td>
                  <td className={CELL}><input value={item.title} onChange={(e) => onUpdate((prev) => ({ ...prev, swot: (prev.swot || []).map((x) => (x.id === item.id ? { ...x, title: e.target.value } : x)) }))} className={`${INPUT} font-medium`} /></td>
                  <td className={CELL}>
                    <select value={item.impact} onChange={(e) => onUpdate((prev) => ({ ...prev, swot: (prev.swot || []).map((x) => (x.id === item.id ? { ...x, impact: e.target.value as SwotItem["impact"] } : x)) }))} className={INPUT}>
                      <option>High</option>
                      <option>Medium</option>
                      <option>Low</option>
                    </select>
                  </td>
                  <td className={CELL}><input value={item.notes} onChange={(e) => onUpdate((prev) => ({ ...prev, swot: (prev.swot || []).map((x) => (x.id === item.id ? { ...x, notes: e.target.value } : x)) }))} className={INPUT} /></td>
                  <td className={`${CELL} text-center`}>
                    <button onClick={() => onUpdate((prev) => ({ ...prev, swot: (prev.swot || []).filter((x) => x.id !== item.id) }), "Deleted SWOT row")} className="text-slate-300 hover:text-red-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {ctx && (
        <ContextMenu
          x={ctx.x}
          y={ctx.y}
          onClose={() => setCtx(null)}
          items={[
            {
              label: "Duplicate Row",
              onClick: () =>
                onUpdate((prev) => ({ ...prev, swot: [...(prev.swot || []), { ...ctx.item, id: uid("sw") }] }), "Duplicated SWOT row"),
            },
            {
              label: "Delete Row",
              danger: true,
              divider: true,
              onClick: () =>
                onUpdate((prev) => ({ ...prev, swot: (prev.swot || []).filter((x) => x.id !== ctx.item.id) }), "Deleted SWOT row"),
            },
          ]}
        />
      )}
    </div>
  );
}

/* ==================== CHANGE REQUEST LOG ==================== */
export function ChangeLogView({ ws, onUpdate }: ViewProps) {
  const [ctx, setCtx] = useState<{ x: number; y: number; item: ChangeRequest } | null>(null);
  const items = ws.changeRequests || [];

  const handleAdd = () => {
    const cr: ChangeRequest = {
      id: uid("cr"),
      code: `CR-${String(items.length + 1).padStart(3, "0")}`,
      title: "",
      requestedBy: "",
      requestDate: todayStr(),
      scheduleImpact: "0 days",
      costImpact: 0,
      status: "Pending",
      approver: ws.charter.sponsor || "",
    };
    onUpdate((prev) => ({ ...prev, changeRequests: [...(prev.changeRequests || []), cr] }), "Added Change Request");
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Change Request Log</span>
          <button onClick={handleAdd} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
        </div>
        <button onClick={() => exportSingleSheetExcel(ws, "changes")} className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
          <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
        </button>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${HEAD} w-9 text-center`}>#</th>
              <th className={`${HEAD} w-20`}>Code</th>
              <th className={HEAD}>Change Description</th>
              <th className={`${HEAD} w-32`}>Requested By</th>
              <th className={`${HEAD} w-28`}>Date</th>
              <th className={`${HEAD} w-28`}>Schedule Impact</th>
              <th className={`${HEAD} w-24 text-right`}>Cost Impact</th>
              <th className={`${HEAD} w-28`}>Status</th>
              <th className={`${HEAD} w-28`}>Approver</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {items.map((cr, idx) => (
              <tr
                key={cr.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setCtx({ x: e.clientX, y: e.clientY, item: cr });
                }}
                className="hover:bg-blue-50/30"
              >
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{idx + 1}</td>
                <td className={`${CELL} font-mono font-semibold text-blue-700`}><input value={cr.code} onChange={(e) => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).map((x) => (x.id === cr.id ? { ...x, code: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={cr.title} onChange={(e) => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).map((x) => (x.id === cr.id ? { ...x, title: e.target.value } : x)) }))} className={`${INPUT} font-medium`} /></td>
                <td className={CELL}><input value={cr.requestedBy} onChange={(e) => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).map((x) => (x.id === cr.id ? { ...x, requestedBy: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input type="date" value={cr.requestDate} onChange={(e) => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).map((x) => (x.id === cr.id ? { ...x, requestDate: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={cr.scheduleImpact} onChange={(e) => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).map((x) => (x.id === cr.id ? { ...x, scheduleImpact: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input type="number" value={cr.costImpact} onChange={(e) => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).map((x) => (x.id === cr.id ? { ...x, costImpact: Number(e.target.value) } : x)) }))} className={`${INPUT} text-right font-mono`} /></td>
                <td className={CELL}>
                  <select value={cr.status} onChange={(e) => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).map((x) => (x.id === cr.id ? { ...x, status: e.target.value as ChangeRequest["status"] } : x)) }))} className={INPUT}>
                    <option>Pending</option>
                    <option>Approved</option>
                    <option>Rejected</option>
                    <option>Deferred</option>
                  </select>
                </td>
                <td className={CELL}><input value={cr.approver} onChange={(e) => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).map((x) => (x.id === cr.id ? { ...x, approver: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={`${CELL} text-center`}>
                  <button onClick={() => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).filter((x) => x.id !== cr.id) }), "Deleted Change Request")} className="text-slate-300 hover:text-red-600">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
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
            { label: "Duplicate Row", onClick: () => onUpdate((prev) => ({ ...prev, changeRequests: [...(prev.changeRequests || []), { ...ctx.item, id: uid("cr"), code: `CR-${String(items.length + 1).padStart(3, "0")}` }] }), "Duplicated Change Request") },
            { label: "Delete Row", danger: true, divider: true, onClick: () => onUpdate((prev) => ({ ...prev, changeRequests: (prev.changeRequests || []).filter((x) => x.id !== ctx.item.id) }), "Deleted Change Request") },
          ]}
        />
      )}
    </div>
  );
}

/* ==================== LESSONS LEARNED ==================== */
export function LessonsLearnedView({ ws, onUpdate }: ViewProps) {
  const items = ws.lessons || [];
  const handleAdd = () => {
    const l: LessonItem = {
      id: uid("ll"),
      code: `LL-${String(items.length + 1).padStart(3, "0")}`,
      category: "Schedule",
      whatHappened: "",
      rootCause: "",
      recommendation: "",
      owner: ws.charter.projectManager || "",
    };
    onUpdate((prev) => ({ ...prev, lessons: [...(prev.lessons || []), l] }), "Added Lesson Learned");
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Lessons Learned</span>
          <button onClick={handleAdd} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
        </div>
        <button onClick={() => exportSingleSheetExcel(ws, "lessons")} className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
          <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
        </button>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${HEAD} w-9 text-center`}>#</th>
              <th className={`${HEAD} w-20`}>Code</th>
              <th className={`${HEAD} w-28`}>Category</th>
              <th className={HEAD}>What Happened</th>
              <th className={HEAD}>Root Cause</th>
              <th className={HEAD}>Recommendation</th>
              <th className={`${HEAD} w-28`}>Owner</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {items.map((l, idx) => (
              <tr key={l.id} className="hover:bg-blue-50/30">
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{idx + 1}</td>
                <td className={`${CELL} font-mono font-semibold text-slate-700`}><input value={l.code} onChange={(e) => onUpdate((prev) => ({ ...prev, lessons: (prev.lessons || []).map((x) => (x.id === l.id ? { ...x, code: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}>
                  <select value={l.category} onChange={(e) => onUpdate((prev) => ({ ...prev, lessons: (prev.lessons || []).map((x) => (x.id === l.id ? { ...x, category: e.target.value as LessonItem["category"] } : x)) }))} className={INPUT}>
                    <option>Schedule</option>
                    <option>Cost</option>
                    <option>Quality</option>
                    <option>Technical</option>
                    <option>Communication</option>
                    <option>Risk</option>
                  </select>
                </td>
                <td className={CELL}><input value={l.whatHappened} onChange={(e) => onUpdate((prev) => ({ ...prev, lessons: (prev.lessons || []).map((x) => (x.id === l.id ? { ...x, whatHappened: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={l.rootCause} onChange={(e) => onUpdate((prev) => ({ ...prev, lessons: (prev.lessons || []).map((x) => (x.id === l.id ? { ...x, rootCause: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={l.recommendation} onChange={(e) => onUpdate((prev) => ({ ...prev, lessons: (prev.lessons || []).map((x) => (x.id === l.id ? { ...x, recommendation: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={l.owner} onChange={(e) => onUpdate((prev) => ({ ...prev, lessons: (prev.lessons || []).map((x) => (x.id === l.id ? { ...x, owner: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={`${CELL} text-center`}>
                  <button onClick={() => onUpdate((prev) => ({ ...prev, lessons: (prev.lessons || []).filter((x) => x.id !== l.id) }), "Deleted Lesson Learned")} className="text-slate-300 hover:text-red-600">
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

/* ==================== CUSTOM USER TEMPLATE VIEW ==================== */
export function CustomTemplateView({
  ws,
  template,
  onUpdate,
  onDeleteTemplate,
}: {
  ws: WorkspaceData;
  template: CustomTemplate;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData, logAction?: string) => void;
  onDeleteTemplate: (id: string) => void;
}) {
  const [newCol, setNewCol] = useState("");
  const [ctx, setCtx] = useState<{ x: number; y: number; rowIdx: number } | null>(null);

  const patchTemplate = (fn: (t: CustomTemplate) => CustomTemplate, logAction?: string) => {
    onUpdate(
      (prev) => ({
        ...prev,
        customTemplates: (prev.customTemplates || []).map((t) => (t.id === template.id ? fn(t) : t)),
      }),
      logAction
    );
  };

  const addRow = (atIndex?: number) => {
    const empty: Record<string, string> = {};
    template.columns.forEach((c) => (empty[c] = ""));
    patchTemplate((t) => {
      const rows = [...t.rows];
      if (atIndex !== undefined) rows.splice(atIndex + 1, 0, empty);
      else rows.push(empty);
      return { ...t, rows };
    }, `Added row to ${template.name}`);
  };

  const addColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const col = newCol.trim();
    if (!col || template.columns.includes(col)) return;
    setNewCol("");
    patchTemplate((t) => ({ ...t, columns: [...t.columns, col] }), `Added column "${col}" to ${template.name}`);
  };

  const renameColumn = (oldCol: string, nextCol: string) => {
    const clean = nextCol.trim();
    if (!clean || clean === oldCol || template.columns.includes(clean)) return;
    patchTemplate(
      (t) => ({
        ...t,
        columns: t.columns.map((c) => (c === oldCol ? clean : c)),
        rows: t.rows.map((r) => {
          const copy = { ...r };
          copy[clean] = copy[oldCol] || "";
          delete copy[oldCol];
          return copy;
        }),
      }),
      `Renamed column "${oldCol}" to "${clean}" in ${template.name}`
    );
  };

  const removeColumn = (col: string) => {
    if (template.columns.length <= 1) return;
    patchTemplate(
      (t) => ({
        ...t,
        columns: t.columns.filter((c) => c !== col),
        rows: t.rows.map((r) => {
          const copy = { ...r };
          delete copy[col];
          return copy;
        }),
      }),
      `Removed column "${col}" from ${template.name}`
    );
  };

  const handleUploadReplace = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sheets = await parseUploadedTemplateFile(file);
    const first = sheets[0];
    if (first) {
      patchTemplate(
        (t) => ({ ...t, columns: first.columns, rows: first.rows }),
        `Replaced "${template.name}" from uploaded file "${file.name}"`
      );
    }
    e.target.value = "";
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={template.name}
            onChange={(e) => patchTemplate((t) => ({ ...t, name: e.target.value }))}
            className="rounded border border-transparent px-1 text-xs font-bold text-slate-800 outline-none hover:border-slate-200 focus:border-blue-500"
          />
          <button onClick={() => addRow()} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
          <form onSubmit={addColumn} className="flex items-center gap-1">
            <input
              value={newCol}
              onChange={(e) => setNewCol(e.target.value)}
              placeholder="+ Column name..."
              className="w-32 rounded border border-slate-200 px-2 py-1 text-xs outline-none focus:border-blue-500"
            />
            <button type="submit" className="rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50">
              Add Col
            </button>
          </form>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5 text-blue-600" /> Import .xlsx/.csv
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleUploadReplace} className="hidden" />
          </label>
          <button
            onClick={() => exportCustomTemplateExcel(ws.id, template)}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
          </button>
          <button
            onClick={() => onDeleteTemplate(template.id)}
            className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
          >
            Delete Sheet
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${HEAD} w-9 text-center`}>#</th>
              {template.columns.map((col) => (
                <th key={col} className={`${HEAD} group`}>
                  <div className="flex items-center justify-between gap-1">
                    <input
                      defaultValue={col}
                      onBlur={(e) => renameColumn(col, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      }}
                      className="w-full bg-transparent text-[11px] font-semibold text-slate-700 outline-none focus:bg-white focus:px-1"
                    />
                    {template.columns.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColumn(col)}
                        className="text-slate-300 opacity-0 hover:text-red-600 group-hover:opacity-100"
                        title={`Remove column "${col}"`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {template.rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setCtx({ x: e.clientX, y: e.clientY, rowIdx: rIdx });
                }}
                className="hover:bg-blue-50/30"
              >
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{rIdx + 1}</td>
                {template.columns.map((col) => (
                  <td key={col} className={CELL}>
                    <input
                      value={row[col] || ""}
                      onChange={(e) =>
                        patchTemplate((t) => ({
                          ...t,
                          rows: t.rows.map((r, i) => (i === rIdx ? { ...r, [col]: e.target.value } : r)),
                        }))
                      }
                      className={INPUT}
                    />
                  </td>
                ))}
                <td className={`${CELL} text-center`}>
                  <button
                    onClick={() => patchTemplate((t) => ({ ...t, rows: t.rows.filter((_, i) => i !== rIdx) }), `Deleted row in ${template.name}`)}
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

      {ctx && (
        <ContextMenu
          x={ctx.x}
          y={ctx.y}
          onClose={() => setCtx(null)}
          items={[
            { label: "Insert Row Below", onClick: () => addRow(ctx.rowIdx) },
            {
              label: "Duplicate Row",
              onClick: () =>
                patchTemplate((t) => {
                  const rows = [...t.rows];
                  rows.splice(ctx.rowIdx + 1, 0, { ...t.rows[ctx.rowIdx] });
                  return { ...t, rows };
                }, `Duplicated row in ${template.name}`),
            },
            {
              label: "Delete Row",
              danger: true,
              divider: true,
              onClick: () => patchTemplate((t) => ({ ...t, rows: t.rows.filter((_, i) => i !== ctx.rowIdx) }), `Deleted row in ${template.name}`),
            },
          ]}
        />
      )}
    </div>
  );
}

/* ==================== ACTIVITY AUDIT LOG ==================== */
export function ActivityLogView({ ws }: { ws: WorkspaceData }) {
  const [filterUser, setFilterUser] = useState("");
  const [filterTpl, setFilterTpl] = useState("");

  const logs = [...(ws.activityLog || [])].reverse().filter((l) => {
    if (filterUser && !l.user.toLowerCase().includes(filterUser.toLowerCase())) return false;
    if (filterTpl && !l.template.toLowerCase().includes(filterTpl.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Activity Log ({logs.length})</span>
          <input
            value={filterUser}
            onChange={(e) => setFilterUser(e.target.value)}
            placeholder="Filter by member..."
            className="w-36 rounded border border-slate-200 px-2 py-1 text-xs outline-none focus:border-blue-500"
          />
          <input
            value={filterTpl}
            onChange={(e) => setFilterTpl(e.target.value)}
            placeholder="Filter by template..."
            className="w-36 rounded border border-slate-200 px-2 py-1 text-xs outline-none focus:border-blue-500"
          />
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "activity")}
          className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
        </button>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${HEAD} w-9 text-center`}>#</th>
              <th className={`${HEAD} w-44`}>Time</th>
              <th className={`${HEAD} w-36`}>Member</th>
              <th className={`${HEAD} w-40`}>Template</th>
              <th className={HEAD}>Change / Action</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l, i) => (
              <tr key={l.id} className="hover:bg-blue-50/30">
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                <td className={`${CELL} font-mono text-[11px] text-slate-500`}>{new Date(l.timestamp).toLocaleString()}</td>
                <td className={`${CELL} font-semibold text-slate-800`}>{l.user}</td>
                <td className={CELL}>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">{l.template}</span>
                </td>
                <td className={`${CELL} text-slate-700`}>{l.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
