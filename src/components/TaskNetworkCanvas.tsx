"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Download,
  Flame,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { ProjectTask, WorkspaceData } from "@/types/project";
import { calculateCpm, calculateTaskPlannedCost } from "@/lib/cpm";
import { formatCurrency } from "@/lib/dateUtils";
import { exportChartToDoc, exportChartToPdf } from "@/lib/chartExport";

interface TaskNetworkCanvasProps {
  ws: WorkspaceData;
  onSelectTask?: (taskId: string) => void;
}

const CARD_W = 236;
const CARD_H = 128;
const COL_GAP = 76;
const ROW_GAP = 34;
const PAD_X = 44;
const PAD_Y = 40;

function wrapTwoLines(text: string, maxChars = 28): [string, string] {
  const clean = (text || "").trim();
  if (clean.length <= maxChars) return [clean, ""];
  const splitAt = clean.lastIndexOf(" ", maxChars);
  if (splitAt > 8) {
    const line1 = clean.slice(0, splitAt);
    const rest = clean.slice(splitAt + 1);
    return [line1, rest.length > maxChars ? rest.slice(0, maxChars - 1) + "…" : rest];
  }
  return [clean.slice(0, maxChars), clean.slice(maxChars, maxChars * 2 - 1) + (clean.length > maxChars * 2 ? "…" : "")];
}

