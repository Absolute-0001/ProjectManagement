import { XMLParser } from "fast-xml-parser";
import {
  DependencyType,
  ProjectResource,
  ProjectTask,
  TaskAssignment,
  TaskDependency,
  WorkspaceData,
} from "@/types/project";
import { addDays, diffDays, todayStr, uid } from "./dateUtils";
import { recalculateSummaryTasks } from "./cpm";

export interface ParsedProjectLibreResult {
  projectTitle: string;
  tasks: ProjectTask[];
  dependencies: TaskDependency[];
  resources: ProjectResource[];
  assignments: TaskAssignment[];
  warnings: string[];
}

function parseIsoDurationToDays(dur: string | undefined): number {
  if (!dur) return 1;
  // MSPDI format: PT40H0M0S or P5D
  const hMatch = dur.match(/(\d+(?:\.\d+)?)H/);
  if (hMatch) {
    const hours = parseFloat(hMatch[1]);
    return Math.max(0, Math.round(hours / 8));
  }
  const dMatch = dur.match(/P(\d+)D/);
  if (dMatch) return parseInt(dMatch[1], 10);
  return 1;
}

function toYmd(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const m = String(raw).match(/(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : fallback;
}

function mapMspdiLinkType(typeCode: number | string | undefined): DependencyType {
  const n = Number(typeCode);
  if (n === 0) return "FF";
  if (n === 1) return "FS";
  if (n === 2) return "SF";
  if (n === 3) return "SS";
  return "FS";
}

function mapLinkTypeToMspdi(type: DependencyType): number {
  if (type === "FF") return 0;
  if (type === "FS") return 1;
  if (type === "SF") return 2;
  if (type === "SS") return 3;
  return 1;
}

/**
 * Extracts embedded MSPDI XML from a ProjectLibre .pod file (v1.5.5+)
 * or reads a standard Microsoft Project / ProjectLibre .xml file directly.
 */
export async function parseProjectLibreFile(file: File): Promise<ParsedProjectLibreResult> {
  const warnings: string[] = [];
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Decode Latin1/UTF-8 safely to scan for embedded XML block inside .pod binary stream
  let rawText = new TextDecoder("utf-8", { fatal: false }).decode(bytes);

  let xmlStart = rawText.indexOf("<?xml");
  if (xmlStart === -1) {
    xmlStart = rawText.indexOf("<Project");
  }
  const xmlEnd = rawText.lastIndexOf("</Project>");

  if (xmlStart === -1 || xmlEnd === -1) {
    // Retry with ISO-8859-1 decoding in case binary prefix corrupted UTF-8 scan
    rawText = new TextDecoder("iso-8859-1").decode(bytes);
    xmlStart = rawText.indexOf("<?xml");
    if (xmlStart === -1) xmlStart = rawText.indexOf("<Project");
  }

  const finalEnd = rawText.lastIndexOf("</Project>");
  if (xmlStart === -1 || finalEnd === -1) {
    throw new Error(
      "Could not find embedded MSPDI XML inside this file. If this is a legacy ProjectLibre (<1.5.5) .pod file, open it in ProjectLibre and choose File → Save As → Microsoft Project XML (.xml), then upload the .xml file."
    );
  }

  const xmlContent = rawText.slice(xmlStart, finalEnd + "</Project>".length);

  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: true,
    trimValues: true,
    isArray: (tagName) =>
      ["Task", "PredecessorLink", "Resource", "Assignment"].includes(tagName),
  });

  const parsed = parser.parse(xmlContent);
  const project = parsed?.Project;
  if (!project) {
    throw new Error("Invalid MSPDI XML structure: missing <Project> root element.");
  }

  const projectTitle =
    String(project.Title || project.Name || file.name.replace(/\.(pod|xml)$/i, "")).trim();
  const baseDate = toYmd(project.StartDate, todayStr());

  const rawTasks: Record<string, unknown>[] = project.Tasks?.Task || [];
  const uidToTaskId = new Map<string, string>();
  const levelStack: { level: number; id: string }[] = [];
  const tasks: ProjectTask[] = [];
  const rawPreds: { successorId: string; predUid: string; type: DependencyType; lagDays: number }[] =
    [];

  let seq = 0;
  for (const rt of rawTasks) {
    const taskUid = String(rt.UID ?? "");
    const outlineLevel = Number(rt.OutlineLevel ?? 1);
    const name = String(rt.Name ?? "").trim();

    // Skip MSPDI root summary task (UID 0 / OutlineLevel 0)
    if (taskUid === "0" || outlineLevel === 0 || !name) continue;

    seq++;
    const id = uid("pl_t");
    uidToTaskId.set(taskUid, id);

    while (levelStack.length > 0 && levelStack[levelStack.length - 1].level >= outlineLevel) {
      levelStack.pop();
    }
    const parentId = levelStack.length > 0 ? levelStack[levelStack.length - 1].id : null;
    levelStack.push({ level: outlineLevel, id });

    const startDate = toYmd(String(rt.Start || ""), baseDate);
    let durationDays = parseIsoDurationToDays(String(rt.Duration || ""));
    const endDateRaw = toYmd(String(rt.Finish || ""), addDays(startDate, durationDays));
    if (durationDays === 0 && !rt.Milestone) {
      durationDays = Math.max(0, diffDays(startDate, endDateRaw));
    }
    const isMilestone = Number(rt.Milestone) === 1 || durationDays === 0;
    const isSummary = Number(rt.Summary) === 1;
    const percentComplete = Math.min(100, Math.max(0, Number(rt.PercentComplete ?? 0)));

    const wbsCode = String(rt.WBS || rt.OutlineNumber || seq);
    const fixedCost = Number(rt.FixedCost ?? 0) || 0;
    const actualCost = Number(rt.ActualCost ?? 0) || 0;

    tasks.push({
      id,
      wbsCode,
      parentId,
      name,
      startDate,
      endDate: isMilestone ? startDate : endDateRaw,
      durationDays: isMilestone ? 0 : Math.max(1, durationDays),
      percentComplete,
      isMilestone,
      isSummary,
      baselineStart: startDate,
      baselineEnd: isMilestone ? startDate : endDateRaw,
      fixedCost,
      actualCost,
      status:
        percentComplete >= 100
          ? "Completed"
          : percentComplete > 0
          ? "In Progress"
          : "Not Started",
      notes: rt.Notes ? String(rt.Notes) : undefined,
    });

    const predLinks = (rt.PredecessorLink as Record<string, unknown>[]) || [];
    for (const pl of predLinks) {
      if (pl.PredecessorUID !== undefined) {
        const lagRaw = Number(pl.LinkLag ?? 0);
        // MSPDI LinkLag is in tenths of a minute (4800 = 1 standard 8h day)
        const lagDays = Math.round(lagRaw / 4800);
        rawPreds.push({
          successorId: id,
          predUid: String(pl.PredecessorUID),
          type: mapMspdiLinkType(pl.Type as number | string | undefined),
          lagDays,
        });
      }
    }
  }

  const dependencies: TaskDependency[] = [];
  for (const rp of rawPreds) {
    const predId = uidToTaskId.get(rp.predUid);
    if (predId && predId !== rp.successorId) {
      dependencies.push({
        id: uid("pl_d"),
        predecessorId: predId,
        successorId: rp.successorId,
        type: rp.type,
        lagDays: rp.lagDays,
      });
    }
  }

  const rawResources: Record<string, unknown>[] = project.Resources?.Resource || [];
  const uidToResId = new Map<string, string>();
  const resources: ProjectResource[] = [];

  for (const rr of rawResources) {
    const resUid = String(rr.UID ?? "");
    const name = String(rr.Name ?? "").trim();
    if (resUid === "0" || !name) continue;
    const id = uid("pl_r");
    uidToResId.set(resUid, id);

    const rType = Number(rr.Type ?? 1) === 0 ? "material" : "work";
    const maxUnits = Number(rr.MaxUnits ?? 1);
    const stdRate = Number(rr.StandardRate ?? 75) || 75;
    const otRate = Number(rr.OvertimeRate ?? stdRate * 1.5) || stdRate * 1.5;

    resources.push({
      id,
      name,
      role: String(rr.Group || "Team Member"),
      type: rType,
      maxHoursPerDay: Math.max(1, Math.round(maxUnits * 8)),
      hourlyRate: stdRate,
      overtimeRate: otRate,
      email: rr.EmailAddress ? String(rr.EmailAddress) : undefined,
    });
  }

  const rawAssignments: Record<string, unknown>[] = project.Assignments?.Assignment || [];
  const assignments: TaskAssignment[] = [];
  for (const ra of rawAssignments) {
    const taskId = uidToTaskId.get(String(ra.TaskUID ?? ""));
    const resourceId = uidToResId.get(String(ra.ResourceUID ?? ""));
    if (taskId && resourceId) {
      const units = Number(ra.Units ?? 1);
      assignments.push({
        id: uid("pl_a"),
        taskId,
        resourceId,
        allocationPercent: Math.round(units * 100),
        actualHours: 0,
      });
    }
  }

  if (tasks.length === 0) {
    warnings.push("No tasks were found inside the uploaded ProjectLibre file.");
  }

  return {
    projectTitle,
    tasks: recalculateSummaryTasks(tasks),
    dependencies,
    resources,
    assignments,
    warnings,
  };
}

