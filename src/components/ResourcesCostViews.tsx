"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { ProcurementItem, ProjectResource, WorkspaceData } from "@/types/project";
import { calculateEvm, calculateTaskPlannedCost, computeCrashingCandidates } from "@/lib/cpm";
import { addDays, diffDays, formatCurrency, todayStr, uid } from "@/lib/dateUtils";
import { exportSingleSheetExcel } from "@/lib/excelEngine";
import { exportChartToDoc, exportChartToPdf } from "@/lib/chartExport";

interface ViewProps {
  ws: WorkspaceData;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}

const CELL = "border border-slate-200 px-2 py-1";
const HEAD = "border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600";
const INPUT = "w-full bg-transparent text-xs outline-none focus:bg-blue-50/70";

/* ==================== RESOURCE PLANNING & GRAPH ==================== */
export function ResourcePlanningView({ ws, onUpdate }: ViewProps) {
  const [showGraph, setShowGraph] = useState(false);
  const [selectedResId, setSelectedResId] = useState<string>("ALL");
  const resChartRef = useRef<HTMLDivElement>(null);

  const members = ws.resources.filter((r) => r.type === "work");
  const otherResources = ws.resources.filter((r) => r.type !== "work");

  const handleAddMember = () => {
    const r: ProjectResource = {
      id: uid("res"),
      name: "",
      role: "",
      type: "work",
      maxHoursPerDay: 8,
      hourlyRate: 90,
      overtimeRate: 135,
      department: "",
      email: "",
    };
    onUpdate((prev) => ({ ...prev, resources: [...prev.resources, r] }));
  };

  const handleAddOther = () => {
    const r: ProjectResource = {
      id: uid("ores"),
      name: "",
      role: "Equipment / License",
      type: "material",
      maxHoursPerDay: 0,
      hourlyRate: 0,
      overtimeRate: 0,
      quantity: 1,
      unitCost: 500,
      notes: "",
    };
    onUpdate((prev) => ({ ...prev, resources: [...prev.resources, r] }));
  };

  const updateRes = (id: string, patch: Partial<ProjectResource>) => {
    onUpdate((prev) => ({
      ...prev,
      resources: prev.resources.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    }));
  };

  const removeRes = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      resources: prev.resources.filter((x) => x.id !== id),
      assignments: prev.assignments.filter((a) => a.resourceId !== id),
    }));
  };

  const { chartData, maxCapacity } = useMemo(() => {
    const leafTasks = ws.tasks.filter((t) => !t.isSummary && !t.isMilestone);
    if (leafTasks.length === 0 || members.length === 0) return { chartData: [], maxCapacity: 8 };
    let minDate = leafTasks[0].startDate;
    let maxDate = leafTasks[0].endDate;
    for (const t of leafTasks) {
      if (t.startDate < minDate) minDate = t.startDate;
      if (t.endDate > maxDate) maxDate = t.endDate;
    }
    const span = Math.min(90, Math.max(14, diffDays(minDate, maxDate) + 1));
    const target = selectedResId === "ALL" ? members : members.filter((r) => r.id === selectedResId);
    const cap = target.reduce((s, r) => s + (r.maxHoursPerDay || 8), 0);
    const rows: { day: string; allocated: number; overtime: number }[] = [];
    for (let i = 0; i < span; i++) {
      const d = addDays(minDate, i);
      let alloc = 0;
      for (const a of ws.assignments) {
        if (selectedResId !== "ALL" && a.resourceId !== selectedResId) continue;
        const task = leafTasks.find((t) => t.id === a.taskId);
        const res = members.find((r) => r.id === a.resourceId);
        if (!task || !res) continue;
        if (d >= task.startDate && d < task.endDate) {
          alloc += (res.maxHoursPerDay || 8) * ((a.allocationPercent || 100) / 100);
        }
      }
      rows.push({ day: d.slice(5), allocated: Math.min(alloc, cap), overtime: Math.max(0, alloc - cap) });
    }
    return { chartData: rows, maxCapacity: cap };
  }, [ws.tasks, members, ws.assignments, selectedResId]);

  const otherTotal = otherResources.reduce(
    (sum, r) => sum + (r.quantity ?? 1) * (r.unitCost ?? r.hourlyRate ?? 0),
    0
  );

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto">
      {/* Top Graph Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Resource Management</span>
          <button
            onClick={() => setShowGraph((v) => !v)}
            className={`rounded px-2.5 py-1 text-xs font-medium ${showGraph ? "bg-slate-800 text-white" : "border border-slate-200 text-slate-600"}`}
          >
            {showGraph ? "Hide Allocation Graph" : "Resource Graph"}
          </button>
          {showGraph && (
            <select value={selectedResId} onChange={(e) => setSelectedResId(e.target.value)} className="rounded border border-slate-200 px-2 py-1 text-xs">
              <option value="ALL">All Members</option>
              {members.map((r) => <option key={r.id} value={r.id}>{r.name || "Unnamed"}</option>)}
            </select>
          )}
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "resources")}
          className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Download All Resources .xlsx
        </button>
      </div>

      {showGraph && chartData.length > 0 && (
        <div ref={resChartRef} className="shrink-0 rounded-lg border border-slate-200 bg-white p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">Resource Allocation Histogram (Hours / Day)</span>
            <div className="flex gap-1.5">
              <button
                onClick={() =>
                  exportChartToPdf({
                    workspaceId: ws.id,
                    projectName: ws.name,
                    chartTitle: "Resource Allocation Graph",
                    container: resChartRef.current,
                    tableHeaders: ["Member", "Role", "Max Hrs/Day", `Rate (${ws.currency}/hr)`],
                    tableRows: members.map((m) => [m.name, m.role, `${m.maxHoursPerDay}h`, `${ws.currency}${m.hourlyRate}`]),
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Download className="h-3 w-3" /> Chart PDF
              </button>
              <button
                onClick={() =>
                  exportChartToDoc({
                    workspaceId: ws.id,
                    projectName: ws.name,
                    chartTitle: "Resource Allocation Graph",
                    container: resChartRef.current,
                    tableHeaders: ["Member", "Role", "Max Hrs/Day", `Rate (${ws.currency}/hr)`],
                    tableRows: members.map((m) => [m.name, m.role, `${m.maxHoursPerDay}h`, `${ws.currency}${m.hourlyRate}`]),
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Download className="h-3 w-3" /> Chart .doc
              </button>
            </div>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} unit="h" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <ReferenceLine y={maxCapacity} stroke="#0f172a" strokeDasharray="4 4" />
                <Bar dataKey="allocated" stackId="a" name="Allocated" fill="#2563eb" />
                <Bar dataKey="overtime" stackId="a" name="Overallocated" fill="#e11d48" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* TABLE 1: TEAM MEMBERS & HOURLY RATES */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800">
              1. Team Members & Hourly Cost ({ws.currency}/hr)
            </span>
            <button
              onClick={handleAddMember}
              className="inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3 w-3" /> Add Member
            </button>
          </div>
          <button
            onClick={() => exportSingleSheetExcel(ws, "resources_members")}
            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3 w-3" /> Download Members .xlsx
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr>
                <th className={`${HEAD} w-9 text-center`}>#</th>
                <th className={HEAD}>Member Name</th>
                <th className={HEAD}>Role</th>
                <th className={HEAD}>Department</th>
                <th className={`${HEAD} w-24 text-center`}>Max Hrs/Day</th>
                <th className={`${HEAD} w-24 text-right`}>Rate ({ws.currency}/hr)</th>
                <th className={`${HEAD} w-24 text-right`}>OT ({ws.currency}/hr)</th>
                <th className={HEAD}>Email</th>
                <th className={`${HEAD} w-9`} />
              </tr>
            </thead>
            <tbody>
              {members.map((r, i) => (
                <tr key={r.id} className="hover:bg-blue-50/30">
                  <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                  <td className={CELL}><input value={r.name} placeholder="Member name" onChange={(e) => updateRes(r.id, { name: e.target.value })} className={`${INPUT} font-medium`} /></td>
                  <td className={CELL}><input value={r.role} placeholder="Role" onChange={(e) => updateRes(r.id, { role: e.target.value })} className={INPUT} /></td>
                  <td className={CELL}><input value={r.department || ""} onChange={(e) => updateRes(r.id, { department: e.target.value })} className={INPUT} /></td>
                  <td className={CELL}><input type="number" value={r.maxHoursPerDay} onChange={(e) => updateRes(r.id, { maxHoursPerDay: Number(e.target.value) })} className={`${INPUT} text-center font-mono`} /></td>
                  <td className={CELL}><input type="number" value={r.hourlyRate} onChange={(e) => updateRes(r.id, { hourlyRate: Number(e.target.value) })} className={`${INPUT} text-right font-mono font-semibold text-blue-700`} /></td>
                  <td className={CELL}><input type="number" value={r.overtimeRate} onChange={(e) => updateRes(r.id, { overtimeRate: Number(e.target.value) })} className={`${INPUT} text-right font-mono`} /></td>
                  <td className={CELL}><input value={r.email || ""} onChange={(e) => updateRes(r.id, { email: e.target.value })} className={INPUT} /></td>
                  <td className={`${CELL} text-center`}>
                    <button onClick={() => removeRes(r.id)} className="text-slate-300 hover:text-red-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {members.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-4 text-center text-xs text-slate-400">
                    No team members yet. Click &quot;+ Add Member&quot; above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* TABLE 2: OTHER RESOURCES & COSTS (EQUIPMENT, SOFTWARE, MATERIALS) */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800">
              2. Other Resources & Costs (Equipment, Software, Materials)
            </span>
            <button
              onClick={handleAddOther}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-slate-900"
            >
              <Plus className="h-3 w-3" /> Add Resource
            </button>
          </div>
          <button
            onClick={() => exportSingleSheetExcel(ws, "resources_other")}
            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3 w-3" /> Download Other .xlsx
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr>
                <th className={`${HEAD} w-9 text-center`}>#</th>
                <th className={HEAD}>Resource Name</th>
                <th className={HEAD}>Category</th>
                <th className={`${HEAD} w-32`}>Type</th>
                <th className={`${HEAD} w-16 text-center`}>Qty</th>
                <th className={`${HEAD} w-24 text-right`}>Unit Cost ({ws.currency})</th>
                <th className={`${HEAD} w-24 text-right`}>Total ({ws.currency})</th>
                <th className={HEAD}>Notes</th>
                <th className={`${HEAD} w-9`} />
              </tr>
            </thead>
            <tbody>
              {otherResources.map((r, i) => {
                const qty = r.quantity ?? 1;
                const unit = r.unitCost ?? r.hourlyRate ?? 0;
                const total = qty * unit;
                return (
                  <tr key={r.id} className="hover:bg-blue-50/30">
                    <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                    <td className={CELL}><input value={r.name} placeholder="e.g. Cloud Server, Excavator..." onChange={(e) => updateRes(r.id, { name: e.target.value })} className={`${INPUT} font-medium`} /></td>
                    <td className={CELL}><input value={r.role} placeholder="Category" onChange={(e) => updateRes(r.id, { role: e.target.value })} className={INPUT} /></td>
                    <td className={CELL}>
                      <select value={r.type} onChange={(e) => updateRes(r.id, { type: e.target.value as ProjectResource["type"] })} className={INPUT}>
                        <option value="material">Material / Equip</option>
                        <option value="cost">Fixed Cost</option>
                      </select>
                    </td>
                    <td className={CELL}><input type="number" min={1} value={qty} onChange={(e) => updateRes(r.id, { quantity: Number(e.target.value) })} className={`${INPUT} text-center font-mono`} /></td>
                    <td className={CELL}><input type="number" min={0} value={unit} onChange={(e) => updateRes(r.id, { unitCost: Number(e.target.value) })} className={`${INPUT} text-right font-mono`} /></td>
                    <td className={`${CELL} text-right font-mono font-semibold text-slate-800`}>{formatCurrency(total, ws.currency)}</td>
                    <td className={CELL}><input value={r.notes || ""} onChange={(e) => updateRes(r.id, { notes: e.target.value })} className={INPUT} /></td>
                    <td className={`${CELL} text-center`}>
                      <button onClick={() => removeRes(r.id)} className="text-slate-300 hover:text-red-600">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {otherResources.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-4 text-center text-xs text-slate-400">
                    No other resources added yet (software licenses, hardware, materials, equipment). Click &quot;+ Add Resource&quot; above.
                  </td>
                </tr>
              ) : (
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={6} className={`${CELL} text-right text-slate-600`}>Total Other Resource Cost</td>
                  <td className={`${CELL} text-right font-mono text-slate-900`}>{formatCurrency(otherTotal, ws.currency)}</td>
                  <td colSpan={2} className={CELL} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ==================== COST, PROCUREMENT, S-CURVE & OPTIMIZER ==================== */
export function CostProcurementView({ ws, onUpdate }: ViewProps) {
  const [panel, setPanel] = useState<"sheet" | "graph" | "optimizer">("sheet");
  const [targetDaysToSave, setTargetDaysToSave] = useState(5);
  const costChartRef = useRef<HTMLDivElement>(null);

  const evm = useMemo(() => calculateEvm(ws), [ws]);
  const crashCandidates = useMemo(() => computeCrashingCandidates(ws), [ws]);

  const sCurveData = useMemo(() => {
    const leafTasks = ws.tasks.filter((t) => !t.isSummary);
    if (leafTasks.length === 0) return [];
    let minDate = leafTasks[0].startDate;
    let maxDate = leafTasks[0].endDate;
    for (const t of leafTasks) {
      if (t.startDate < minDate) minDate = t.startDate;
      if (t.endDate > maxDate) maxDate = t.endDate;
    }
    const totalDays = Math.max(7, diffDays(minDate, maxDate));
    const buckets = Math.min(12, Math.max(4, Math.ceil(totalDays / 5)));
    const step = Math.max(1, Math.ceil(totalDays / buckets));
    let cumP = 0, cumE = 0, cumA = 0;
    const pts: { period: string; spend: number; pv: number; ev: number; ac: number }[] = [];

    for (let i = 0; i < buckets; i++) {
      const pStart = addDays(minDate, i * step);
      const pEnd = addDays(minDate, (i + 1) * step);
      let bp = 0, be = 0, ba = 0;
      for (const t of leafTasks) {
        if (t.endDate > pStart && t.startDate < pEnd) {
          const os = t.startDate > pStart ? t.startDate : pStart;
          const oe = t.endDate < pEnd ? t.endDate : pEnd;
          const ratio = t.durationDays > 0 ? Math.max(0, diffDays(os, oe)) / t.durationDays : 1;
          const planned = calculateTaskPlannedCost(ws, t);
          bp += planned * ratio;
          be += planned * ((t.percentComplete || 0) / 100) * ratio;
          ba += (t.actualCost || 0) * ratio;
        }
      }
      for (const p of ws.procurements) {
        if (p.dueDate >= pStart && p.dueDate < pEnd) {
          bp += p.estimatedCost || 0;
          if (p.status === "Delivered" || p.status === "Closed") be += p.estimatedCost || 0;
          else if (p.status === "Contracted") be += (p.estimatedCost || 0) * 0.5;
          ba += p.actualCost || 0;
        }
      }
      cumP += bp; cumE += be; cumA += ba;
      pts.push({ period: pStart.slice(5), spend: Math.round(bp), pv: Math.round(cumP), ev: Math.round(cumE), ac: Math.round(cumA) });
    }
    return pts;
  }, [ws]);

  const crashPlan = useMemo(() => {
    let rem = targetDaysToSave, addedCost = 0, saved = 0;
    const selected: { name: string; days: number; cost: number }[] = [];
    for (const c of crashCandidates.filter((x) => x.isCritical)) {
      if (rem <= 0) break;
      const take = Math.min(rem, c.maxDaysSaved);
      selected.push({ name: c.name, days: take, cost: take * c.costPerDaySaved });
      rem -= take; saved += take; addedCost += take * c.costPerDaySaved;
    }
    return { selected, saved, addedCost };
  }, [crashCandidates, targetDaysToSave]);

  const handleAddProcurement = () => {
    const item: ProcurementItem = {
      id: uid("proc"),
      code: `PROC-${String(ws.procurements.length + 1).padStart(2, "0")}`,
      item: "",
      vendor: "",
      contractType: "Fixed Price",
      estimatedCost: 0,
      actualCost: 0,
      status: "Planned",
      dueDate: todayStr(),
    };
    onUpdate((prev) => ({ ...prev, procurements: [...prev.procurements, item] }));
  };

  return (
    <div className="flex h-full flex-col gap-2">
      {/* Compact Toolbar with EVM inline */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Cost & Procurement</span>
          <button onClick={handleAddProcurement} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
          <div className="inline-flex rounded border border-slate-200 bg-slate-100 p-0.5 text-xs">
            {(["sheet", "graph", "optimizer"] as const).map((p) => (
              <button key={p} onClick={() => setPanel(p)} className={`rounded px-2 py-0.5 capitalize ${panel === p ? "bg-white font-semibold shadow-2xs" : "text-slate-500"}`}>
                {p === "sheet" ? "Procurement Sheet" : p === "graph" ? "Cost Graph (S-Curve)" : "Crash Optimizer"}
              </button>
            ))}
          </div>
          <span className="hidden text-xs text-slate-500 lg:inline">
            BAC: <strong className="text-slate-900">{formatCurrency(evm.bac, ws.currency)}</strong> · CPI:{" "}
            <strong className={evm.cpi >= 1 ? "text-emerald-700" : "text-rose-600"}>{evm.cpi.toFixed(2)}</strong> · SPI:{" "}
            <strong>{evm.spi.toFixed(2)}</strong>
          </span>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "cost")}
          className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
        </button>
      </div>

      {panel === "graph" && (
        <div ref={costChartRef} className="flex-1 rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Cost S-Curve (PV / EV / AC) & Periodic Spend</span>
            <div className="flex gap-1.5">
              <button
                onClick={() =>
                  exportChartToPdf({
                    workspaceId: ws.id,
                    projectName: ws.name,
                    chartTitle: "Cost S-Curve & Earned Value Graph",
                    container: costChartRef.current,
                    tableHeaders: ["Period", "Periodic Spend", "Planned (PV)", "Earned (EV)", "Actual (AC)"],
                    tableRows: sCurveData.map((d) => [d.period, String(d.spend), String(d.pv), String(d.ev), String(d.ac)]),
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Download className="h-3 w-3" /> Chart PDF
              </button>
              <button
                onClick={() =>
                  exportChartToDoc({
                    workspaceId: ws.id,
                    projectName: ws.name,
                    chartTitle: "Cost S-Curve & Earned Value Graph",
                    container: costChartRef.current,
                    tableHeaders: ["Period", "Periodic Spend", "Planned (PV)", "Earned (EV)", "Actual (AC)"],
                    tableRows: sCurveData.map((d) => [d.period, String(d.spend), String(d.pv), String(d.ev), String(d.ac)]),
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Download className="h-3 w-3" /> Chart .doc
              </button>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={340}>
            <ComposedChart data={sCurveData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="period" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="spend" name="Periodic Spend" fill="#cbd5e1" />
              <Line type="monotone" dataKey="pv" name="Planned (PV)" stroke="#2563eb" strokeWidth={2} />
              <Line type="monotone" dataKey="ev" name="Earned (EV)" stroke="#059669" strokeWidth={2} />
              <Line type="monotone" dataKey="ac" name="Actual (AC)" stroke="#e11d48" strokeWidth={2} strokeDasharray="4 4" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {panel === "optimizer" && (
        <div className="flex flex-1 flex-col gap-2 overflow-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
            <div className="flex items-center gap-3">
              <span>Target Days Saved: <strong>{targetDaysToSave}d</strong></span>
              <input type="range" min={1} max={15} value={targetDaysToSave} onChange={(e) => setTargetDaysToSave(Number(e.target.value))} className="w-32 accent-blue-600" />
            </div>
            <div>
              Optimal: <strong className="text-emerald-700">-{crashPlan.saved}d</strong> for{" "}
              <strong className="text-blue-700">{formatCurrency(crashPlan.addedCost, ws.currency)}</strong>
            </div>
          </div>
          <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className={`${HEAD} w-9 text-center`}>#</th>
                  <th className={HEAD}>Task</th>
                  <th className={`${HEAD} w-20 text-center`}>Normal</th>
                  <th className={`${HEAD} w-20 text-center`}>Crash Min</th>
                  <th className={`${HEAD} w-20 text-center`}>Max Save</th>
                  <th className={`${HEAD} w-28 text-right`}>Cost / Day</th>
                  <th className={`${HEAD} w-20 text-center`}>Path</th>
                </tr>
              </thead>
              <tbody>
                {crashCandidates.map((c, i) => (
                  <tr key={c.taskId} className={c.isCritical ? "bg-rose-50/40" : ""}>
                    <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                    <td className={`${CELL} font-medium`}>{c.wbsCode} {c.name}</td>
                    <td className={`${CELL} text-center font-mono`}>{c.normalDuration}d</td>
                    <td className={`${CELL} text-center font-mono`}>{c.crashDuration}d</td>
                    <td className={`${CELL} text-center font-mono font-bold`}>{c.maxDaysSaved}d</td>
                    <td className={`${CELL} text-right font-mono font-semibold text-blue-700`}>{formatCurrency(c.costPerDaySaved, ws.currency)}/d</td>
                    <td className={`${CELL} text-center`}>{c.isCritical ? "CRIT" : "Float"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {panel === "sheet" && (
        <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${HEAD} w-9 text-center`}>#</th>
                <th className={`${HEAD} w-24`}>Code</th>
                <th className={HEAD}>Procurement Item</th>
                <th className={HEAD}>Vendor</th>
                <th className={`${HEAD} w-32`}>Contract</th>
                <th className={`${HEAD} w-24 text-right`}>Est. Cost</th>
                <th className={`${HEAD} w-24 text-right`}>Actual</th>
                <th className={`${HEAD} w-24 text-right`}>Variance</th>
                <th className={`${HEAD} w-28`}>Due Date</th>
                <th className={`${HEAD} w-28`}>Status</th>
                <th className={`${HEAD} w-9`} />
              </tr>
            </thead>
            <tbody>
              {ws.procurements.map((p, i) => {
                const variance = (p.estimatedCost || 0) - (p.actualCost || 0);
                return (
                  <tr key={p.id} className="hover:bg-blue-50/30">
                    <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                    <td className={`${CELL} font-mono font-semibold text-emerald-700`}><input value={p.code} onChange={(e) => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.map((x) => (x.id === p.id ? { ...x, code: e.target.value } : x)) }))} className={INPUT} /></td>
                    <td className={CELL}><input value={p.item} placeholder="Item" onChange={(e) => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.map((x) => (x.id === p.id ? { ...x, item: e.target.value } : x)) }))} className={`${INPUT} font-medium`} /></td>
                    <td className={CELL}><input value={p.vendor} placeholder="Vendor" onChange={(e) => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.map((x) => (x.id === p.id ? { ...x, vendor: e.target.value } : x)) }))} className={INPUT} /></td>
                    <td className={CELL}>
                      <select value={p.contractType} onChange={(e) => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.map((x) => (x.id === p.id ? { ...x, contractType: e.target.value as ProcurementItem["contractType"] } : x)) }))} className={INPUT}>
                        <option>Fixed Price</option>
                        <option>Time & Materials</option>
                        <option>Cost Reimbursable</option>
                      </select>
                    </td>
                    <td className={CELL}><input type="number" value={p.estimatedCost} onChange={(e) => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.map((x) => (x.id === p.id ? { ...x, estimatedCost: Number(e.target.value) } : x)) }))} className={`${INPUT} text-right font-mono`} /></td>
                    <td className={CELL}><input type="number" value={p.actualCost} onChange={(e) => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.map((x) => (x.id === p.id ? { ...x, actualCost: Number(e.target.value) } : x)) }))} className={`${INPUT} text-right font-mono`} /></td>
                    <td className={`${CELL} text-right font-mono font-semibold ${variance < 0 ? "text-rose-600" : "text-emerald-700"}`}>{formatCurrency(variance, ws.currency)}</td>
                    <td className={CELL}><input type="date" value={p.dueDate} onChange={(e) => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.map((x) => (x.id === p.id ? { ...x, dueDate: e.target.value } : x)) }))} className={INPUT} /></td>
                    <td className={CELL}>
                      <select value={p.status} onChange={(e) => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.map((x) => (x.id === p.id ? { ...x, status: e.target.value as ProcurementItem["status"] } : x)) }))} className={INPUT}>
                        <option>Planned</option>
                        <option>RFP Sent</option>
                        <option>Contracted</option>
                        <option>Delivered</option>
                        <option>Closed</option>
                      </select>
                    </td>
                    <td className={`${CELL} text-center`}>
                      <button onClick={() => onUpdate((prev) => ({ ...prev, procurements: prev.procurements.filter((x) => x.id !== p.id) }))} className="text-slate-300 hover:text-red-600">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
