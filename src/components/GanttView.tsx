"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Diamond,
  Download,
  FileSpreadsheet,
  FileText,
  Flame,
  GripVertical,
  Layers,
  Network,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  DependencyType,
  ProjectTask,
  TaskStatus,
  WorkspaceData,
} from "@/types/project";
import { calculateCpm, calculateTaskPlannedCost, recalculateSummaryTasks, renumberWbs } from "@/lib/cpm";
import { addDays, diffDays, parseDate, todayStr, uid } from "@/lib/dateUtils";
import { downloadTextFile, exportToProjectLibreXml } from "@/lib/projectLibre";
import { exportWorkspaceToExcel } from "@/lib/excelEngine";
import { exportProjectPlanPdf } from "@/lib/pdfEngine";
import ContextMenu from "./ContextMenu";
import TaskNetworkCanvas from "./TaskNetworkCanvas";

interface GanttViewProps {
  ws: WorkspaceData;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}

type ZoomMode = "day" | "week" | "month";

const ROW_HEIGHT = 36;
const HEADER_HEIGHT = 48;

export default function GanttView({ ws, onUpdate }: GanttViewProps) {
  const [zoom, setZoom] = useState<ZoomMode>("day");
  const [showCritical, setShowCritical] = useState(true);
  const [showBaseline, setShowBaseline] = useState(false);
  const [viewMode, setViewMode] = useState<"gantt" | "network">("gantt");
  const [splitWidth, setSplitWidth] = useState(650);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [quickTaskName, setQuickTaskName] = useState("");
  const [predInputs, setPredInputs] = useState<Record<string, string>>({});
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; task: ProjectTask } | null>(null);
  const [dragRowId, setDragRowId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    taskId: string;
    position: "above" | "below" | "inside";
  } | null>(null);

  const [dragState, setDragState] = useState<{
    taskId: string;
    mode: "move" | "resize";
    startX: number;
    origStart: string;
    origDur: number;
    deltaDays: number;
  } | null>(null);

  const resizingSplitRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const cpmMap = useMemo(
    () => calculateCpm(ws.tasks, ws.dependencies),
    [ws.tasks, ws.dependencies]
  );

  // Filter out tasks whose ancestor is collapsed
  const visibleTasks = useMemo(() => {
    const taskById = new Map(ws.tasks.map((t) => [t.id, t]));
    return ws.tasks.filter((t) => {
      let curr = t.parentId;
      const seen = new Set<string>();
      while (curr && !seen.has(curr)) {
        seen.add(curr);
        if (collapsed[curr]) return false;
        curr = taskById.get(curr)?.parentId ?? null;
      }
      return true;
    });
  }, [ws.tasks, collapsed]);

  const pxPerDay = zoom === "day" ? 30 : zoom === "week" ? 16 : 7;

  // Timeline bounds
  const { minDate, totalDays } = useMemo(() => {
    if (ws.tasks.length === 0) {
      const t = todayStr();
      return { minDate: addDays(t, -2), totalDays: 45 };
    }
    let min = ws.tasks[0].startDate;
    let max = ws.tasks[0].endDate;
    for (const t of ws.tasks) {
      if (t.startDate < min) min = t.startDate;
      if (t.endDate > max) max = t.endDate;
    }
    const start = addDays(min, -2);
    const span = Math.max(40, diffDays(start, max) + 14);
    return { minDate: start, totalDays: span };
  }, [ws.tasks]);

  const timelineWidth = totalDays * pxPerDay;
  const todayOffset = diffDays(minDate, todayStr()) * pxPerDay;

  // Two-tier calendar header (Top: Month Year, Bottom: clean day numbers or week labels)
  const { monthGroups, subTicks } = useMemo(() => {
    const months: { key: string; label: string; left: number; width: number }[] = [];
    const subs: { key: string; label: string; left: number; width: number; isWeekend: boolean }[] =
      [];

    let currMonthKey = "";
    for (let i = 0; i < totalDays; i++) {
      const dStr = addDays(minDate, i);
      const dObj = parseDate(dStr);
      const mKey = `${dObj.getFullYear()}-${dObj.getMonth()}`;
      if (mKey !== currMonthKey) {
        currMonthKey = mKey;
        months.push({
          key: `${mKey}_${i}`,
          label: dObj.toLocaleString("en-US", { month: "short", year: "numeric" }),
          left: i * pxPerDay,
          width: pxPerDay,
        });
      } else if (months.length > 0) {
        months[months.length - 1].width += pxPerDay;
      }
    }

    if (zoom === "day") {
      for (let i = 0; i < totalDays; i++) {
        const dStr = addDays(minDate, i);
        const dObj = parseDate(dStr);
        const dow = dObj.getDay();
        subs.push({
          key: dStr,
          label: String(dObj.getDate()),
          left: i * pxPerDay,
          width: pxPerDay,
          isWeekend: dow === 0 || dow === 6,
        });
      }
    } else if (zoom === "week") {
      for (let i = 0; i < totalDays; i += 7) {
        const dStr = addDays(minDate, i);
        const dObj = parseDate(dStr);
        subs.push({
          key: dStr,
          label: `${dObj.getDate()} ${dObj.toLocaleString("en-US", { month: "short" })}`,
          left: i * pxPerDay,
          width: 7 * pxPerDay,
          isWeekend: false,
        });
      }
    } else {
      months.forEach((m) =>
        subs.push({
          key: `m_${m.key}`,
          label: m.label.split(" ")[0],
          left: m.left,
          width: m.width,
          isWeekend: false,
        })
      );
    }

    return { monthGroups: months, subTicks: subs };
  }, [minDate, totalDays, zoom, pxPerDay]);

  const getDepth = (task: ProjectTask): number => {
    let depth = 0;
    let curr = task.parentId;
    const seen = new Set<string>();
    while (curr && !seen.has(curr)) {
      seen.add(curr);
      depth++;
      curr = ws.tasks.find((t) => t.id === curr)?.parentId ?? null;
    }
    return depth;
  };

  // Predecessor string formatter (e.g. "1.1, 1.2")
  const getPredDisplay = (taskId: string): string => {
    if (predInputs[taskId] !== undefined) return predInputs[taskId];
    return ws.dependencies
      .filter((d) => d.successorId === taskId)
      .map((d) => {
        const p = ws.tasks.find((t) => t.id === d.predecessorId);
        if (!p) return "";
        const suffix = d.type === "FS" ? "" : d.type;
        const lag = d.lagDays ? `+${d.lagDays}d` : "";
        return `${p.wbsCode}${suffix}${lag}`;
      })
      .filter(Boolean)
      .join(", ");
  };

  // Parse inline predecessor input like "1.1, 2.1SS"
  const commitPredInput = (taskId: string, raw: string) => {
    setPredInputs((prev) => {
      const next = { ...prev };
      delete next[taskId];
      return next;
    });

    const tokens = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const newDeps: { predecessorId: string; type: DependencyType; lagDays: number }[] = [];
    for (const tok of tokens) {
      const match = tok.match(/^([0-9.]+)\s*(FS|SS|FF|SF)?\s*([+-]\d+)?d?$/i);
      if (!match) continue;
      const wbs = match[1];
      const type = ((match[2] || "FS").toUpperCase() as DependencyType);
      const lagDays = match[3] ? parseInt(match[3], 10) : 0;
      const predTask = ws.tasks.find((t) => t.wbsCode === wbs && t.id !== taskId);
      if (predTask) {
        newDeps.push({ predecessorId: predTask.id, type, lagDays });
      }
    }

    onUpdate((prev) => ({
      ...prev,
      dependencies: [
        ...prev.dependencies.filter((d) => d.successorId !== taskId),
        ...newDeps.map((nd) => ({
          id: uid("dep"),
          predecessorId: nd.predecessorId,
          successorId: taskId,
          type: nd.type,
          lagDays: nd.lagDays,
        })),
      ],
    }));
  };

  // Inline cell updates
  const updateTaskInline = (taskId: string, patch: Partial<ProjectTask>) => {
    onUpdate((prev) => {
      const next = prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const merged = { ...t, ...patch };
        if (patch.startDate !== undefined && patch.endDate === undefined) {
          merged.endDate = merged.isMilestone
            ? merged.startDate
            : addDays(merged.startDate, Math.max(1, merged.durationDays));
        } else if (patch.durationDays !== undefined) {
          const d = Math.max(0, Number(patch.durationDays) || 0);
          merged.durationDays = d;
          merged.isMilestone = d === 0;
          merged.endDate = d === 0 ? merged.startDate : addDays(merged.startDate, d);
        } else if (patch.endDate !== undefined && patch.startDate === undefined) {
          const d = Math.max(0, diffDays(merged.startDate, merged.endDate));
          merged.durationDays = d;
          merged.isMilestone = d === 0;
        }
        if (patch.percentComplete !== undefined) {
          const pct = Math.min(100, Math.max(0, Number(patch.percentComplete) || 0));
          merged.percentComplete = pct;
          merged.status =
            pct >= 100 ? "Completed" : pct > 0 ? "In Progress" : "Not Started";
        }
        return merged;
      });
      return { ...prev, tasks: recalculateSummaryTasks(next) };
    });
  };

  const handleAddTask = (isMilestone = false, customName?: string) => {
    const last = ws.tasks[ws.tasks.length - 1];
    const start = last ? last.startDate : todayStr();
    const dur = isMilestone ? 0 : 5;
    const newTask: ProjectTask = {
      id: uid("t"),
      wbsCode: String(ws.tasks.length + 1),
      parentId: null,
      name: customName?.trim() || (isMilestone ? "New Milestone" : "New Task"),
      startDate: start,
      endDate: addDays(start, dur),
      durationDays: dur,
      percentComplete: 0,
      isMilestone,
      isSummary: false,
      baselineStart: start,
      baselineEnd: addDays(start, dur),
      fixedCost: 0,
      actualCost: 0,
      status: "Not Started",
    };
    onUpdate((prev) => ({
      ...prev,
      tasks: renumberWbs([...prev.tasks, newTask]),
    }));
  };

  const insertTaskRelative = (
    refTask: ProjectTask,
    position: "above" | "below",
    isMilestone = false,
    duplicate = false
  ) => {
    const targetParentId =
      position === "below" && refTask.isSummary && !duplicate ? refTask.id : refTask.parentId;
    const baseStart = position === "above" ? refTask.startDate : refTask.endDate || refTask.startDate;
    const newTask: ProjectTask = duplicate
      ? {
          ...refTask,
          id: uid("t"),
          name: `${refTask.name} (Copy)`,
        }
      : {
          id: uid("t"),
          wbsCode: "",
          parentId: targetParentId,
          name: isMilestone ? "New Milestone" : "New Task",
          startDate: baseStart,
          endDate: isMilestone ? baseStart : addDays(baseStart, 5),
          durationDays: isMilestone ? 0 : 5,
          percentComplete: 0,
          isMilestone,
          isSummary: false,
          baselineStart: baseStart,
          baselineEnd: isMilestone ? baseStart : addDays(baseStart, 5),
          fixedCost: 0,
          actualCost: 0,
          status: "Not Started",
        };
    onUpdate((prev) => {
      const idx = prev.tasks.findIndex((t) => t.id === refTask.id);
      const next = [...prev.tasks];
      const insertIdx = position === "above" ? Math.max(0, idx) : idx >= 0 ? idx + 1 : next.length;
      next.splice(insertIdx, 0, newTask);
      return { ...prev, tasks: renumberWbs(next) };
    });
  };

  const isDescendant = (tasks: ProjectTask[], ancestorId: string, candidateId: string): boolean => {
    let curr = tasks.find((t) => t.id === candidateId)?.parentId ?? null;
    const seen = new Set<string>();
    while (curr && !seen.has(curr)) {
      if (curr === ancestorId) return true;
      seen.add(curr);
      curr = tasks.find((t) => t.id === curr)?.parentId ?? null;
    }
    return false;
  };

  const handleDropRow = (
    sourceId: string,
    targetTask: ProjectTask,
    position: "above" | "below" | "inside"
  ) => {
    setDragRowId(null);
    setDropTarget(null);
    if (sourceId === targetTask.id) return;
    if (isDescendant(ws.tasks, sourceId, targetTask.id)) return;

    onUpdate((prev) => {
      const source = prev.tasks.find((t) => t.id === sourceId);
      if (!source) return prev;
      const newParentId = position === "inside" ? targetTask.id : targetTask.parentId;
      const updatedSource: ProjectTask = { ...source, parentId: newParentId };
      const remaining = prev.tasks.filter((t) => t.id !== sourceId);
      const targetIdx = remaining.findIndex((t) => t.id === targetTask.id);
      const insertAt =
        targetIdx === -1
          ? remaining.length
          : position === "above"
          ? targetIdx
          : targetIdx + 1;
      remaining.splice(insertAt, 0, updatedSource);
      return { ...prev, tasks: renumberWbs(remaining) };
    });
  };

  const handleIndentOutdent = (task: ProjectTask, direction: "indent" | "outdent") => {
    onUpdate((prev) => {
      const idx = prev.tasks.findIndex((t) => t.id === task.id);
      if (idx === -1) return prev;
      let nextParentId = task.parentId;
      if (direction === "indent" && idx > 0) {
        const above = prev.tasks[idx - 1];
        nextParentId = above.id;
      } else if (direction === "outdent" && task.parentId) {
        const currParent = prev.tasks.find((t) => t.id === task.parentId);
        nextParentId = currParent?.parentId ?? null;
      }
      const next = prev.tasks.map((t) => (t.id === task.id ? { ...t, parentId: nextParentId } : t));
      return { ...prev, tasks: renumberWbs(next) };
    });
  };

  const workMembers = useMemo(
    () => ws.resources.filter((r) => r.type === "work"),
    [ws.resources]
  );

  const getPrimaryOwnerId = (taskId: string): string => {
    const a = ws.assignments.find((x) => x.taskId === taskId);
    return a?.resourceId || "";
  };

  const setPrimaryOwner = (taskId: string, resourceId: string) => {
    onUpdate((prev) => {
      const others = prev.assignments.filter((a) => a.taskId !== taskId);
      if (!resourceId) return { ...prev, assignments: others };
      return {
        ...prev,
        assignments: [
          ...others,
          { id: uid("asg"), taskId, resourceId, allocationPercent: 100, actualHours: 0 },
        ],
      };
    });
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskName.trim()) return;
    handleAddTask(false, quickTaskName);
    setQuickTaskName("");
  };

  const handleSaveBaseline = () => {
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => ({
        ...t,
        baselineStart: t.startDate,
        baselineEnd: t.endDate,
      })),
    }));
  };

  // Dragging bars & splitter
  const handleMouseMoveGlobal = (e: React.MouseEvent) => {
    if (resizingSplitRef.current && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const nextW = Math.min(760, Math.max(320, e.clientX - rect.left));
      setSplitWidth(nextW);
      return;
    }
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const deltaDays = Math.round(dx / pxPerDay);
    if (deltaDays !== dragState.deltaDays) {
      setDragState({ ...dragState, deltaDays });
    }
  };

  const handleMouseUpGlobal = () => {
    resizingSplitRef.current = false;
    if (!dragState) return;
    const { taskId, mode, origStart, origDur, deltaDays } = dragState;
    setDragState(null);
    if (deltaDays === 0) return;

    onUpdate((prev) => {
      const nextTasks = prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        if (mode === "move") {
          const newStart = addDays(origStart, deltaDays);
          const newEnd = t.isMilestone ? newStart : addDays(newStart, t.durationDays);
          return { ...t, startDate: newStart, endDate: newEnd };
        }
        const newDur = Math.max(1, origDur + deltaDays);
        return { ...t, durationDays: newDur, endDate: addDays(origStart, newDur) };
      });
      return { ...prev, tasks: recalculateSummaryTasks(nextTasks) };
    });
  };

  const getTaskRect = (task: ProjectTask) => {
    let start = task.startDate;
    let end = task.endDate;
    if (dragState && dragState.taskId === task.id) {
      if (dragState.mode === "move") {
        start = addDays(dragState.origStart, dragState.deltaDays);
        end = task.isMilestone ? start : addDays(start, dragState.origDur);
      } else {
        const dur = Math.max(1, dragState.origDur + dragState.deltaDays);
        end = addDays(dragState.origStart, dur);
      }
    }
    const left = diffDays(minDate, start) * pxPerDay;
    const width = task.isMilestone ? 14 : Math.max(14, diffDays(start, end) * pxPerDay);
    return { left, width };
  };

  const visibleIndex = useMemo(() => {
    const m = new Map<string, number>();
    visibleTasks.forEach((t, idx) => m.set(t.id, idx));
    return m;
  }, [visibleTasks]);

  const editingTask = ws.tasks.find((t) => t.id === editingTaskId) || null;

  return (
    <div
      className="flex h-full flex-col gap-2.5"
      onMouseMove={handleMouseMoveGlobal}
      onMouseUp={handleMouseUpGlobal}
    >
      {/* Compact Single-Line Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => handleAddTask(false)}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Task
          </button>
          <button
            onClick={() => handleAddTask(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Diamond className="h-3 w-3 text-amber-500" /> Milestone
          </button>
          <button
            onClick={handleSaveBaseline}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Save className="h-3 w-3" /> Baseline
          </button>

          <span className="mx-1 h-4 w-px bg-slate-200" />

          <button
            onClick={() => setShowCritical((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
              showCritical
                ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Flame className="h-3.5 w-3.5" /> Critical Path
          </button>
          <button
            onClick={() => setShowBaseline((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${
              showBaseline
                ? "bg-slate-800 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Layers className="h-3.5 w-3.5" /> Baselines
          </button>
          <button
            onClick={() => setViewMode((v) => (v === "gantt" ? "network" : "gantt"))}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
              viewMode === "network"
                ? "bg-indigo-600 text-white"
                : "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            {viewMode === "network" ? "Back to Gantt Table" : "Card Graph Canvas"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
            {(["day", "week", "month"] as ZoomMode[]).map((z) => (
              <button
                key={z}
                onClick={() => setZoom(z)}
                className={`rounded px-2 py-0.5 font-medium capitalize ${
                  zoom === z ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                }`}
              >
                {z}
              </button>
            ))}
          </div>

          <span className="mx-1 h-4 w-px bg-slate-200" />

          <button
            onClick={() =>
              downloadTextFile(
                `${ws.id}_ProjectLibre.xml`,
                exportToProjectLibreXml(ws),
                "application/xml"
              )
            }
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Export ProjectLibre XML"
          >
            <Download className="h-3.5 w-3.5 text-blue-600" /> XML
          </button>
          <button
            onClick={() => exportWorkspaceToExcel(ws)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Export Excel Workbook"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
          </button>
          <button
            onClick={() => exportProjectPlanPdf(ws)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Export Master Project Plan PDF"
          >
            <FileText className="h-3.5 w-3.5 text-rose-600" /> PDF
          </button>
        </div>
      </div>

      {/* Network Card Graph Canvas OR Gantt Split Table/Timeline */}
      {viewMode === "network" ? (
        <div className="flex-1 overflow-hidden">
          <TaskNetworkCanvas ws={ws} onSelectTask={(id) => setEditingTaskId(id)} />
        </div>
      ) : (
      /* Unified Scroll Container: Left Spreadsheet Table + Draggable Divider + Right Visual Gantt */
      <div
        ref={containerRef}
        className="flex flex-1 overflow-y-auto overflow-x-hidden rounded-lg border border-slate-200 bg-white"
      >
        {/* LEFT SIDE: Direct-Edit Spreadsheet Table */}
        <div
          style={{ width: splitWidth }}
          className="shrink-0 overflow-x-auto border-r border-slate-200"
        >
          <table className="w-full min-w-[680px] border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-slate-50">
              <tr
                style={{ height: HEADER_HEIGHT }}
                className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                <th className="w-6 border-r border-slate-200/70" title="Drag row to move into another phase" />
                <th className="w-12 border-r border-slate-200/70 px-1.5 text-left">WBS</th>
                <th className="min-w-[160px] border-r border-slate-200/70 px-2 text-left">
                  Task Name
                </th>
                <th className="w-24 border-r border-slate-200/70 px-1.5 text-left">Owner</th>
                <th className="w-16 border-r border-slate-200/70 px-1 text-right">
                  Cost ({ws.currency})
                </th>
                <th className="w-12 border-r border-slate-200/70 px-1 text-center">Days</th>
                <th className="w-24 border-r border-slate-200/70 px-1 text-left">Start</th>
                <th className="w-14 border-r border-slate-200/70 px-1 text-left" title="Predecessor WBS (e.g. 1.1)">
                  Pred
                </th>
                <th className="w-11 border-r border-slate-200/70 px-1 text-center">%</th>
                <th className="w-7 px-1" />
              </tr>
            </thead>
            <tbody>
              {visibleTasks.map((task) => {
                const depth = getDepth(task);
                const hasChildren = ws.tasks.some((t) => t.parentId === task.id);
                const isCollapsed = Boolean(collapsed[task.id]);
                const cpm = cpmMap.get(task.id);
                const isCrit = showCritical && cpm?.isCritical && !task.isSummary;
                const isDropHere = dropTarget?.taskId === task.id;
                const dropCls = isDropHere
                  ? dropTarget.position === "above"
                    ? "border-t-2 border-t-blue-600"
                    : dropTarget.position === "inside"
                    ? "bg-blue-100/70 ring-1 ring-inset ring-blue-400"
                    : "border-b-2 border-b-blue-600"
                  : "";

                return (
                  <tr
                    key={task.id}
                    draggable
                    onDragStart={(e) => {
                      setDragRowId(task.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", task.id);
                    }}
                    onDragOver={(e) => {
                      if (!dragRowId || dragRowId === task.id) return;
                      e.preventDefault();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relY = (e.clientY - rect.top) / rect.height;
                      const pos: "above" | "below" | "inside" =
                        task.isSummary && relY > 0.25 && relY < 0.75
                          ? "inside"
                          : relY < 0.5
                          ? "above"
                          : "below";
                      setDropTarget({ taskId: task.id, position: pos });
                    }}
                    onDragLeave={() => {
                      if (dropTarget?.taskId === task.id) setDropTarget(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragRowId && dropTarget) {
                        handleDropRow(dragRowId, task, dropTarget.position);
                      }
                    }}
                    onDragEnd={() => {
                      setDragRowId(null);
                      setDropTarget(null);
                    }}
                    style={{ height: ROW_HEIGHT }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setCtxMenu({ x: e.clientX, y: e.clientY, task });
                    }}
                    className={`group border-b border-slate-100 transition-colors hover:bg-blue-50/40 ${
                      task.isSummary ? "bg-slate-50/80 font-semibold text-slate-900" : "text-slate-700"
                    } ${dragRowId === task.id ? "opacity-40" : ""} ${dropCls}`}
                  >
                    {/* Drag Handle */}
                    <td className="border-r border-slate-100 px-1 text-center cursor-grab text-slate-300 hover:text-slate-600" title="Drag to reorder or move into another phase">
                      <GripVertical className="mx-auto h-3.5 w-3.5" />
                    </td>
                    {/* WBS */}
                    <td className="border-r border-slate-100 px-1.5 font-mono text-[11px] text-slate-500">
                      <input
                        value={task.wbsCode}
                        onChange={(e) => updateTaskInline(task.id, { wbsCode: e.target.value })}
                        className="w-full bg-transparent outline-none focus:rounded focus:bg-blue-50 focus:px-1"
                      />
                    </td>

                    {/* Task Name (Direct inline typing) */}
                    <td className="border-r border-slate-100 px-1.5">
                      <div
                        className="flex items-center gap-1"
                        style={{ paddingLeft: depth * 12 }}
                      >
                        {hasChildren ? (
                          <button
                            onClick={() =>
                              setCollapsed((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                            }
                            className="shrink-0 text-slate-400 hover:text-slate-700"
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        ) : task.isMilestone ? (
                          <Diamond className="h-3 w-3 shrink-0 fill-amber-400 text-amber-600" />
                        ) : (
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              isCrit ? "bg-rose-500" : "bg-blue-500"
                            }`}
                          />
                        )}
                        <input
                          value={task.name}
                          onChange={(e) => updateTaskInline(task.id, { name: e.target.value })}
                          className="w-full bg-transparent py-0.5 text-xs outline-none focus:rounded focus:bg-white focus:px-1 focus:ring-1 focus:ring-blue-400"
                        />
                      </div>
                    </td>

                    {/* Resource Owner */}
                    <td className="border-r border-slate-100 px-1">
                      {task.isSummary ? (
                        <span className="text-slate-300">—</span>
                      ) : (
                        <select
                          value={getPrimaryOwnerId(task.id)}
                          onChange={(e) => setPrimaryOwner(task.id, e.target.value)}
                          className="w-full bg-transparent text-[11px] text-slate-600 outline-none focus:rounded focus:bg-white focus:ring-1 focus:ring-blue-400"
                        >
                          <option value="">—</option>
                          {workMembers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    {/* Task Cost */}
                    <td className="border-r border-slate-100 px-1 text-right">
                      {task.isSummary ? (
                        <span className="font-mono text-[11px] text-slate-500">
                          {Math.round(
                            ws.tasks
                              .filter((k) => k.parentId === task.id)
                              .reduce((sum, k) => sum + calculateTaskPlannedCost(ws, k), 0)
                          ).toLocaleString()}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          value={task.fixedCost || 0}
                          onChange={(e) =>
                            updateTaskInline(task.id, { fixedCost: Number(e.target.value) || 0 })
                          }
                          className="w-14 bg-transparent text-right font-mono text-[11px] text-slate-700 outline-none focus:rounded focus:bg-white focus:ring-1 focus:ring-blue-400"
                        />
                      )}
                    </td>

                    {/* Duration */}
                    <td className="border-r border-slate-100 px-1 text-center">
                      {task.isSummary ? (
                        <span className="text-[11px] text-slate-500">{task.durationDays}d</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          value={task.durationDays}
                          onChange={(e) =>
                            updateTaskInline(task.id, { durationDays: Number(e.target.value) })
                          }
                          className="w-11 bg-transparent text-center font-mono text-[11px] outline-none focus:rounded focus:bg-white focus:ring-1 focus:ring-blue-400"
                        />
                      )}
                    </td>

                    {/* Start Date */}
                    <td className="border-r border-slate-100 px-1">
                      {task.isSummary ? (
                        <span className="px-1 font-mono text-[11px] text-slate-500">
                          {task.startDate.slice(5)}
                        </span>
                      ) : (
                        <input
                          type="date"
                          value={task.startDate}
                          onChange={(e) =>
                            e.target.value && updateTaskInline(task.id, { startDate: e.target.value })
                          }
                          className="w-full bg-transparent font-mono text-[10.5px] text-slate-600 outline-none focus:rounded focus:bg-white focus:ring-1 focus:ring-blue-400"
                        />
                      )}
                    </td>

                    {/* Predecessors (e.g. 1.1) */}
                    <td className="border-r border-slate-100 px-1">
                      {task.isSummary ? (
                        <span className="text-slate-300">—</span>
                      ) : (
                        <input
                          value={getPredDisplay(task.id)}
                          placeholder="e.g. 1.1"
                          onChange={(e) =>
                            setPredInputs((prev) => ({ ...prev, [task.id]: e.target.value }))
                          }
                          onBlur={(e) => commitPredInput(task.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              commitPredInput(task.id, (e.target as HTMLInputElement).value);
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          className="w-full bg-transparent font-mono text-[11px] text-slate-600 outline-none placeholder:text-slate-300 focus:rounded focus:bg-white focus:px-1 focus:ring-1 focus:ring-blue-400"
                        />
                      )}
                    </td>

                    {/* % Complete */}
                    <td className="border-r border-slate-100 px-1 text-center">
                      {task.isSummary ? (
                        <span className="text-[11px] text-slate-500">{task.percentComplete}%</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={task.percentComplete}
                          onChange={(e) =>
                            updateTaskInline(task.id, { percentComplete: Number(e.target.value) })
                          }
                          className="w-10 bg-transparent text-center font-mono text-[11px] outline-none focus:rounded focus:bg-white focus:ring-1 focus:ring-blue-400"
                        />
                      )}
                    </td>

                    {/* Details Drawer Button */}
                    <td className="px-1 text-center">
                      <button
                        onClick={() => setEditingTaskId(task.id)}
                        className="rounded p-1 text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-slate-700 group-hover:opacity-100"
                        title="Edit dependencies, resources & cost"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {/* Inline Quick-Add Row right inside the table */}
              <tr style={{ height: ROW_HEIGHT }} className="border-b border-slate-100 bg-slate-50/40">
                <td className="px-1 text-center text-slate-400">+</td>
                <td colSpan={9} className="px-1.5">
                  <form onSubmit={handleQuickAdd} className="flex items-center">
                    <input
                      value={quickTaskName}
                      onChange={(e) => setQuickTaskName(e.target.value)}
                      placeholder="Type a new task name and press Enter..."
                      className="w-full bg-transparent py-1 text-xs text-slate-700 outline-none placeholder:text-slate-400"
                    />
                  </form>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* DRAGGABLE RESIZER HANDLE */}
        <div
          onMouseDown={() => {
            resizingSplitRef.current = true;
          }}
          className="w-1.5 shrink-0 cursor-col-resize bg-slate-100 transition hover:bg-blue-400"
          title="Drag to resize table / chart split"
        />

        {/* RIGHT SIDE: Clean Visual Gantt Timeline */}
        <div className="relative flex-1 overflow-x-auto bg-white select-none">
          <div style={{ width: timelineWidth }}>
            {/* Two-Tier Calendar Header */}
            <div
              style={{ height: HEADER_HEIGHT }}
              className="sticky top-0 z-20 border-b border-slate-200 bg-slate-50"
            >
              {/* Tier 1: Month Year */}
              <div className="relative h-6 border-b border-slate-200/70">
                {monthGroups.map((m) => (
                  <div
                    key={m.key}
                    style={{ left: m.left, width: m.width }}
                    className="absolute top-0 flex h-full items-center border-r border-slate-200 px-2 text-[11px] font-semibold text-slate-700"
                  >
                    <span className="truncate">{m.label}</span>
                  </div>
                ))}
              </div>
              {/* Tier 2: Crisp Day Numbers / Weeks */}
              <div className="relative h-6">
                {subTicks.map((tk) => (
                  <div
                    key={tk.key}
                    style={{ left: tk.left, width: tk.width }}
                    className={`absolute top-0 flex h-full items-center justify-center border-r border-slate-100 text-[10px] font-medium ${
                      tk.isWeekend ? "bg-slate-200/50 text-slate-400" : "text-slate-500"
                    }`}
                  >
                    {tk.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Bars & SVG Connectors */}
            <div
              className="relative"
              style={{ height: (visibleTasks.length + 1) * ROW_HEIGHT }}
            >
              {/* Weekend / Column Shading */}
              {subTicks.map((tk) => (
                <div
                  key={`col_${tk.key}`}
                  style={{ left: tk.left, width: tk.width }}
                  className={`absolute top-0 bottom-0 border-r border-slate-100 ${
                    tk.isWeekend ? "bg-slate-50" : ""
                  }`}
                />
              ))}

              {/* Today Line */}
              {todayOffset >= 0 && todayOffset <= timelineWidth && (
                <div
                  style={{ left: todayOffset }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-blue-500"
                />
              )}

              {/* Dependency Arrows */}
              <svg
                width={timelineWidth}
                height={(visibleTasks.length + 1) * ROW_HEIGHT}
                className="pointer-events-none absolute inset-0 z-10"
              >
                <defs>
                  <marker id="g-arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" fill="#94a3b8" />
                  </marker>
                  <marker id="g-arr-c" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" fill="#e11d48" />
                  </marker>
                </defs>
                {ws.dependencies.map((dep) => {
                  const pIdx = visibleIndex.get(dep.predecessorId);
                  const sIdx = visibleIndex.get(dep.successorId);
                  if (pIdx === undefined || sIdx === undefined) return null;
                  const pRect = getTaskRect(visibleTasks[pIdx]);
                  const sRect = getTaskRect(visibleTasks[sIdx]);

                  const x1 =
                    dep.type === "SS" || dep.type === "SF" ? pRect.left : pRect.left + pRect.width;
                  const y1 = pIdx * ROW_HEIGHT + ROW_HEIGHT / 2;
                  const x2 =
                    dep.type === "FF" || dep.type === "SF" ? sRect.left + sRect.width : sRect.left;
                  const y2 = sIdx * ROW_HEIGHT + ROW_HEIGHT / 2;

                  const isCritLink =
                    showCritical &&
                    cpmMap.get(dep.predecessorId)?.isCritical &&
                    cpmMap.get(dep.successorId)?.isCritical;

                  const dPath =
                    x2 >= x1 + 8
                      ? `M ${x1} ${y1} H ${x1 + 8} V ${y2} H ${x2}`
                      : `M ${x1} ${y1} H ${x1 + 8} V ${y1 + (y2 > y1 ? 12 : -12)} H ${
                          x2 - 8
                        } V ${y2} H ${x2}`;

                  return (
                    <path
                      key={dep.id}
                      d={dPath}
                      fill="none"
                      stroke={isCritLink ? "#e11d48" : "#cbd5e1"}
                      strokeWidth={isCritLink ? 1.5 : 1.2}
                      markerEnd={isCritLink ? "url(#g-arr-c)" : "url(#g-arr)"}
                    />
                  );
                })}
              </svg>

              {/* Task Rows */}
              {visibleTasks.map((task, idx) => {
                const { left, width } = getTaskRect(task);
                const cpm = cpmMap.get(task.id);
                const isCrit = showCritical && cpm?.isCritical && !task.isSummary;
                const baseLeft = task.baselineStart
                  ? diffDays(minDate, task.baselineStart) * pxPerDay
                  : null;
                const baseWidth =
                  task.baselineStart && task.baselineEnd
                    ? Math.max(8, diffDays(task.baselineStart, task.baselineEnd) * pxPerDay)
                    : null;

                return (
                  <div
                    key={`row_${task.id}`}
                    style={{ top: idx * ROW_HEIGHT, height: ROW_HEIGHT }}
                    className="absolute right-0 left-0 border-b border-slate-100"
                  >
                    {/* Optional Baseline Line */}
                    {showBaseline && !task.isMilestone && baseLeft !== null && baseWidth !== null && (
                      <div
                        style={{ left: baseLeft, width: baseWidth, top: ROW_HEIGHT - 6 }}
                        className="absolute h-1 rounded-full bg-slate-300"
                      />
                    )}

                    {task.isMilestone ? (
                      <div
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setDragState({
                            taskId: task.id,
                            mode: "move",
                            startX: e.clientX,
                            origStart: task.startDate,
                            origDur: 0,
                            deltaDays: 0,
                          });
                        }}
                        style={{ left: left - 6, top: 11 }}
                        className="absolute z-20 flex items-center"
                      >
                        <div
                          className={`h-3.5 w-3.5 rotate-45 cursor-grab border-2 ${
                            isCrit
                              ? "border-rose-600 bg-rose-500"
                              : "border-amber-600 bg-amber-400"
                          }`}
                        />
                        <span className="ml-3 whitespace-nowrap text-[11px] font-medium text-slate-600">
                          {task.name}
                        </span>
                      </div>
                    ) : task.isSummary ? (
                      <div
                        style={{ left, width, top: 13 }}
                        className="absolute z-20 h-2.5 rounded-xs bg-slate-700"
                      >
                        <div
                          style={{ width: `${task.percentComplete}%` }}
                          className="h-full rounded-xs bg-slate-900"
                        />
                      </div>
                    ) : (
                      <>
                        {/* Sleek Draggable Task Bar */}
                        <div
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setCtxMenu({ x: e.clientX, y: e.clientY, task });
                          }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              taskId: task.id,
                              mode: "move",
                              startX: e.clientX,
                              origStart: task.startDate,
                              origDur: task.durationDays,
                              deltaDays: 0,
                            });
                          }}
                          style={{ left, width, top: 8 }}
                          className={`group absolute z-20 h-5 cursor-grab overflow-hidden rounded-sm transition-shadow hover:shadow-sm ${
                            isCrit
                              ? "bg-rose-500/90"
                              : task.status === "Completed"
                              ? "bg-emerald-500/90"
                              : "bg-blue-500/90"
                          }`}
                        >
                          <div
                            style={{ width: `${task.percentComplete}%` }}
                            className={`h-full ${
                              isCrit
                                ? "bg-rose-700/60"
                                : task.status === "Completed"
                                ? "bg-emerald-700/50"
                                : "bg-blue-700/60"
                            }`}
                          />
                          {/* Right Edge Resize Handle */}
                          <div
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              setDragState({
                                taskId: task.id,
                                mode: "resize",
                                startX: e.clientX,
                                origStart: task.startDate,
                                origDur: task.durationDays,
                                deltaDays: 0,
                              });
                            }}
                            className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize bg-black/20 opacity-0 group-hover:opacity-100"
                          />
                        </div>
                        {/* Clean External Label beside the bar */}
                        <span
                          style={{ left: left + width + 8, top: 10 }}
                          className="pointer-events-none absolute z-10 whitespace-nowrap text-[11px] font-medium text-slate-600"
                        >
                          {task.name}
                          {task.percentComplete > 0 ? ` · ${task.percentComplete}%` : ""}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Right-Click Context Menu */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          onClose={() => setCtxMenu(null)}
          items={[
            { label: "Insert Row Above", onClick: () => insertTaskRelative(ctxMenu.task, "above", false, false) },
            { label: "Insert Row Below", onClick: () => insertTaskRelative(ctxMenu.task, "below", false, false) },
            { label: "Add Milestone Below", onClick: () => insertTaskRelative(ctxMenu.task, "below", true, false) },
            { label: "Duplicate Row", onClick: () => insertTaskRelative(ctxMenu.task, "below", false, true) },
            {
              label: "Indent (Make Subtask)",
              divider: true,
              onClick: () => handleIndentOutdent(ctxMenu.task, "indent"),
            },
            {
              label: "Outdent (Move Up Level)",
              onClick: () => handleIndentOutdent(ctxMenu.task, "outdent"),
            },
            {
              label: "Edit Full Details...",
              divider: true,
              onClick: () => setEditingTaskId(ctxMenu.task.id),
            },
            {
              label: "Mark 100% Complete",
              onClick: () => updateTaskInline(ctxMenu.task.id, { percentComplete: 100 }),
            },
            {
              label: "Delete Row",
              danger: true,
              divider: true,
              onClick: () =>
                onUpdate((prev) => ({
                  ...prev,
                  tasks: renumberWbs(prev.tasks.filter((t) => t.id !== ctxMenu.task.id)),
                  dependencies: prev.dependencies.filter(
                    (d) => d.predecessorId !== ctxMenu.task.id && d.successorId !== ctxMenu.task.id
                  ),
                })),
            },
          ]}
        />
      )}

      {/* Advanced Details Modal (Opened via the row's sliders icon) */}
      {editingTask && (
        <TaskDetailsModal
          ws={ws}
          task={editingTask}
          onClose={() => setEditingTaskId(null)}
          onUpdate={onUpdate}
        />
      )}
    </div>
  );
}

function TaskDetailsModal({
  ws,
  task,
  onClose,
  onUpdate,
}: {
  ws: WorkspaceData;
  task: ProjectTask;
  onClose: () => void;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}) {
  const [parentId, setParentId] = useState(task.parentId || "");
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [isMilestone, setIsMilestone] = useState(task.isMilestone);
  const [fixedCost, setFixedCost] = useState(task.fixedCost || 0);
  const [actualCost, setActualCost] = useState(task.actualCost || 0);
  const [crashDurationDays, setCrashDurationDays] = useState(
    task.crashDurationDays ?? Math.max(1, Math.floor(task.durationDays * 0.75))
  );
  const [crashCost, setCrashCost] = useState(task.crashCost ?? 0);
  const [notes, setNotes] = useState(task.notes || "");
  const [newResId, setNewResId] = useState("");
  const [newAlloc, setNewAlloc] = useState(100);

  const taskAssigns = ws.assignments.filter((a) => a.taskId === task.id);

  const handleSave = () => {
    onUpdate((prev) => ({
      ...prev,
      tasks: recalculateSummaryTasks(
        prev.tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                parentId: parentId || null,
                status,
                isMilestone,
                durationDays: isMilestone ? 0 : Math.max(1, t.durationDays),
                endDate: isMilestone ? t.startDate : addDays(t.startDate, Math.max(1, t.durationDays)),
                fixedCost: Number(fixedCost) || 0,
                actualCost: Number(actualCost) || 0,
                crashDurationDays: Number(crashDurationDays) || undefined,
                crashCost: Number(crashCost) || 0,
                notes,
              }
            : t
        )
      ),
    }));
    onClose();
  };

  const handleDelete = () => {
    onUpdate((prev) => ({
      ...prev,
      tasks: recalculateSummaryTasks(prev.tasks.filter((t) => t.id !== task.id)),
      dependencies: prev.dependencies.filter(
        (d) => d.predecessorId !== task.id && d.successorId !== task.id
      ),
      assignments: prev.assignments.filter((a) => a.taskId !== task.id),
    }));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            {task.wbsCode} — {task.name}
          </h3>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
          <div>
            <label className="font-semibold text-slate-600">Parent Phase</label>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5"
            >
              <option value="">None (Top Level)</option>
              {ws.tasks
                .filter((t) => t.id !== task.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.wbsCode} — {t.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-600">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5"
            >
              <option>Not Started</option>
              <option>In Progress</option>
              <option>In Review</option>
              <option>Blocked</option>
              <option>Completed</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-600">Fixed Cost ({ws.currency})</label>
            <input
              type="number"
              value={fixedCost}
              onChange={(e) => setFixedCost(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-600">Actual Cost ({ws.currency})</label>
            <input
              type="number"
              value={actualCost}
              onChange={(e) => setActualCost(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-600">Crash Min Days</label>
            <input
              type="number"
              min={1}
              value={crashDurationDays}
              onChange={(e) => setCrashDurationDays(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-600">Crash Extra Cost</label>
            <input
              type="number"
              value={crashCost}
              onChange={(e) => setCrashCost(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5"
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-2 pt-1">
            <input
              id="ms-chk"
              type="checkbox"
              checked={isMilestone}
              onChange={(e) => setIsMilestone(e.target.checked)}
              className="accent-amber-500"
            />
            <label htmlFor="ms-chk" className="font-semibold text-slate-700">
              Milestone (0 days)
            </label>
          </div>

          {/* Resource Assignments */}
          <div className="sm:col-span-2 rounded-lg bg-slate-50 p-3">
            <div className="font-semibold text-slate-700">Resources</div>
            <div className="mt-1.5 space-y-1">
              {taskAssigns.map((a) => {
                const res = ws.resources.find((r) => r.id === a.resourceId);
                return (
                  <div key={a.id} className="flex items-center justify-between text-xs">
                    <span>
                      {res?.name} ({a.allocationPercent}%)
                    </span>
                    <button
                      onClick={() =>
                        onUpdate((prev) => ({
                          ...prev,
                          assignments: prev.assignments.filter((x) => x.id !== a.id),
                        }))
                      }
                      className="text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-1.5">
              <select
                value={newResId}
                onChange={(e) => setNewResId(e.target.value)}
                className="flex-1 rounded border border-slate-300 bg-white px-2 py-1"
              >
                <option value="">Assign resource...</option>
                {ws.resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={newAlloc}
                onChange={(e) => setNewAlloc(Number(e.target.value))}
                className="w-16 rounded border border-slate-300 bg-white px-2 py-1"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newResId) return;
                  onUpdate((prev) => ({
                    ...prev,
                    assignments: [
                      ...prev.assignments,
                      {
                        id: uid("asg"),
                        taskId: task.id,
                        resourceId: newResId,
                        allocationPercent: newAlloc || 100,
                        actualHours: 0,
                      },
                    ],
                  }));
                  setNewResId("");
                }}
                className="rounded bg-slate-800 px-2.5 py-1 font-semibold text-white"
              >
                Add
              </button>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="font-semibold text-slate-600">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-3">
          <button
            onClick={handleDelete}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="rounded-md bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
