"use client";

import React, { useMemo, useState } from "react";
import { FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { ProjectTask, WorkspaceData } from "@/types/project";
import { calculateCpm, calculateTaskPlannedCost, recalculateSummaryTasks } from "@/lib/cpm";
import { addDays, diffDays, formatCurrency, todayStr, uid } from "@/lib/dateUtils";
import { exportSingleSheetExcel } from "@/lib/excelEngine";

interface ViewProps {
  ws: WorkspaceData;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}

const CELL = "border border-slate-200 px-2 py-1";
const HEAD = "border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600";
const INPUT = "w-full bg-transparent text-xs outline-none focus:bg-blue-50/70";

/* ==================== WBS REGISTRY ==================== */
export function WbsRegistryView({ ws, onUpdate }: ViewProps) {
  const [showTree, setShowTree] = useState(false);

  const handleAdd = (isSummary = false) => {
    const start = todayStr();
    const task: ProjectTask = {
      id: uid("wbs"),
      wbsCode: String(ws.tasks.length + 1),
      parentId: null,
      name: isSummary ? "New Phase" : "New Work Package",
      startDate: start,
      endDate: addDays(start, 5),
      durationDays: 5,
      percentComplete: 0,
      isMilestone: false,
      isSummary,
      baselineStart: start,
      baselineEnd: addDays(start, 5),
      fixedCost: 0,
      actualCost: 0,
      status: "Not Started",
    };
    onUpdate((prev) => ({ ...prev, tasks: recalculateSummaryTasks([...prev.tasks, task]) }));
  };

  const updateRow = (id: string, patch: Partial<ProjectTask>) => {
    onUpdate((prev) => ({
      ...prev,
      tasks: recalculateSummaryTasks(
        prev.tasks.map((t) => {
          if (t.id !== id) return t;
          const next = { ...t, ...patch };
          if (patch.durationDays !== undefined) {
            next.endDate = addDays(next.startDate, Math.max(0, Number(patch.durationDays) || 0));
          }
          return next;
        })
      ),
    }));
  };

  const roots = ws.tasks.filter((t) => !t.parentId);

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">WBS Registry</span>
          <button
            onClick={() => handleAdd(false)}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
          <button
            onClick={() => handleAdd(true)}
            className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            + Phase
          </button>
          <button
            onClick={() => setShowTree((v) => !v)}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              showTree ? "bg-slate-800 text-white" : "border border-slate-200 text-slate-600"
            }`}
          >
            {showTree ? "Hide Tree" : "WBS Tree"}
          </button>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "wbs")}
          className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" /> Download .xlsx
        </button>
      </div>

      {showTree && (
        <div className="grid gap-2.5 sm:grid-cols-3">
          {roots.map((p) => (
            <div key={p.id} className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
              <div className="font-bold text-slate-900">
                <span className="mr-1.5 font-mono text-blue-600">{p.wbsCode}</span>
                {p.name}
              </div>
              <div className="mt-2 space-y-1 pl-3 border-l-2 border-slate-200">
                {ws.tasks
                  .filter((k) => k.parentId === p.id)
                  .map((k) => (
                    <div key={k.id} className="flex justify-between text-slate-600">
                      <span>
                        <span className="font-mono text-slate-400 mr-1">{k.wbsCode}</span>
                        {k.name}
                      </span>
                      <span className="font-mono">{k.durationDays}d</span>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${HEAD} w-9 text-center`}>#</th>
              <th className={`${HEAD} w-16`}>WBS</th>
              <th className={HEAD}>Deliverable / Work Package</th>
              <th className={`${HEAD} w-28`}>Start</th>
              <th className={`${HEAD} w-28`}>End</th>
              <th className={`${HEAD} w-16 text-center`}>Days</th>
              <th className={`${HEAD} w-16 text-center`}>%</th>
              <th className={`${HEAD} w-24 text-right`}>Planned Cost</th>
              <th className={`${HEAD} w-28`}>Status</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {ws.tasks.map((t, i) => (
              <tr key={t.id} className={t.isSummary ? "bg-slate-50 font-semibold" : "hover:bg-blue-50/30"}>
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                <td className={`${CELL} font-mono`}>
                  <input value={t.wbsCode} onChange={(e) => updateRow(t.id, { wbsCode: e.target.value })} className={INPUT} />
                </td>
                <td className={CELL}>
                  <input value={t.name} onChange={(e) => updateRow(t.id, { name: e.target.value })} className={INPUT} />
                </td>
                <td className={CELL}>
                  <input type="date" value={t.startDate} disabled={t.isSummary} onChange={(e) => updateRow(t.id, { startDate: e.target.value })} className={INPUT} />
                </td>
                <td className={CELL}>
                  <input type="date" value={t.endDate} disabled={t.isSummary} onChange={(e) => updateRow(t.id, { endDate: e.target.value })} className={INPUT} />
                </td>
                <td className={CELL}>
                  <input type="number" min={0} value={t.durationDays} disabled={t.isSummary} onChange={(e) => updateRow(t.id, { durationDays: Number(e.target.value) })} className={`${INPUT} text-center font-mono`} />
                </td>
                <td className={CELL}>
                  <input type="number" min={0} max={100} value={t.percentComplete} disabled={t.isSummary} onChange={(e) => updateRow(t.id, { percentComplete: Number(e.target.value) })} className={`${INPUT} text-center font-mono`} />
                </td>
                <td className={`${CELL} text-right font-mono text-slate-700`}>
                  {t.isSummary ? "—" : formatCurrency(calculateTaskPlannedCost(ws, t), ws.currency)}
                </td>
                <td className={CELL}>
                  <select value={t.status} onChange={(e) => updateRow(t.id, { status: e.target.value as ProjectTask["status"] })} className={INPUT}>
                    <option>Not Started</option>
                    <option>In Progress</option>
                    <option>In Review</option>
                    <option>Blocked</option>
                    <option>Completed</option>
                  </select>
                </td>
                <td className={`${CELL} text-center`}>
                  <button
                    onClick={() =>
                      onUpdate((prev) => ({
                        ...prev,
                        tasks: recalculateSummaryTasks(prev.tasks.filter((x) => x.id !== t.id)),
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

/* ==================== MILESTONES TRACKER ==================== */
export function MilestonesView({ ws, onUpdate }: ViewProps) {
  const milestones = ws.tasks.filter((t) => t.isMilestone);

  const handleAdd = () => {
    const dt = todayStr();
    const m: ProjectTask = {
      id: uid("ms"),
      wbsCode: `M${milestones.length + 1}`,
      parentId: null,
      name: "New Milestone",
      startDate: dt,
      endDate: dt,
      durationDays: 0,
      percentComplete: 0,
      isMilestone: true,
      isSummary: false,
      baselineStart: dt,
      baselineEnd: dt,
      fixedCost: 0,
      actualCost: 0,
      status: "Not Started",
    };
    onUpdate((prev) => ({ ...prev, tasks: [...prev.tasks, m] }));
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Milestones</span>
          <button
            onClick={handleAdd}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "milestones")}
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
              <th className={`${HEAD} w-16`}>WBS</th>
              <th className={HEAD}>Milestone</th>
              <th className={`${HEAD} w-32`}>Target Date</th>
              <th className={`${HEAD} w-32`}>Baseline Date</th>
              <th className={`${HEAD} w-28 text-center`}>Variance</th>
              <th className={`${HEAD} w-32`}>Status</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {milestones.map((m, i) => {
              const variance = m.baselineStart ? diffDays(m.baselineStart, m.startDate) : 0;
              return (
                <tr key={m.id} className="hover:bg-blue-50/30">
                  <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                  <td className={`${CELL} font-mono`}>
                    <input
                      value={m.wbsCode}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          tasks: prev.tasks.map((t) => (t.id === m.id ? { ...t, wbsCode: e.target.value } : t)),
                        }))
                      }
                      className={INPUT}
                    />
                  </td>
                  <td className={CELL}>
                    <input
                      value={m.name}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          tasks: prev.tasks.map((t) => (t.id === m.id ? { ...t, name: e.target.value } : t)),
                        }))
                      }
                      className={`${INPUT} font-medium`}
                    />
                  </td>
                  <td className={CELL}>
                    <input
                      type="date"
                      value={m.startDate}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          tasks: prev.tasks.map((t) =>
                            t.id === m.id ? { ...t, startDate: e.target.value, endDate: e.target.value } : t
                          ),
                        }))
                      }
                      className={INPUT}
                    />
                  </td>
                  <td className={`${CELL} font-mono text-slate-500`}>{m.baselineStart || m.startDate}</td>
                  <td className={`${CELL} text-center font-mono font-semibold ${variance > 0 ? "text-red-600" : "text-emerald-700"}`}>
                    {variance > 0 ? `+${variance}d` : `${variance}d`}
                  </td>
                  <td className={CELL}>
                    <select
                      value={m.status}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          tasks: prev.tasks.map((t) =>
                            t.id === m.id
                              ? {
                                  ...t,
                                  status: e.target.value as ProjectTask["status"],
                                  percentComplete: e.target.value === "Completed" ? 100 : 0,
                                }
                              : t
                          ),
                        }))
                      }
                      className={INPUT}
                    >
                      <option>Not Started</option>
                      <option>In Progress</option>
                      <option>Blocked</option>
                      <option>Completed</option>
                    </select>
                  </td>
                  <td className={`${CELL} text-center`}>
                    <button
                      onClick={() => onUpdate((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== m.id) }))}
                      className="text-slate-300 hover:text-red-600"
                    >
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

