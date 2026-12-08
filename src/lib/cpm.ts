import {
  CpmTaskMetrics,
  ProjectTask,
  TaskDependency,
  WorkspaceData,
} from "@/types/project";
import { diffDays, todayStr } from "./dateUtils";

/**
 * Automatically assigns clean hierarchical WBS numbers (1, 1.1, 1.2, 2, 2.1...)
 * and orders tasks cleanly by parent-child tree order, then rolls up summary dates.
 */
export function renumberWbs(tasks: ProjectTask[]): ProjectTask[] {
  const byId = new Map(tasks.map((t) => [t.id, { ...t }]));
  const childrenMap = new Map<string | null, ProjectTask[]>();

  for (const t of byId.values()) {
    const pKey = t.parentId && byId.has(t.parentId) ? t.parentId : null;
    if (pKey === null) t.parentId = null;
    const arr = childrenMap.get(pKey) || [];
    arr.push(t);
    childrenMap.set(pKey, arr);
  }

  const ordered: ProjectTask[] = [];
  const visited = new Set<string>();

  const walk = (parentId: string | null, prefix: string) => {
    const siblings = childrenMap.get(parentId) || [];
    siblings.forEach((task, idx) => {
      if (visited.has(task.id)) return;
      visited.add(task.id);
      const code = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`;
      task.wbsCode = code;
      const kids = childrenMap.get(task.id) || [];
      task.isSummary = kids.length > 0;
      ordered.push(task);
      if (kids.length > 0) walk(task.id, code);
    });
  };

  walk(null, "");
  // Append any unvisited tasks (cycle safety)
  for (const t of byId.values()) {
    if (!visited.has(t.id)) ordered.push(t);
  }

  return recalculateSummaryTasks(ordered);
}

/**
 * Recalculates WBS summary tasks so their start, end, duration, and % complete
 * always roll up accurately from child leaf tasks.
 */
export function recalculateSummaryTasks(tasks: ProjectTask[]): ProjectTask[] {
  const byId = new Map(tasks.map((t) => [t.id, { ...t }]));
  const childrenMap = new Map<string, ProjectTask[]>();

  for (const t of byId.values()) {
    if (t.parentId && byId.has(t.parentId)) {
      const arr = childrenMap.get(t.parentId) || [];
      arr.push(t);
      childrenMap.set(t.parentId, arr);
    }
  }

  const rollup = (task: ProjectTask) => {
    const kids = childrenMap.get(task.id);
    if (!kids || kids.length === 0) return;
    kids.forEach(rollup);

    let minStart = kids[0].startDate;
    let maxEnd = kids[0].endDate;
    let totalWeight = 0;
    let weightedProgress = 0;

    for (const k of kids) {
      if (k.startDate < minStart) minStart = k.startDate;
      if (k.endDate > maxEnd) maxEnd = k.endDate;
      const w = Math.max(1, k.durationDays);
      totalWeight += w;
      weightedProgress += w * k.percentComplete;
    }

    task.isSummary = true;
    task.startDate = minStart;
    task.endDate = maxEnd;
    task.durationDays = Math.max(0, diffDays(minStart, maxEnd));
    task.percentComplete = totalWeight > 0 ? Math.round(weightedProgress / totalWeight) : 0;
  };

  for (const t of byId.values()) {
    if (!t.parentId) rollup(t);
  }

  return tasks.map((orig) => byId.get(orig.id) || orig);
}

/**
 * Computes Critical Path Method (CPM) metrics (ES, EF, LS, LF, Total Float, Free Float, Critical)
 * for all non-summary tasks using forward and backward passes.
 */
export function calculateCpm(
  tasks: ProjectTask[],
  dependencies: TaskDependency[]
): Map<string, CpmTaskMetrics> {
  const leafTasks = tasks.filter((t) => !t.isSummary);
  const result = new Map<string, CpmTaskMetrics>();
  if (leafTasks.length === 0) return result;

  let projectStart = leafTasks[0].startDate;
  for (const t of leafTasks) {
    if (t.startDate < projectStart) projectStart = t.startDate;
  }

  const taskMap = new Map(leafTasks.map((t) => [t.id, t]));
  const preds = new Map<string, TaskDependency[]>();
  const succs = new Map<string, TaskDependency[]>();

  for (const d of dependencies) {
    if (!taskMap.has(d.predecessorId) || !taskMap.has(d.successorId)) continue;
    preds.set(d.successorId, [...(preds.get(d.successorId) || []), d]);
    succs.set(d.predecessorId, [...(succs.get(d.predecessorId) || []), d]);
  }

  // Topological order (Kahn's algorithm with cycle guard)
  const inDegree = new Map<string, number>();
  for (const t of leafTasks) inDegree.set(t.id, (preds.get(t.id) || []).length);

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topo: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const edge of succs.get(id) || []) {
      const nextDeg = (inDegree.get(edge.successorId) || 1) - 1;
      inDegree.set(edge.successorId, nextDeg);
      if (nextDeg === 0) queue.push(edge.successorId);
    }
  }
  // Include any remaining nodes if there was a cycle
  for (const t of leafTasks) {
    if (!topo.includes(t.id)) topo.push(t.id);
  }

  const es = new Map<string, number>();
  const ef = new Map<string, number>();

  // Forward pass
  for (const id of topo) {
    const t = taskMap.get(id)!;
    const dur = t.isMilestone ? 0 : Math.max(0, t.durationDays);
    let earlyStart = Math.max(0, diffDays(projectStart, t.startDate));

    const incoming = preds.get(id) || [];
    if (incoming.length > 0) {
      let constrained = 0;
      for (const dep of incoming) {
        const pEs = es.get(dep.predecessorId) ?? 0;
        const pEf = ef.get(dep.predecessorId) ?? 0;
        const lag = dep.lagDays || 0;
        if (dep.type === "FS") constrained = Math.max(constrained, pEf + lag);
        else if (dep.type === "SS") constrained = Math.max(constrained, pEs + lag);
        else if (dep.type === "FF") constrained = Math.max(constrained, pEf + lag - dur);
        else if (dep.type === "SF") constrained = Math.max(constrained, pEs + lag - dur);
      }
      earlyStart = constrained;
    }

    es.set(id, earlyStart);
    ef.set(id, earlyStart + dur);
  }

  const projectFinish = Math.max(...Array.from(ef.values()), 0);
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();

  // Backward pass
  for (let i = topo.length - 1; i >= 0; i--) {
    const id = topo[i];
    const t = taskMap.get(id)!;
    const dur = t.isMilestone ? 0 : Math.max(0, t.durationDays);
    const outgoing = succs.get(id) || [];

    let lateFinish = projectFinish;
    if (outgoing.length > 0) {
      lateFinish = Infinity;
      for (const dep of outgoing) {
        const sLs = ls.get(dep.successorId) ?? projectFinish;
        const sLf = lf.get(dep.successorId) ?? projectFinish;
        const lag = dep.lagDays || 0;
        if (dep.type === "FS") lateFinish = Math.min(lateFinish, sLs - lag);
        else if (dep.type === "SS") lateFinish = Math.min(lateFinish, sLs - lag + dur);
        else if (dep.type === "FF") lateFinish = Math.min(lateFinish, sLf - lag);
        else if (dep.type === "SF") lateFinish = Math.min(lateFinish, sLf - lag + dur);
      }
      if (!Number.isFinite(lateFinish)) lateFinish = projectFinish;
    }

    lf.set(id, lateFinish);
    ls.set(id, lateFinish - dur);
  }

  // Float & Criticality
  for (const id of topo) {
    const tEs = es.get(id) ?? 0;
    const tEf = ef.get(id) ?? 0;
    const tLs = ls.get(id) ?? 0;
    const tLf = lf.get(id) ?? 0;
    const totalFloat = Math.round((tLs - tEs) * 10) / 10;

    let freeFloat = projectFinish - tEf;
    const outgoing = succs.get(id) || [];
    if (outgoing.length > 0) {
      freeFloat = Math.min(
        ...outgoing.map((dep) => (es.get(dep.successorId) ?? projectFinish) - tEf - (dep.lagDays || 0))
      );
    }

    result.set(id, {
      taskId: id,
      es: tEs,
      ef: tEf,
      ls: tLs,
      lf: tLf,
      totalFloat,
      freeFloat: Math.max(0, Math.round(freeFloat * 10) / 10),
      isCritical: totalFloat <= 0,
    });
  }

  return result;
}

export interface EvmSummary {
  bac: number; // Budget at Completion (Tasks Labor + Fixed + Procurements)
  pv: number; // Planned Value to date
  ev: number; // Earned Value
  ac: number; // Actual Cost
  sv: number; // Schedule Variance (EV - PV)
  cv: number; // Cost Variance (EV - AC)
  spi: number; // Schedule Performance Index (EV / PV)
  cpi: number; // Cost Performance Index (EV / AC)
  eac: number; // Estimate at Completion
  vac: number; // Variance at Completion (BAC - EAC)
}

export function calculateTaskPlannedCost(ws: WorkspaceData, task: ProjectTask): number {
  if (task.isSummary) return 0;
  const assigns = ws.assignments.filter((a) => a.taskId === task.id);
  const labor = assigns.reduce((sum, a) => {
    const res = ws.resources.find((r) => r.id === a.resourceId);
    if (!res) return sum;
    const hours = task.durationDays * (res.maxHoursPerDay || 8) * (a.allocationPercent / 100);
    return sum + hours * (res.hourlyRate || 0);
  }, 0);
  return labor + (task.fixedCost || 0);
}

export function calculateEvm(ws: WorkspaceData): EvmSummary {
  const today = todayStr();
  let bac = 0;
  let pv = 0;
  let ev = 0;
  let ac = 0;

  for (const t of ws.tasks) {
    if (t.isSummary) continue;
    const planned = calculateTaskPlannedCost(ws, t);
    bac += planned;

    // Planned fraction elapsed by today
    let plannedRatio = 0;
    if (today >= t.endDate) plannedRatio = 1;
    else if (today > t.startDate && t.durationDays > 0) {
      plannedRatio = Math.min(1, Math.max(0, diffDays(t.startDate, today) / t.durationDays));
    }
    pv += planned * plannedRatio;
    ev += planned * ((t.percentComplete || 0) / 100);

    // Actual labor + actual fixed
    const assigns = ws.assignments.filter((a) => a.taskId === t.id);
    const actualLabor = assigns.reduce((sum, a) => {
      const res = ws.resources.find((r) => r.id === a.resourceId);
      return sum + (a.actualHours || 0) * (res?.hourlyRate || 0);
    }, 0);
    ac += actualLabor + (t.actualCost || 0);
  }

  for (const p of ws.procurements) {
    bac += p.estimatedCost || 0;
    if (p.dueDate <= today) pv += p.estimatedCost || 0;
    if (p.status === "Delivered" || p.status === "Closed") ev += p.estimatedCost || 0;
    else if (p.status === "Contracted") ev += (p.estimatedCost || 0) * 0.5;
    ac += p.actualCost || 0;
  }

  const sv = ev - pv;
  const cv = ev - ac;
  const spi = pv > 0 ? ev / pv : 1;
  const cpi = ac > 0 ? ev / ac : 1;
  const eac = cpi > 0 ? bac / cpi : bac;
  const vac = bac - eac;

  return { bac, pv, ev, ac, sv, cv, spi, cpi, eac, vac };
}

export interface CrashCandidate {
  taskId: string;
  wbsCode: string;
  name: string;
  normalDuration: number;
  crashDuration: number;
  maxDaysSaved: number;
  crashCostTotal: number;
  costPerDaySaved: number;
  isCritical: boolean;
}

export function computeCrashingCandidates(ws: WorkspaceData): CrashCandidate[] {
  const cpm = calculateCpm(ws.tasks, ws.dependencies);
  const candidates: CrashCandidate[] = [];

  for (const t of ws.tasks) {
    if (t.isSummary || t.isMilestone) continue;
    const crashDur = t.crashDurationDays ?? Math.max(1, Math.floor(t.durationDays * 0.75));
    const maxDaysSaved = Math.max(0, t.durationDays - crashDur);
    if (maxDaysSaved <= 0) continue;
    const crashCostTotal = t.crashCost ?? Math.round((t.fixedCost || 1500) * 0.3);
    const costPerDaySaved = Math.round(crashCostTotal / maxDaysSaved);
    candidates.push({
      taskId: t.id,
      wbsCode: t.wbsCode,
      name: t.name,
      normalDuration: t.durationDays,
      crashDuration: crashDur,
      maxDaysSaved,
      crashCostTotal,
      costPerDaySaved,
      isCritical: cpm.get(t.id)?.isCritical ?? false,
    });
  }

  return candidates.sort((a, b) => {
    if (a.isCritical !== b.isCritical) return a.isCritical ? -1 : 1;
    return a.costPerDaySaved - b.costPerDaySaved;
  });
}