function escapeXml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates a standard MSPDI XML file that opens natively in ProjectLibre and MS Project.
 */
export function exportToProjectLibreXml(ws: WorkspaceData): string {
  const startDate =
    ws.tasks.length > 0
      ? ws.tasks.reduce((min, t) => (t.startDate < min ? t.startDate : min), ws.tasks[0].startDate)
      : todayStr();

  const taskUidMap = new Map<string, number>();
  ws.tasks.forEach((t, idx) => taskUidMap.set(t.id, idx + 1));

  const resUidMap = new Map<string, number>();
  ws.resources.forEach((r, idx) => resUidMap.set(r.id, idx + 1));

  const getOutlineLevel = (t: ProjectTask): number => {
    let lvl = 1;
    let curr = t.parentId;
    const guard = new Set<string>();
    while (curr && !guard.has(curr)) {
      guard.add(curr);
      lvl++;
      const parent = ws.tasks.find((p) => p.id === curr);
      curr = parent?.parentId ?? null;
    }
    return lvl;
  };

  const tasksXml = ws.tasks
    .map((t, idx) => {
      const taskUid = idx + 1;
      const preds = ws.dependencies
        .filter((d) => d.successorId === t.id)
        .map((d) => {
          const pUid = taskUidMap.get(d.predecessorId);
          if (!pUid) return "";
          return `
        <PredecessorLink>
          <PredecessorUID>${pUid}</PredecessorUID>
          <Type>${mapLinkTypeToMspdi(d.type)}</Type>
          <LinkLag>${(d.lagDays || 0) * 4800}</LinkLag>
        </PredecessorLink>`;
        })
        .join("");

      return `
    <Task>
      <UID>${taskUid}</UID>
      <ID>${taskUid}</ID>
      <Name>${escapeXml(t.name)}</Name>
      <WBS>${escapeXml(t.wbsCode)}</WBS>
      <OutlineLevel>${getOutlineLevel(t)}</OutlineLevel>
      <Start>${t.startDate}T08:00:00</Start>
      <Finish>${t.endDate}T17:00:00</Finish>
      <Duration>PT${(t.isMilestone ? 0 : t.durationDays) * 8}H0M0S</Duration>
      <Milestone>${t.isMilestone ? 1 : 0}</Milestone>
      <Summary>${t.isSummary ? 1 : 0}</Summary>
      <PercentComplete>${t.percentComplete}</PercentComplete>
      <FixedCost>${t.fixedCost || 0}</FixedCost>
      <ActualCost>${t.actualCost || 0}</ActualCost>
      <Notes>${escapeXml(t.notes || "")}</Notes>${preds}
    </Task>`;
    })
    .join("");

  const resourcesXml = ws.resources
    .map((r, idx) => {
      const rUid = idx + 1;
      return `
    <Resource>
      <UID>${rUid}</UID>
      <ID>${rUid}</ID>
      <Name>${escapeXml(r.name)}</Name>
      <Type>${r.type === "material" ? 0 : 1}</Type>
      <Group>${escapeXml(r.role)}</Group>
      <MaxUnits>${(r.maxHoursPerDay || 8) / 8}</MaxUnits>
      <StandardRate>${r.hourlyRate || 0}</StandardRate>
      <OvertimeRate>${r.overtimeRate || 0}</OvertimeRate>
      <EmailAddress>${escapeXml(r.email || "")}</EmailAddress>
    </Resource>`;
    })
    .join("");

  const assignmentsXml = ws.assignments
    .map((a, idx) => {
      const tUid = taskUidMap.get(a.taskId);
      const rUid = resUidMap.get(a.resourceId);
      if (!tUid || !rUid) return "";
      return `
    <Assignment>
      <UID>${idx + 1}</UID>
      <TaskUID>${tUid}</TaskUID>
      <ResourceUID>${rUid}</ResourceUID>
      <Units>${(a.allocationPercent || 100) / 100}</Units>
    </Assignment>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <Name>${escapeXml(ws.name)}</Name>
  <Title>${escapeXml(ws.name)}</Title>
  <CreationDate>${ws.createdAt}</CreationDate>
  <StartDate>${startDate}T08:00:00</StartDate>
  <MinutesPerDay>480</MinutesPerDay>
  <MinutesPerWeek>2400</MinutesPerWeek>
  <DaysPerMonth>20</DaysPerMonth>
  <Tasks>
    <Task>
      <UID>0</UID>
      <ID>0</ID>
      <Name>${escapeXml(ws.name)}</Name>
      <OutlineLevel>0</OutlineLevel>
      <Summary>1</Summary>
    </Task>${tasksXml}
  </Tasks>
  <Resources>${resourcesXml}
  </Resources>
  <Assignments>${assignmentsXml}
  </Assignments>
</Project>`;
}

export function downloadTextFile(filename: string, content: string, mimeType = "application/xml") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