/* ==================== CRITICAL PATH (CPM) ==================== */
export function CriticalPathView({ ws }: ViewProps) {
  const cpmMap = useMemo(() => calculateCpm(ws.tasks, ws.dependencies), [ws.tasks, ws.dependencies]);
  const leafTasks = ws.tasks.filter((t) => !t.isSummary);
  const totalSpan = Math.max(0, ...Array.from(cpmMap.values()).map((c) => c.ef));
  const critCount = leafTasks.filter((t) => cpmMap.get(t.id)?.isCritical).length;

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-bold text-slate-800">Critical Path (CPM)</span>
          <span className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
            {critCount} Critical
          </span>
          <span className="text-slate-500">Span: {totalSpan}d</span>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "cpm")}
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
              <th className={`${HEAD} w-16`}>WBS</th>
              <th className={HEAD}>Activity</th>
              <th className={`${HEAD} w-16 text-center`}>Dur</th>
              <th className={`${HEAD} w-14 text-center`}>ES</th>
              <th className={`${HEAD} w-14 text-center`}>EF</th>
              <th className={`${HEAD} w-14 text-center`}>LS</th>
              <th className={`${HEAD} w-14 text-center`}>LF</th>
              <th className={`${HEAD} w-20 text-center`}>Total Float</th>
              <th className={`${HEAD} w-20 text-center`}>Free Float</th>
              <th className={`${HEAD} w-20 text-center`}>Path</th>
            </tr>
          </thead>
          <tbody>
            {leafTasks.map((t, i) => {
              const m = cpmMap.get(t.id);
              return (
                <tr key={t.id} className={m?.isCritical ? "bg-rose-50/50" : "hover:bg-blue-50/30"}>
                  <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                  <td className={`${CELL} font-mono text-slate-600`}>{t.wbsCode}</td>
                  <td className={`${CELL} font-medium text-slate-900`}>{t.name}</td>
                  <td className={`${CELL} text-center font-mono`}>{t.durationDays}d</td>
                  <td className={`${CELL} text-center font-mono`}>{m?.es ?? 0}</td>
                  <td className={`${CELL} text-center font-mono`}>{m?.ef ?? 0}</td>
                  <td className={`${CELL} text-center font-mono`}>{m?.ls ?? 0}</td>
                  <td className={`${CELL} text-center font-mono`}>{m?.lf ?? 0}</td>
                  <td className={`${CELL} text-center font-mono font-bold`}>{m?.totalFloat ?? 0}d</td>
                  <td className={`${CELL} text-center font-mono`}>{m?.freeFloat ?? 0}d</td>
                  <td className={`${CELL} text-center`}>
                    {m?.isCritical ? (
                      <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        CRIT
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">Slack</span>
                    )}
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
