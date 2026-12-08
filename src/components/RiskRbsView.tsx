"use client";

import React, { useState } from "react";
import { Download, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { RbsCategory, RiskItem, WorkspaceData } from "@/types/project";
import { uid } from "@/lib/dateUtils";
import { exportSingleSheetExcel } from "@/lib/excelEngine";
import { exportChartToDoc, exportChartToPdf } from "@/lib/chartExport";

interface RiskRbsViewProps {
  ws: WorkspaceData;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}

const RBS_CATEGORIES: RbsCategory[] = ["Technical", "External", "Organizational", "Project Management"];
const CELL = "border border-slate-200 px-2 py-1";
const HEAD = "border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600";
const INPUT = "w-full bg-transparent text-xs outline-none focus:bg-blue-50/70";

export default function RiskRbsView({ ws, onUpdate }: RiskRbsViewProps) {
  const [showVisual, setShowVisual] = useState(false);

  const handleAdd = () => {
    const item: RiskItem = {
      id: uid("rsk"),
      code: `RSK-${String(ws.risks.length + 1).padStart(3, "0")}`,
      rbsCategory: "Technical",
      rbsSubcategory: "General",
      title: "",
      description: "",
      probability: 3,
      impact: 3,
      responseStrategy: "Mitigate",
      mitigationPlan: "",
      contingencyPlan: "",
      owner: ws.charter.projectManager || "",
      status: "Open",
    };
    onUpdate((prev) => ({ ...prev, risks: [...prev.risks, item] }));
  };

  const heatColor = (p: number, i: number) =>
    p * i >= 15 ? "bg-rose-500/85 text-white" : p * i >= 8 ? "bg-amber-300/80 text-slate-900" : "bg-emerald-300/60 text-slate-900";

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Risk Register & RBS</span>
          <button
            onClick={handleAdd}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
          <button
            onClick={() => setShowVisual((v) => !v)}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              showVisual ? "bg-slate-800 text-white" : "border border-slate-200 text-slate-600"
            }`}
          >
            {showVisual ? "Hide RBS / Heat Map" : "RBS & 5×5 Map"}
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              exportChartToPdf({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: "Risk Register & RBS Matrix",
                container: null,
                tableHeaders: ["Code", "RBS", "Risk", "P", "I", "Score", "Strategy", "Mitigation"],
                tableRows: ws.risks.map((r) => [r.code, r.rbsCategory, r.title, String(r.probability), String(r.impact), String(r.probability * r.impact), r.responseStrategy, r.mitigationPlan]),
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
                chartTitle: "Risk Register & RBS Matrix",
                container: null,
                tableHeaders: ["Code", "RBS", "Risk", "P", "I", "Score", "Strategy", "Mitigation"],
                tableRows: ws.risks.map((r) => [r.code, r.rbsCategory, r.title, String(r.probability), String(r.impact), String(r.probability * r.impact), r.responseStrategy, r.mitigationPlan]),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Download className="h-3.5 w-3.5" /> .doc
          </button>
          <button
            onClick={() => exportSingleSheetExcel(ws, "risks")}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> .xlsx
          </button>
        </div>
      </div>

      {showVisual && (
        <div className="grid gap-3 lg:grid-cols-12">
          <div className="grid gap-2 sm:grid-cols-2 lg:col-span-6">
            {RBS_CATEGORIES.map((cat) => (
              <div key={cat} className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                <div className="font-bold text-slate-800">{cat}</div>
                <div className="mt-1.5 space-y-1">
                  {ws.risks
                    .filter((r) => r.rbsCategory === cat)
                    .map((r) => (
                      <div key={r.id} className="flex justify-between text-[11px] text-slate-600">
                        <span className="truncate pr-2">{r.code}: {r.title}</span>
                        <span className="font-mono font-bold">{r.probability * r.impact}</span>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-3 lg:col-span-6">
            <div className="grid grid-cols-6 gap-1 text-center text-[10px] font-bold">
              <div className="text-slate-400">P\I</div>
              {[1, 2, 3, 4, 5].map((imp) => <div key={imp}>{imp}</div>)}
              {[5, 4, 3, 2, 1].map((prob) => (
                <React.Fragment key={prob}>
                  <div>{prob}</div>
                  {[1, 2, 3, 4, 5].map((imp) => {
                    const hits = ws.risks.filter((r) => r.probability === prob && r.impact === imp);
                    return (
                      <div key={`${prob}_${imp}`} className={`flex min-h-[28px] items-center justify-center rounded ${heatColor(prob, imp)}`}>
                        {hits.length > 0 ? hits.map((h) => h.code).join(",") : prob * imp}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${HEAD} w-9 text-center`}>#</th>
              <th className={`${HEAD} w-20`}>Code</th>
              <th className={`${HEAD} w-32`}>RBS Category</th>
              <th className={`${HEAD} w-28`}>Subcategory</th>
              <th className={HEAD}>Risk Title</th>
              <th className={`${HEAD} w-12 text-center`}>P</th>
              <th className={`${HEAD} w-12 text-center`}>I</th>
              <th className={`${HEAD} w-14 text-center`}>Score</th>
              <th className={`${HEAD} w-24`}>Strategy</th>
              <th className={HEAD}>Mitigation</th>
              <th className={`${HEAD} w-24`}>Owner</th>
              <th className={`${HEAD} w-24`}>Status</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {ws.risks.map((r, i) => {
              const score = r.probability * r.impact;
              return (
                <tr key={r.id} className="hover:bg-blue-50/30">
                  <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                  <td className={`${CELL} font-mono font-semibold text-rose-700`}>
                    <input value={r.code} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, code: e.target.value } : x)) }))} className={INPUT} />
                  </td>
                  <td className={CELL}>
                    <select value={r.rbsCategory} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, rbsCategory: e.target.value as RbsCategory } : x)) }))} className={INPUT}>
                      {RBS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </td>
                  <td className={CELL}>
                    <input value={r.rbsSubcategory} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, rbsSubcategory: e.target.value } : x)) }))} className={INPUT} />
                  </td>
                  <td className={CELL}>
                    <input value={r.title} placeholder="Risk description" onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, title: e.target.value } : x)) }))} className={`${INPUT} font-medium`} />
                  </td>
                  <td className={CELL}>
                    <select value={r.probability} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, probability: Number(e.target.value) } : x)) }))} className={`${INPUT} text-center`}>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </td>
                  <td className={CELL}>
                    <select value={r.impact} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, impact: Number(e.target.value) } : x)) }))} className={`${INPUT} text-center`}>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </td>
                  <td className={`${CELL} text-center font-mono font-bold ${score >= 15 ? "bg-rose-100 text-rose-800" : score >= 8 ? "bg-amber-100 text-amber-800" : "text-emerald-700"}`}>
                    {score}
                  </td>
                  <td className={CELL}>
                    <select value={r.responseStrategy} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, responseStrategy: e.target.value as RiskItem["responseStrategy"] } : x)) }))} className={INPUT}>
                      <option>Avoid</option>
                      <option>Mitigate</option>
                      <option>Transfer</option>
                      <option>Accept</option>
                    </select>
                  </td>
                  <td className={CELL}>
                    <input value={r.mitigationPlan} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, mitigationPlan: e.target.value } : x)) }))} className={INPUT} />
                  </td>
                  <td className={CELL}>
                    <input value={r.owner} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, owner: e.target.value } : x)) }))} className={INPUT} />
                  </td>
                  <td className={CELL}>
                    <select value={r.status} onChange={(e) => onUpdate((prev) => ({ ...prev, risks: prev.risks.map((x) => (x.id === r.id ? { ...x, status: e.target.value as RiskItem["status"] } : x)) }))} className={INPUT}>
                      <option>Open</option>
                      <option>Monitoring</option>
                      <option>Mitigated</option>
                      <option>Closed</option>
                    </select>
                  </td>
                  <td className={`${CELL} text-center`}>
                    <button onClick={() => onUpdate((prev) => ({ ...prev, risks: prev.risks.filter((x) => x.id !== r.id) }))} className="text-slate-300 hover:text-red-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
