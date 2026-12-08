"use client";

import React from "react";
import { FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { CommunicationItem, QualityItem, WorkspaceData } from "@/types/project";
import { uid } from "@/lib/dateUtils";
import { exportSingleSheetExcel } from "@/lib/excelEngine";

interface ViewProps {
  ws: WorkspaceData;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}

const CELL = "border border-slate-200 px-2 py-1";
const HEAD = "border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600";
const INPUT = "w-full bg-transparent text-xs outline-none focus:bg-blue-50/70";

/* ==================== QUALITY MANAGEMENT PLAN ==================== */
export function QualityPlanView({ ws, onUpdate }: ViewProps) {
  const handleAdd = () => {
    const item: QualityItem = {
      id: uid("qa"),
      code: `QA-${String(ws.qualityItems.length + 1).padStart(2, "0")}`,
      itemType: "Checklist",
      title: "",
      metric: "",
      target: "",
      actual: "",
      owner: ws.charter.projectManager || "",
      status: "Pending",
    };
    onUpdate((prev) => ({ ...prev, qualityItems: [...prev.qualityItems, item] }));
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Quality Management Plan</span>
          <button onClick={handleAdd} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "quality")}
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
              <th className={`${HEAD} w-20`}>Code</th>
              <th className={`${HEAD} w-28`}>Type</th>
              <th className={HEAD}>Quality Standard / Gate</th>
              <th className={HEAD}>Metric</th>
              <th className={HEAD}>Target</th>
              <th className={HEAD}>Actual</th>
              <th className={`${HEAD} w-28`}>Owner</th>
              <th className={`${HEAD} w-28`}>Status</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {ws.qualityItems.map((q, i) => (
              <tr key={q.id} className="hover:bg-blue-50/30">
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                <td className={`${CELL} font-mono font-semibold text-emerald-700`}><input value={q.code} onChange={(e) => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.map((x) => (x.id === q.id ? { ...x, code: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}>
                  <select value={q.itemType} onChange={(e) => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.map((x) => (x.id === q.id ? { ...x, itemType: e.target.value as QualityItem["itemType"] } : x)) }))} className={INPUT}>
                    <option>Standard</option>
                    <option>Checklist</option>
                    <option>Inspection</option>
                  </select>
                </td>
                <td className={CELL}><input value={q.title} placeholder="Quality item" onChange={(e) => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.map((x) => (x.id === q.id ? { ...x, title: e.target.value } : x)) }))} className={`${INPUT} font-medium`} /></td>
                <td className={CELL}><input value={q.metric} onChange={(e) => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.map((x) => (x.id === q.id ? { ...x, metric: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={q.target} onChange={(e) => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.map((x) => (x.id === q.id ? { ...x, target: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={q.actual} onChange={(e) => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.map((x) => (x.id === q.id ? { ...x, actual: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={q.owner} onChange={(e) => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.map((x) => (x.id === q.id ? { ...x, owner: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}>
                  <select value={q.status} onChange={(e) => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.map((x) => (x.id === q.id ? { ...x, status: e.target.value as QualityItem["status"] } : x)) }))} className={INPUT}>
                    <option>Pending</option>
                    <option>Pass</option>
                    <option>Fail</option>
                    <option>Needs Action</option>
                  </select>
                </td>
                <td className={`${CELL} text-center`}>
                  <button onClick={() => onUpdate((prev) => ({ ...prev, qualityItems: prev.qualityItems.filter((x) => x.id !== q.id) }))} className="text-slate-300 hover:text-red-600">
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

/* ==================== COMMUNICATION PLAN ==================== */
export function CommunicationPlanView({ ws, onUpdate }: ViewProps) {
  const handleAdd = () => {
    const item: CommunicationItem = {
      id: uid("com"),
      topic: "",
      audience: "",
      channel: "Meeting",
      frequency: "Weekly",
      owner: ws.charter.projectManager || "",
      purpose: "",
      escalationPath: "",
    };
    onUpdate((prev) => ({ ...prev, communications: [...prev.communications, item] }));
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Communication Plan</span>
          <button onClick={handleAdd} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "communication")}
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
              <th className={HEAD}>Topic / Deliverable</th>
              <th className={HEAD}>Audience</th>
              <th className={`${HEAD} w-28`}>Channel</th>
              <th className={`${HEAD} w-28`}>Frequency</th>
              <th className={`${HEAD} w-28`}>Owner</th>
              <th className={HEAD}>Purpose</th>
              <th className={`${HEAD} w-32`}>Escalation</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {ws.communications.map((c, i) => (
              <tr key={c.id} className="hover:bg-blue-50/30">
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                <td className={CELL}><input value={c.topic} placeholder="Topic" onChange={(e) => onUpdate((prev) => ({ ...prev, communications: prev.communications.map((x) => (x.id === c.id ? { ...x, topic: e.target.value } : x)) }))} className={`${INPUT} font-medium`} /></td>
                <td className={CELL}><input value={c.audience} onChange={(e) => onUpdate((prev) => ({ ...prev, communications: prev.communications.map((x) => (x.id === c.id ? { ...x, audience: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}>
                  <select value={c.channel} onChange={(e) => onUpdate((prev) => ({ ...prev, communications: prev.communications.map((x) => (x.id === c.id ? { ...x, channel: e.target.value as CommunicationItem["channel"] } : x)) }))} className={INPUT}>
                    <option>Meeting</option>
                    <option>Email</option>
                    <option>Slack/Teams</option>
                    <option>Dashboard</option>
                    <option>Report</option>
                  </select>
                </td>
                <td className={CELL}>
                  <select value={c.frequency} onChange={(e) => onUpdate((prev) => ({ ...prev, communications: prev.communications.map((x) => (x.id === c.id ? { ...x, frequency: e.target.value as CommunicationItem["frequency"] } : x)) }))} className={INPUT}>
                    <option>Daily</option>
                    <option>Weekly</option>
                    <option>Bi-Weekly</option>
                    <option>Monthly</option>
                    <option>Milestone</option>
                    <option>Ad-hoc</option>
                  </select>
                </td>
                <td className={CELL}><input value={c.owner} onChange={(e) => onUpdate((prev) => ({ ...prev, communications: prev.communications.map((x) => (x.id === c.id ? { ...x, owner: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={c.purpose} onChange={(e) => onUpdate((prev) => ({ ...prev, communications: prev.communications.map((x) => (x.id === c.id ? { ...x, purpose: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={CELL}><input value={c.escalationPath || ""} onChange={(e) => onUpdate((prev) => ({ ...prev, communications: prev.communications.map((x) => (x.id === c.id ? { ...x, escalationPath: e.target.value } : x)) }))} className={INPUT} /></td>
                <td className={`${CELL} text-center`}>
                  <button onClick={() => onUpdate((prev) => ({ ...prev, communications: prev.communications.filter((x) => x.id !== c.id) }))} className="text-slate-300 hover:text-red-600">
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