export default function TaskNetworkCanvas({ ws, onSelectTask }: TaskNetworkCanvasProps) {
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [customPos, setCustomPos] = useState<Record<string, { x: number; y: number }>>({});
  const [draggingCard, setDraggingCard] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const svgContainerRef = useRef<HTMLDivElement>(null);

  const cpmMap = useMemo(
    () => calculateCpm(ws.tasks, ws.dependencies),
    [ws.tasks, ws.dependencies]
  );

  // Filter leaf tasks (optionally only Critical Path)
  const displayedTasks = useMemo(() => {
    const leaves = ws.tasks.filter((t) => !t.isSummary);
    if (!onlyCritical) return leaves;
    return leaves.filter((t) => cpmMap.get(t.id)?.isCritical);
  }, [ws.tasks, cpmMap, onlyCritical]);

  const displayedIdSet = useMemo(
    () => new Set(displayedTasks.map((t) => t.id)),
    [displayedTasks]
  );

  const displayedDeps = useMemo(
    () =>
      ws.dependencies.filter(
        (d) => displayedIdSet.has(d.predecessorId) && displayedIdSet.has(d.successorId)
      ),
    [ws.dependencies, displayedIdSet]
  );

  // Automatic left-to-right topological layered layout
  const autoLayout = useMemo(() => {
    const predsBySucc = new Map<string, string[]>();
    displayedDeps.forEach((d) => {
      predsBySucc.set(d.successorId, [...(predsBySucc.get(d.successorId) || []), d.predecessorId]);
    });

    const colOf = new Map<string, number>();
    const computeCol = (id: string, stack = new Set<string>()): number => {
      if (colOf.has(id)) return colOf.get(id)!;
      if (stack.has(id)) return 0;
      stack.add(id);
      const preds = predsBySucc.get(id) || [];
      const col = preds.length === 0 ? 0 : Math.max(...preds.map((p) => computeCol(p, stack) + 1));
      colOf.set(id, col);
      return col;
    };

    displayedTasks.forEach((t) => computeCol(t.id));

    const buckets = new Map<number, ProjectTask[]>();
    displayedTasks.forEach((t) => {
      const c = colOf.get(t.id) ?? 0;
      buckets.set(c, [...(buckets.get(c) || []), t]);
    });

    const positions = new Map<string, { x: number; y: number }>();
    const sortedCols = Array.from(buckets.keys()).sort((a, b) => a - b);

    // If tasks have no dependencies at all, wrap them in a clean grid (4 columns)
    const hasLinks = displayedDeps.length > 0;
    if (!hasLinks && displayedTasks.length > 6) {
      const cols = 4;
      displayedTasks.forEach((t, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        positions.set(t.id, {
          x: PAD_X + c * (CARD_W + COL_GAP),
          y: PAD_Y + r * (CARD_H + ROW_GAP),
        });
      });
      return positions;
    }

    sortedCols.forEach((col, colIdx) => {
      const list = buckets.get(col) || [];
      list.forEach((t, rowIdx) => {
        positions.set(t.id, {
          x: PAD_X + colIdx * (CARD_W + COL_GAP),
          y: PAD_Y + rowIdx * (CARD_H + ROW_GAP),
        });
      });
    });

    return positions;
  }, [displayedTasks, displayedDeps]);

  const getPos = (id: string) =>
    customPos[id] || autoLayout.get(id) || { x: PAD_X, y: PAD_Y };

  // Compute dynamic SVG canvas bounds
  const { canvasW, canvasH } = useMemo(() => {
    let maxX = 900;
    let maxY = 520;
    displayedTasks.forEach((t) => {
      const p = getPos(t.id);
      maxX = Math.max(maxX, p.x + CARD_W + PAD_X + 40);
      maxY = Math.max(maxY, p.y + CARD_H + PAD_Y + 40);
    });
    return { canvasW: maxX, canvasH: maxY };
  }, [displayedTasks, customPos, autoLayout]);

  const getOwnerName = (taskId: string): string => {
    const a = ws.assignments.find((x) => x.taskId === taskId);
    if (!a) return "Unassigned";
    return ws.resources.find((r) => r.id === a.resourceId)?.name || "Unassigned";
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingCard) return;
    const dx = (e.clientX - draggingCard.startClientX) / zoom;
    const dy = (e.clientY - draggingCard.startClientY) / zoom;
    const moved = Math.abs(dx) > 3 || Math.abs(dy) > 3;
    setCustomPos((prev) => ({
      ...prev,
      [draggingCard.id]: {
        x: Math.max(12, Math.round(draggingCard.origX + dx)),
        y: Math.max(12, Math.round(draggingCard.origY + dy)),
      },
    }));
    if (moved && !draggingCard.moved) {
      setDraggingCard({ ...draggingCard, moved: true });
    }
  };

  const handleMouseUp = () => {
    if (draggingCard && !draggingCard.moved && onSelectTask) {
      onSelectTask(draggingCard.id);
    }
    setDraggingCard(null);
  };

  const exportTableData = () => ({
    tableHeaders: ["WBS", "Task", "Owner", "Start", "End", "Days", "%", "Float", "Critical"],
    tableRows: displayedTasks.map((t) => {
      const m = cpmMap.get(t.id);
      return [
        t.wbsCode,
        t.name,
        getOwnerName(t.id),
        t.startDate,
        t.endDate,
        `${t.durationDays}d`,
        `${t.percentComplete}%`,
        `${m?.totalFloat ?? 0}d`,
        m?.isCritical ? "CRITICAL" : "Slack",
      ];
    }),
  });

  const criticalCount = ws.tasks.filter((t) => !t.isSummary && cpmMap.get(t.id)?.isCritical).length;

  return (
    <div
      className="flex h-full flex-col gap-2"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Canvas Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-800">
            Task Network Card Graph ({displayedTasks.length} cards · {displayedDeps.length} links)
          </span>
          <button
            onClick={() => setOnlyCritical((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              onlyCritical
                ? "bg-rose-600 text-white shadow-2xs"
                : "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            {onlyCritical ? `Showing Critical Path Only (${criticalCount})` : `Only Critical Path (${criticalCount})`}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10))}
            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
            title="Zoom Out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[11px] font-semibold text-slate-600">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.1) * 10) / 10))}
            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
            title="Zoom In"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              setZoom(1);
              setCustomPos({});
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
            title="Auto-arrange & reset zoom"
          >
            <Maximize2 className="h-3 w-3" /> Reset
          </button>

          <span className="mx-1 h-4 w-px bg-slate-200" />

          <button
            onClick={() =>
              exportChartToPdf({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: onlyCritical ? "Critical Path Network Graph" : "Project Task Network Card Graph",
                container: svgContainerRef.current,
                ...exportTableData(),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            onClick={() =>
              exportChartToDoc({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: onlyCritical ? "Critical Path Network Graph" : "Project Task Network Card Graph",
                container: svgContainerRef.current,
                ...exportTableData(),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Download className="h-3.5 w-3.5" /> .doc
          </button>
        </div>
      </div>

      {/* Interactive Dotted Canvas */}
      <div
        ref={svgContainerRef}
        style={{
          backgroundImage: "radial-gradient(#cbd5e1 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
        className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-slate-50 select-none"
      >
        <div
          style={{
            width: canvasW * zoom,
            height: canvasH * zoom,
          }}
        >
          <svg
            width={canvasW}
            height={canvasH}
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "0 0",
            }}
          >
            <defs>
              <marker id="net-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#64748b" />
              </marker>
              <marker id="net-arr-crit" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#e11d48" />
              </marker>
              <filter id="card-shadow" x="-5%" y="-5%" width="110%" height="115%">
                <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#0f172a" floodOpacity="0.08" />
              </filter>
            </defs>

            {/* Curved Bezier Dependency Links */}
            {displayedDeps.map((dep) => {
              const p1 = getPos(dep.predecessorId);
              const p2 = getPos(dep.successorId);
              const x1 = p1.x + CARD_W;
              const y1 = p1.y + CARD_H / 2;
              const x2 = p2.x;
              const y2 = p2.y + CARD_H / 2;
              const dx = Math.max(36, Math.abs(x2 - x1) * 0.45);
              const dPath = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

              const isCritEdge =
                Boolean(cpmMap.get(dep.predecessorId)?.isCritical) &&
                Boolean(cpmMap.get(dep.successorId)?.isCritical);

              const midX = (x1 + x2) / 2;
              const midY = (y1 + y2) / 2;

              return (
                <g key={dep.id}>
                  <path
                    d={dPath}
                    fill="none"
                    stroke={isCritEdge ? "#e11d48" : "#94a3b8"}
                    strokeWidth={isCritEdge ? 2.4 : 1.5}
                    markerEnd={isCritEdge ? "url(#net-arr-crit)" : "url(#net-arr)"}
                  />
                  {(dep.type !== "FS" || dep.lagDays !== 0) && (
                    <g transform={`translate(${midX - 16}, ${midY - 9})`}>
                      <rect width="32" height="16" rx="4" fill="#ffffff" stroke={isCritEdge ? "#fecdd3" : "#cbd5e1"} />
                      <text x="16" y="11" textAnchor="middle" fontSize="9" fontWeight="700" fill={isCritEdge ? "#be123c" : "#475569"}>
                        {dep.type}
                        {dep.lagDays ? `+${dep.lagDays}` : ""}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Task Cards */}
            {displayedTasks.map((task) => {
              const pos = getPos(task.id);
              const cpm = cpmMap.get(task.id);
              const isCrit = Boolean(cpm?.isCritical);
              const owner = getOwnerName(task.id);
              const cost = calculateTaskPlannedCost(ws, task);
              const [line1, line2] = wrapTwoLines(task.name, 29);

              const headerFill = isCrit
                ? "#e11d48"
                : task.isMilestone
                ? "#d97706"
                : task.status === "Completed"
                ? "#059669"
                : "#2563eb";

              const borderStroke = isCrit ? "#e11d48" : "#cbd5e1";

              return (
                <g
                  key={task.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  style={{ cursor: draggingCard?.id === task.id ? "grabbing" : "grab" }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setDraggingCard({
                      id: task.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: pos.x,
                      origY: pos.y,
                      moved: false,
                    });
                  }}
                >
                  {/* Card Body */}
                  <rect
                    width={CARD_W}
                    height={CARD_H}
                    rx="10"
                    fill="#ffffff"
                    stroke={borderStroke}
                    strokeWidth={isCrit ? 2 : 1.2}
                    filter="url(#card-shadow)"
                  />

                  {/* Top Colored Header Strip */}
                  <path
                    d={`M 0 10 Q 0 0 10 0 H ${CARD_W - 10} Q ${CARD_W} 0 ${CARD_W} 10 V 26 H 0 Z`}
                    fill={headerFill}
                  />

                  {/* WBS Number */}
                  <text x="10" y="17" fontSize="11" fontWeight="700" fill="#ffffff">
                    #{task.wbsCode} {task.isMilestone ? "◆ MILESTONE" : ""}
                  </text>

                  {/* Critical / Float Badge */}
                  <text x={CARD_W - 10} y="17" textAnchor="end" fontSize="10" fontWeight="700" fill="#ffffff">
                    {isCrit ? "CRITICAL" : `Float: ${cpm?.totalFloat ?? 0}d`} · {task.percentComplete}%
                  </text>

                  {/* Task Title (2 lines max) */}
                  <text x="10" y="44" fontSize="12" fontWeight="700" fill="#0f172a">
                    {line1}
                  </text>
                  {line2 && (
                    <text x="10" y="58" fontSize="12" fontWeight="700" fill="#0f172a">
                      {line2}
                    </text>
                  )}

                  {/* Owner & Cost */}
                  <text x="10" y={line2 ? 75 : 67} fontSize="10.5" fill="#475569">
                    Owner: {owner.slice(0, 18)}
                  </text>
                  <text x={CARD_W - 10} y={line2 ? 75 : 67} textAnchor="end" fontSize="10.5" fontWeight="600" fill="#0f172a">
                    {formatCurrency(cost, ws.currency)}
                  </text>

                  {/* Dates & Duration */}
                  <text x="10" y={line2 ? 91 : 85} fontSize="10" fill="#64748b">
                    {task.startDate} → {task.endDate}
                  </text>
                  <text x={CARD_W - 10} y={line2 ? 91 : 85} textAnchor="end" fontSize="10" fontWeight="700" fill="#334155">
                    {task.durationDays}d
                  </text>

                  {/* CPM Footer Strip (ES | EF | LS | LF) */}
                  <line x1="0" y1="102" x2={CARD_W} y2="102" stroke="#e2e8f0" strokeWidth="1" />
                  <path
                    d={`M 0 102 H ${CARD_W} V ${CARD_H - 10} Q ${CARD_W} ${CARD_H} ${CARD_W - 10} ${CARD_H} H 10 Q 0 ${CARD_H} 0 ${CARD_H - 10} Z`}
                    fill="#f8fafc"
                  />
                  <text x="10" y="119" fontSize="9.5" fontWeight="600" fill="#475569">
                    ES: {cpm?.es ?? 0}
                  </text>
                  <text x="68" y="119" fontSize="9.5" fontWeight="600" fill="#475569">
                    EF: {cpm?.ef ?? 0}
                  </text>
                  <text x="128" y="119" fontSize="9.5" fontWeight="600" fill="#475569">
                    LS: {cpm?.ls ?? 0}
                  </text>
                  <text x="184" y="119" fontSize="9.5" fontWeight="600" fill="#475569">
                    LF: {cpm?.lf ?? 0}
                  </text>

                  {/* Connection Ports */}
                  <circle cx="0" cy={CARD_H / 2} r="3.5" fill={borderStroke} />
                  <circle cx={CARD_W} cy={CARD_H / 2} r="3.5" fill={borderStroke} />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
