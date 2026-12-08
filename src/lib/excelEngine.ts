import type ExcelJS from "exceljs";

async function loadExcelJS() {
  const mod = await import("exceljs");
  return mod.default ?? mod;
}
import {
  ProcurementItem,
  ProjectResource,
  ProjectTask,
  Requirement,
  RiskItem,
  Stakeholder,
  WorkspaceData,
} from "@/types/project";
import { calculateCpm, calculateEvm, calculateTaskPlannedCost } from "./cpm";
import { addDays, diffDays, todayStr, uid } from "./dateUtils";

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E3A8A" },
  };
  row.alignment = { vertical: "middle", horizontal: "left" };
  row.height = 24;
}

function autoFitColumns(sheet: ExcelJS.Worksheet) {
  sheet.columns.forEach((col) => {
    let maxLen = 12;
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      const val = cell.value ? String(cell.value) : "";
      maxLen = Math.max(maxLen, Math.min(48, val.length + 3));
    });
    col.width = maxLen;
  });
}

export async function exportWorkspaceToExcel(ws: WorkspaceData): Promise<void> {
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  wb.creator = "PlanForge PM";
  wb.created = new Date();

  const cpm = calculateCpm(ws.tasks, ws.dependencies);
  const evm = calculateEvm(ws);

  // 1. Executive Summary & Charter
  const sCharter = wb.addWorksheet("Charter & Summary");
  sCharter.addRow(["Field", "Value"]);
  styleHeaderRow(sCharter);
  const charterRows = [
    ["Workspace ID", ws.id],
    ["Project Name", ws.name],
    ["Sponsor", ws.charter.sponsor],
    ["Project Manager", ws.charter.projectManager],
    ["Prepared Date", ws.charter.preparedDate],
    ["Business Case", ws.charter.businessCase],
    ["Objectives", ws.charter.objectives],
    ["Scope (In)", ws.charter.scopeIn],
    ["Scope (Out)", ws.charter.scopeOut],
    ["Constraints", ws.charter.constraints],
    ["Assumptions", ws.charter.assumptions],
    ["Budget Summary", ws.charter.budgetSummary],
    ["Budget at Completion (BAC)", evm.bac],
    ["Earned Value (EV)", Math.round(evm.ev)],
    ["Actual Cost (AC)", Math.round(evm.ac)],
    ["CPI", Number(evm.cpi.toFixed(2))],
    ["SPI", Number(evm.spi.toFixed(2))],
  ];
  charterRows.forEach((r) => sCharter.addRow(r));
  autoFitColumns(sCharter);

  // 2. WBS & Gantt Tasks
  const sTasks = wb.addWorksheet("WBS & Gantt");
  sTasks.addRow([
    "WBS",
    "Task Name",
    "Type",
    "Start Date",
    "End Date",
    "Duration (Days)",
    "% Complete",
    "Status",
    "Total Float",
    "Critical Path",
    "Planned Cost",
    "Actual Cost",
  ]);
  styleHeaderRow(sTasks);
  ws.tasks.forEach((t) => {
    const m = cpm.get(t.id);
    sTasks.addRow([
      t.wbsCode,
      t.name,
      t.isSummary ? "Summary" : t.isMilestone ? "Milestone" : "Task",
      t.startDate,
      t.endDate,
      t.durationDays,
      t.percentComplete,
      t.status,
      m ? m.totalFloat : "",
      m?.isCritical ? "CRITICAL" : "",
      Math.round(calculateTaskPlannedCost(ws, t)),
      t.actualCost || 0,
    ]);
  });
  if (ws.tasks.length > 0) {
    const lastRow = ws.tasks.length + 1;
    const sumRow = sTasks.addRow([
      "TOTAL",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      { formula: `SUM(K2:K${lastRow})` },
      { formula: `SUM(L2:L${lastRow})` },
    ]);
    sumRow.font = { bold: true };
  }
  autoFitColumns(sTasks);

  // 3. Milestones
  const sMilestones = wb.addWorksheet("Milestones");
  sMilestones.addRow(["WBS", "Milestone", "Target Date", "Baseline Date", "Status", "% Complete"]);
  styleHeaderRow(sMilestones);
  ws.tasks
    .filter((t) => t.isMilestone)
    .forEach((m) => {
      sMilestones.addRow([
        m.wbsCode,
        m.name,
        m.startDate,
        m.baselineStart || m.startDate,
        m.status,
        m.percentComplete,
      ]);
    });
  autoFitColumns(sMilestones);

  // 4. Stakeholders
  const sStake = wb.addWorksheet("Stakeholders");
  sStake.addRow([
    "Name",
    "Role",
    "Organization",
    "Contact",
    "Power (1-5)",
    "Interest (1-5)",
    "Expectations",
    "Engagement Strategy",
  ]);
  styleHeaderRow(sStake);
  ws.stakeholders.forEach((s) =>
    sStake.addRow([
      s.name,
      s.role,
      s.organization,
      s.contact,
      s.power,
      s.interest,
      s.expectations,
      s.engagementStrategy,
    ])
  );
  autoFitColumns(sStake);

  // 5. Requirements
  const sReq = wb.addWorksheet("Requirements");
  sReq.addRow([
    "Code",
    "Title",
    "Category",
    "Priority",
    "Verification",
    "Status",
    "Acceptance Criteria",
  ]);
  styleHeaderRow(sReq);
  ws.requirements.forEach((r) =>
    sReq.addRow([
      r.code,
      r.title,
      r.category,
      r.priority,
      r.verificationMethod,
      r.status,
      r.acceptanceCriteria,
    ])
  );
  autoFitColumns(sReq);

  // 6. Risks & RBS
  const sRisk = wb.addWorksheet("Risks & RBS");
  sRisk.addRow([
    "Code",
    "RBS Category",
    "Subcategory",
    "Risk Title",
    "Probability (1-5)",
    "Impact (1-5)",
    "Score",
    "Strategy",
    "Owner",
    "Status",
    "Mitigation Plan",
  ]);
  styleHeaderRow(sRisk);
  ws.risks.forEach((r, i) => {
    const rowNum = i + 2;
    sRisk.addRow([
      r.code,
      r.rbsCategory,
      r.rbsSubcategory,
      r.title,
      r.probability,
      r.impact,
      { formula: `E${rowNum}*F${rowNum}` },
      r.responseStrategy,
      r.owner,
      r.status,
      r.mitigationPlan,
    ]);
  });
  autoFitColumns(sRisk);

  // 7. Resources
  const sRes = wb.addWorksheet("Resources");
  sRes.addRow([
    "Name",
    "Role",
    "Type",
    "Department",
    "Max Hrs/Day",
    "Hourly Rate",
    "Overtime Rate",
    "Email",
  ]);
  styleHeaderRow(sRes);
  ws.resources.forEach((r) =>
    sRes.addRow([
      r.name,
      r.role,
      r.type,
      r.department || "",
      r.maxHoursPerDay,
      r.hourlyRate,
      r.overtimeRate,
      r.email || "",
    ])
  );
  autoFitColumns(sRes);

  // 8. Cost & Procurement
  const sProc = wb.addWorksheet("Procurement & Cost");
  sProc.addRow([
    "Code",
    "Item",
    "Vendor",
    "Contract Type",
    "Estimated Cost",
    "Actual Cost",
    "Variance",
    "Status",
    "Due Date",
  ]);
  styleHeaderRow(sProc);
  ws.procurements.forEach((p, i) => {
    const rowNum = i + 2;
    sProc.addRow([
      p.code,
      p.item,
      p.vendor,
      p.contractType,
      p.estimatedCost,
      p.actualCost,
      { formula: `E${rowNum}-F${rowNum}` },
      p.status,
      p.dueDate,
    ]);
  });
  autoFitColumns(sProc);

  // 9. Quality Plan
  const sQual = wb.addWorksheet("Quality Plan");
  sQual.addRow(["Code", "Type", "Title", "Metric", "Target", "Actual", "Owner", "Status"]);
  styleHeaderRow(sQual);
  ws.qualityItems.forEach((q) =>
    sQual.addRow([q.code, q.itemType, q.title, q.metric, q.target, q.actual, q.owner, q.status])
  );
  autoFitColumns(sQual);

  // 10. Communication Plan
  const sComm = wb.addWorksheet("Communication Plan");
  sComm.addRow(["Topic", "Audience", "Channel", "Frequency", "Owner", "Purpose", "Escalation"]);
  styleHeaderRow(sComm);
  ws.communications.forEach((c) =>
    sComm.addRow([
      c.topic,
      c.audience,
      c.channel,
      c.frequency,
      c.owner,
      c.purpose,
      c.escalationPath || "",
    ])
  );
  autoFitColumns(sComm);

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${ws.id}_${ws.name.replace(/[^a-zA-Z0-9_-]/g, "_")}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export type SingleSheetKey =
  | "charter"
  | "plan"
  | "wbs"
  | "milestones"
  | "cpm"
  | "stakeholders"
  | "org"
  | "requirements"
  | "risks"
  | "resources"
  | "resources_members"
  | "resources_other"
  | "cost"
  | "quality"
  | "communication"
  | "bmc"
  | "raci"
  | "swot"
  | "changes"
  | "lessons"
  | "activity";

export async function buildWorkspaceWorkbookBuffer(ws: WorkspaceData): Promise<ArrayBuffer> {
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  wb.creator = "PlanForge PM";
  wb.created = new Date();

  const cpm = calculateCpm(ws.tasks, ws.dependencies);
  const evm = calculateEvm(ws);

  const sCharter = wb.addWorksheet("Charter & Summary");
  sCharter.addRow(["Field", "Value"]);
  styleHeaderRow(sCharter);
  [
    ["Workspace ID", ws.id],
    ["Project Name", ws.name],
    ["Sponsor", ws.charter.sponsor],
    ["Project Manager", ws.charter.projectManager],
    ["Budget at Completion (BAC)", Math.round(evm.bac)],
    ["Earned Value (EV)", Math.round(evm.ev)],
    ["Actual Cost (AC)", Math.round(evm.ac)],
    ["CPI", Number(evm.cpi.toFixed(2))],
    ["SPI", Number(evm.spi.toFixed(2))],
  ].forEach((r) => sCharter.addRow(r));
  autoFitColumns(sCharter);

  const sTasks = wb.addWorksheet("WBS & Gantt");
  sTasks.addRow(["WBS", "Task Name", "Start", "End", "Days", "%", "Status", "Critical", "Planned Cost", "Actual Cost"]);
  styleHeaderRow(sTasks);
  ws.tasks.forEach((t) => {
    const m = cpm.get(t.id);
    sTasks.addRow([t.wbsCode, t.name, t.startDate, t.endDate, t.durationDays, t.percentComplete, t.status, m?.isCritical ? "CRITICAL" : "", Math.round(calculateTaskPlannedCost(ws, t)), t.actualCost || 0]);
  });
  autoFitColumns(sTasks);

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function buildSingleSheetExcelBuffer(
  ws: WorkspaceData,
  key: SingleSheetKey
): Promise<{ buffer: ArrayBuffer; filename: string }> {
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  wb.creator = "PlanForge PM";
  wb.created = new Date();

  const cpm = calculateCpm(ws.tasks, ws.dependencies);
  const evm = calculateEvm(ws);
  let filenameSuffix: string = key;

  if (key === "charter") {
    filenameSuffix = "Project_Charter";
    const s = wb.addWorksheet("Project Charter");
    s.addRow(["Field", "Value"]);
    styleHeaderRow(s);
    const c = ws.charter;
    [
      ["Workspace ID", ws.id],
      ["Project Title", c.projectTitle || ws.name],
      ["Executive Sponsor", c.sponsor],
      ["Project Manager", c.projectManager],
      ["Prepared Date", c.preparedDate],
      ["Business Case", c.businessCase],
      ["Objectives", c.objectives],
      ["In-Scope", c.scopeIn],
      ["Out-of-Scope", c.scopeOut],
      ["Constraints", c.constraints],
      ["Assumptions", c.assumptions],
      ["Budget Summary", c.budgetSummary],
      ["Success Criteria", c.successCriteria],
      ["Approved By", c.approvedBy],
      ["Approved Date", c.approvedDate],
      ...(ws.customCharterFields || []).map((f) => [f.label, f.value]),
    ].forEach((r) => s.addRow(r));
    autoFitColumns(s);
  } else if (key === "plan") {
    filenameSuffix = "Project_Plan";
    const s = wb.addWorksheet("Project Plan");
    s.addRow(["#", "Section Title", "Content", "Include in PDF"]);
    styleHeaderRow(s);
    ws.planSections.forEach((sec, idx) =>
      s.addRow([idx + 1, sec.title, sec.content, sec.includeInPdf ? "Yes" : "No"])
    );
    autoFitColumns(s);
  } else if (key === "wbs") {
    filenameSuffix = "WBS_Registry";
    const s = wb.addWorksheet("WBS Registry");
    s.addRow(["WBS", "Deliverable / Task", "Type", "Start", "End", "Days", "% Complete", "Planned Cost", "Status"]);
    styleHeaderRow(s);
    ws.tasks.forEach((t) =>
      s.addRow([
        t.wbsCode,
        t.name,
        t.isSummary ? "Phase" : t.isMilestone ? "Milestone" : "Work Package",
        t.startDate,
        t.endDate,
        t.durationDays,
        t.percentComplete,
        Math.round(calculateTaskPlannedCost(ws, t)),
        t.status,
      ])
    );
    if (ws.tasks.length > 0) {
      const last = ws.tasks.length + 1;
      const tot = s.addRow(["TOTAL", "", "", "", "", "", "", { formula: `SUM(H2:H${last})` }, ""]);
      tot.font = { bold: true };
    }
    autoFitColumns(s);
  } else if (key === "milestones") {
    filenameSuffix = "Milestones";
    const s = wb.addWorksheet("Milestones");
    s.addRow(["WBS", "Milestone", "Target Date", "Baseline Date", "Status", "% Complete"]);
    styleHeaderRow(s);
    ws.tasks
      .filter((t) => t.isMilestone)
      .forEach((m) =>
        s.addRow([m.wbsCode, m.name, m.startDate, m.baselineStart || m.startDate, m.status, m.percentComplete])
      );
    autoFitColumns(s);
  } else if (key === "cpm") {
    filenameSuffix = "Critical_Path";
    const s = wb.addWorksheet("Critical Path (CPM)");
    s.addRow(["WBS", "Activity", "Duration", "ES", "EF", "LS", "LF", "Total Float", "Free Float", "Critical"]);
    styleHeaderRow(s);
    ws.tasks
      .filter((t) => !t.isSummary)
      .forEach((t) => {
        const m = cpm.get(t.id);
        s.addRow([
          t.wbsCode,
          t.name,
          t.durationDays,
          m?.es ?? 0,
          m?.ef ?? 0,
          m?.ls ?? 0,
          m?.lf ?? 0,
          m?.totalFloat ?? 0,
          m?.freeFloat ?? 0,
          m?.isCritical ? "CRITICAL" : "Slack",
        ]);
      });
    autoFitColumns(s);
  } else if (key === "stakeholders") {
    filenameSuffix = "Stakeholder_Registry";
    const s = wb.addWorksheet("Stakeholders");
    s.addRow(["Name", "Role", "Organization", "Contact", "Power (1-5)", "Interest (1-5)", "Engagement Strategy"]);
    styleHeaderRow(s);
    ws.stakeholders.forEach((st) =>
      s.addRow([st.name, st.role, st.organization, st.contact, st.power, st.interest, st.engagementStrategy])
    );
    autoFitColumns(s);
  } else if (key === "org") {
    filenameSuffix = "Organizational_Chart";
    const s = wb.addWorksheet("Org Chart");
    s.addRow(["Name", "Title", "Department", "Reports To", "Email"]);
    styleHeaderRow(s);
    ws.orgNodes.forEach((n) => {
      const parent = ws.orgNodes.find((p) => p.id === n.parentId);
      s.addRow([n.name, n.title, n.department, parent ? `${parent.name} (${parent.title})` : "Top Level", n.email || ""]);
    });
    autoFitColumns(s);
  } else if (key === "requirements") {
    filenameSuffix = "Requirement_Registry";
    const s = wb.addWorksheet("Requirements");
    s.addRow(["Code", "Requirement Title", "Category", "Priority", "Linked WBS", "Verification", "Status", "Acceptance Criteria"]);
    styleHeaderRow(s);
    ws.requirements.forEach((r) => {
      const task = ws.tasks.find((t) => t.id === r.taskId);
      s.addRow([
        r.code,
        r.title,
        r.category,
        r.priority,
        task ? `${task.wbsCode} ${task.name}` : "",
        r.verificationMethod,
        r.status,
        r.acceptanceCriteria,
      ]);
    });
    autoFitColumns(s);
  } else if (key === "risks") {
    filenameSuffix = "Risk_RBS_Register";
    const s = wb.addWorksheet("Risks & RBS");
    s.addRow(["Code", "RBS Category", "Subcategory", "Risk Title", "Prob (1-5)", "Impact (1-5)", "Score", "Strategy", "Owner", "Status", "Mitigation Plan"]);
    styleHeaderRow(s);
    ws.risks.forEach((r, idx) => {
      const rowNum = idx + 2;
      s.addRow([
        r.code,
        r.rbsCategory,
        r.rbsSubcategory,
        r.title,
        r.probability,
        r.impact,
        { formula: `E${rowNum}*F${rowNum}` },
        r.responseStrategy,
        r.owner,
        r.status,
        r.mitigationPlan,
      ]);
    });
    autoFitColumns(s);
  } else if (key === "resources") {
    filenameSuffix = "Resource_Plan";
    const s = wb.addWorksheet("Resources");
    s.addRow(["Name", "Role", "Type", "Department", "Max Hrs/Day", "Hourly Rate", "Overtime Rate", "Email"]);
    styleHeaderRow(s);
    ws.resources.forEach((r) =>
      s.addRow([r.name, r.role, r.type, r.department || "", r.maxHoursPerDay, r.hourlyRate, r.overtimeRate, r.email || ""])
    );
    autoFitColumns(s);
  } else if (key === "resources_members") {
    filenameSuffix = "Team_Members_Hourly_Rates";
    const s = wb.addWorksheet("Team Members");
    s.addRow(["Name", "Role", "Department", "Max Hrs/Day", "Rate (/hr)", "Overtime Rate (/hr)", "Email"]);
    styleHeaderRow(s);
    ws.resources
      .filter((r) => r.type === "work")
      .forEach((r) =>
        s.addRow([r.name, r.role, r.department || "", r.maxHoursPerDay, r.hourlyRate, r.overtimeRate, r.email || ""])
      );
    autoFitColumns(s);
  } else if (key === "resources_other") {
    filenameSuffix = "Other_Resources_Costs";
    const s = wb.addWorksheet("Other Resources");
    s.addRow(["Resource Name", "Category", "Type", "Quantity", "Unit Cost", "Total Cost", "Notes"]);
    styleHeaderRow(s);
    const others = ws.resources.filter((r) => r.type !== "work");
    others.forEach((r, idx) => {
      const rowNum = idx + 2;
      s.addRow([
        r.name,
        r.role,
        r.type === "material" ? "Material / Equipment" : "Fixed Cost",
        r.quantity ?? 1,
        r.unitCost ?? r.hourlyRate ?? 0,
        { formula: `D${rowNum}*E${rowNum}` },
        r.notes || "",
      ]);
    });
    if (others.length > 0) {
      const last = others.length + 1;
      const tot = s.addRow(["TOTAL", "", "", "", "", { formula: `SUM(F2:F${last})` }, ""]);
      tot.font = { bold: true };
    }
    autoFitColumns(s);
  } else if (key === "cost") {
    filenameSuffix = "Cost_Procurement";
    const s = wb.addWorksheet("Cost & Procurement");
    s.addRow(["Code", "Procurement Item", "Vendor", "Contract Type", "Est. Cost", "Actual Cost", "Variance", "Due Date", "Status"]);
    styleHeaderRow(s);
    ws.procurements.forEach((p, idx) => {
      const rowNum = idx + 2;
      s.addRow([
        p.code,
        p.item,
        p.vendor,
        p.contractType,
        p.estimatedCost,
        p.actualCost,
        { formula: `E${rowNum}-F${rowNum}` },
        p.dueDate,
        p.status,
      ]);
    });
    if (ws.procurements.length > 0) {
      const last = ws.procurements.length + 1;
      const tot = s.addRow([
        "TOTAL",
        "",
        "",
        "",
        { formula: `SUM(E2:E${last})` },
        { formula: `SUM(F2:F${last})` },
        { formula: `SUM(G2:G${last})` },
        "",
        "",
      ]);
      tot.font = { bold: true };
    }
    const sEvm = wb.addWorksheet("EVM Summary");
    sEvm.addRow(["Metric", "Value"]);
    styleHeaderRow(sEvm);
    [
      ["Budget at Completion (BAC)", Math.round(evm.bac)],
      ["Planned Value (PV)", Math.round(evm.pv)],
      ["Earned Value (EV)", Math.round(evm.ev)],
      ["Actual Cost (AC)", Math.round(evm.ac)],
      ["CPI", Number(evm.cpi.toFixed(2))],
      ["SPI", Number(evm.spi.toFixed(2))],
      ["Estimate at Completion (EAC)", Math.round(evm.eac)],
    ].forEach((r) => sEvm.addRow(r));
    autoFitColumns(s);
    autoFitColumns(sEvm);
  } else if (key === "quality") {
    filenameSuffix = "Quality_Plan";
    const s = wb.addWorksheet("Quality Plan");
    s.addRow(["Code", "Type", "Quality Item", "Metric", "Target", "Actual", "Owner", "Status"]);
    styleHeaderRow(s);
    ws.qualityItems.forEach((q) =>
      s.addRow([q.code, q.itemType, q.title, q.metric, q.target, q.actual, q.owner, q.status])
    );
    autoFitColumns(s);
  } else if (key === "communication") {
    filenameSuffix = "Communication_Plan";
    const s = wb.addWorksheet("Communication Plan");
    s.addRow(["Topic", "Audience", "Channel", "Frequency", "Owner", "Purpose", "Escalation"]);
    styleHeaderRow(s);
    ws.communications.forEach((c) =>
      s.addRow([c.topic, c.audience, c.channel, c.frequency, c.owner, c.purpose, c.escalationPath || ""])
    );
    autoFitColumns(s);
  } else if (key === "bmc") {
    filenameSuffix = "Business_Model_Canvas";
    const s = wb.addWorksheet("Business Model Canvas");
    s.addRow(["Building Block", "Details"]);
    styleHeaderRow(s);
    const b = ws.bmc;
    if (b) {
      [
        ["Key Partners", b.keyPartners],
        ["Key Activities", b.keyActivities],
        ["Key Resources", b.keyResources],
        ["Value Propositions", b.valuePropositions],
        ["Customer Relationships", b.customerRelationships],
        ["Channels", b.channels],
        ["Customer Segments", b.customerSegments],
        ["Cost Structure", b.costStructure],
        ["Revenue Streams", b.revenueStreams],
      ].forEach((r) => s.addRow(r));
    }
    autoFitColumns(s);
  } else if (key === "raci") {
    filenameSuffix = "RACI_Matrix";
    const s = wb.addWorksheet("RACI Matrix");
    s.addRow(["WBS", "Task / Deliverable", ...ws.resources.map((r) => r.name || r.role)]);
    styleHeaderRow(s);
    ws.tasks.forEach((t) => {
      const rowMap = ws.raci?.[t.id] || {};
      s.addRow([t.wbsCode, t.name, ...ws.resources.map((r) => rowMap[r.id] || "")]);
    });
    autoFitColumns(s);
  } else if (key === "swot") {
    filenameSuffix = "SWOT_Analysis";
    const s = wb.addWorksheet("SWOT Analysis");
    s.addRow(["Quadrant", "Item", "Impact", "Notes"]);
    styleHeaderRow(s);
    (ws.swot || []).forEach((item) => s.addRow([item.quadrant, item.title, item.impact, item.notes]));
    autoFitColumns(s);
  } else if (key === "changes") {
    filenameSuffix = "Change_Request_Log";
    const s = wb.addWorksheet("Change Requests");
    s.addRow(["Code", "Title", "Requested By", "Date", "Schedule Impact", "Cost Impact", "Status", "Approver"]);
    styleHeaderRow(s);
    (ws.changeRequests || []).forEach((cr) =>
      s.addRow([cr.code, cr.title, cr.requestedBy, cr.requestDate, cr.scheduleImpact, cr.costImpact, cr.status, cr.approver])
    );
    autoFitColumns(s);
  } else if (key === "lessons") {
    filenameSuffix = "Lessons_Learned";
    const s = wb.addWorksheet("Lessons Learned");
    s.addRow(["Code", "Category", "What Happened", "Root Cause", "Recommendation", "Owner"]);
    styleHeaderRow(s);
    (ws.lessons || []).forEach((l) =>
      s.addRow([l.code, l.category, l.whatHappened, l.rootCause, l.recommendation, l.owner])
    );
    autoFitColumns(s);
  } else if (key === "activity") {
    filenameSuffix = "Activity_Audit_Log";
    const s = wb.addWorksheet("Activity Log");
    s.addRow(["Timestamp", "User", "Template", "Action"]);
    styleHeaderRow(s);
    (ws.activityLog || []).forEach((a) =>
      s.addRow([new Date(a.timestamp).toLocaleString(), a.user, a.template, a.action])
    );
    autoFitColumns(s);
  }

  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  return { buffer, filename: `${ws.id}_${filenameSuffix}.xlsx` };
}

export async function exportSingleSheetExcel(
  ws: WorkspaceData,
  key: SingleSheetKey
): Promise<void> {
  const { buffer, filename } = await buildSingleSheetExcelBuffer(ws, key);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function buildCustomTemplateExcelBuffer(
  wsId: string,
  tpl: { name: string; columns: string[]; rows: Record<string, string>[] }
): Promise<{ buffer: ArrayBuffer; filename: string }> {
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  const s = wb.addWorksheet(tpl.name.slice(0, 30) || "Template");
  s.addRow(tpl.columns);
  styleHeaderRow(s);
  tpl.rows.forEach((row) => s.addRow(tpl.columns.map((c) => row[c] || "")));
  autoFitColumns(s);
  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  const safeName = tpl.name.replace(/[^a-zA-Z0-9_-]/g, "_");
  return { buffer, filename: `${wsId}_${safeName}.xlsx` };
}

export async function exportCustomTemplateExcel(
  wsId: string,
  tpl: { name: string; columns: string[]; rows: Record<string, string>[] }
): Promise<void> {
  const { buffer, filename } = await buildCustomTemplateExcelBuffer(wsId, tpl);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Parses ANY user-uploaded .xlsx or .csv file into editable custom template sheet(s),
 * preserving the user's exact column names and rows.
 */
export async function parseUploadedTemplateFile(
  file: File
): Promise<{ name: string; columns: string[]; rows: Record<string, string>[] }[]> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const baseName = file.name.replace(/\.[^.]+$/, "");

  if (ext === "csv") {
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [{ name: baseName, columns: ["Item", "Details"], rows: [] }];

    const splitCsv = (line: string) => {
      const out: string[] = [];
      let curr = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (ch === "," && !inQuotes) {
          out.push(curr.trim());
          curr = "";
        } else curr += ch;
      }
      out.push(curr.trim());
      return out;
    };

    const headers = splitCsv(lines[0]).map((h, i) => h || `Column ${i + 1}`);
    const rows = lines.slice(1).map((line) => {
      const vals = splitCsv(line);
      const rec: Record<string, string> = {};
      headers.forEach((h, i) => (rec[h] = vals[i] || ""));
      return rec;
    });
    return [{ name: baseName, columns: headers, rows: rows.length ? rows : [Object.fromEntries(headers.map((h) => [h, ""]))] }];
  }

  // .xlsx / .xls via ExcelJS
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());

  const sheets: { name: string; columns: string[]; rows: Record<string, string>[] }[] = [];

  wb.worksheets.forEach((sheet, sIdx) => {
    const headers: string[] = [];
    const headerRow = sheet.getRow(1);
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      headers[colNumber] = cellStr(cell.value) || `Col ${colNumber}`;
    });
    const cleanCols = headers.filter(Boolean);
    if (cleanCols.length === 0) return;

    const rows: Record<string, string>[] = [];
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const rec: Record<string, string> = {};
      let hasAny = false;
      for (let c = 1; c < headers.length; c++) {
        const colName = headers[c];
        if (!colName) continue;
        const val = cellStr(row.getCell(c).value);
        if (val) hasAny = true;
        rec[colName] = val;
      }
      if (hasAny) rows.push(rec);
    });

    sheets.push({
      name: wb.worksheets.length === 1 ? baseName : sheet.name || `${baseName}_${sIdx + 1}`,
      columns: cleanCols,
      rows: rows.length ? rows : [Object.fromEntries(cleanCols.map((c) => [c, ""]))],
    });
  });

  if (sheets.length === 0) {
    return [{ name: baseName, columns: ["Field", "Value"], rows: [{ Field: "", Value: "" }] }];
  }
  return sheets;
}

export interface ImportedExcelResult {
  tasks: ProjectTask[];
  stakeholders: Stakeholder[];
  requirements: Requirement[];
  risks: RiskItem[];
  resources: ProjectResource[];
  procurements: ProcurementItem[];
  summary: string;
}

function cellStr(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof val === "object" && "result" in val) {
    return String(val.result ?? "");
  }
  return String(val).trim();
}

export async function importExcelFile(file: File): Promise<ImportedExcelResult> {
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  const buffer = await file.arrayBuffer();
  await wb.xlsx.load(buffer);

  const tasks: ProjectTask[] = [];
  const stakeholders: Stakeholder[] = [];
  const requirements: Requirement[] = [];
  const risks: RiskItem[] = [];
  const resources: ProjectResource[] = [];
  const procurements: ProcurementItem[] = [];

  const base = todayStr();

  wb.worksheets.forEach((sheet) => {
    const sName = sheet.name.toLowerCase();
    const headers: string[] = [];
    sheet.getRow(1).eachCell((cell, colNumber) => {
      headers[colNumber] = cellStr(cell.value).toLowerCase();
    });

    const getByHeader = (row: ExcelJS.Row, candidates: string[]): string => {
      for (let c = 1; c < headers.length; c++) {
        const h = headers[c] || "";
        if (candidates.some((cand) => h.includes(cand))) {
          return cellStr(row.getCell(c).value);
        }
      }
      return "";
    };

    const isTaskSheet =
      sName.includes("gantt") ||
      sName.includes("wbs") ||
      sName.includes("task") ||
      sName.includes("schedule") ||
      (wb.worksheets.length === 1 &&
        headers.some((h) => h && (h.includes("task") || h.includes("start") || h.includes("name"))));

    if (isTaskSheet) {
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const name = getByHeader(row, ["task", "name", "activity", "deliverable"]);
        if (!name || name.toUpperCase() === "TOTAL") return;
        const wbsCode = getByHeader(row, ["wbs", "code", "id"]) || String(tasks.length + 1);
        const startRaw = getByHeader(row, ["start"]);
        const endRaw = getByHeader(row, ["end", "finish"]);
        const durRaw = Number(getByHeader(row, ["duration", "days"])) || 0;
        const startDate = /^\d{4}-\d{2}-\d{2}/.test(startRaw) ? startRaw.slice(0, 10) : base;
        const endDate = /^\d{4}-\d{2}-\d{2}/.test(endRaw)
          ? endRaw.slice(0, 10)
          : addDays(startDate, Math.max(1, durRaw || 5));
        const durationDays = durRaw || Math.max(0, diffDays(startDate, endDate));
        const pct = Math.min(100, Math.max(0, Number(getByHeader(row, ["%", "complete", "progress"])) || 0));
        const typeStr = getByHeader(row, ["type"]).toLowerCase();
        const isMilestone = typeStr.includes("milestone") || durationDays === 0;
        const isSummary = typeStr.includes("summary");

        tasks.push({
          id: uid("xl_t"),
          wbsCode,
          parentId: null,
          name,
          startDate,
          endDate: isMilestone ? startDate : endDate,
          durationDays: isMilestone ? 0 : Math.max(1, durationDays),
          percentComplete: pct,
          isMilestone,
          isSummary,
          baselineStart: startDate,
          baselineEnd: isMilestone ? startDate : endDate,
          fixedCost: Number(getByHeader(row, ["planned cost", "cost", "budget"])) || 0,
          actualCost: Number(getByHeader(row, ["actual cost", "actual"])) || 0,
          status: pct >= 100 ? "Completed" : pct > 0 ? "In Progress" : "Not Started",
        });
      });
    } else if (sName.includes("stakeholder")) {
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const name = getByHeader(row, ["name"]);
        if (!name) return;
        stakeholders.push({
          id: uid("xl_s"),
          name,
          role: getByHeader(row, ["role"]) || "Stakeholder",
          organization: getByHeader(row, ["org", "company"]) || "",
          contact: getByHeader(row, ["contact", "email"]) || "",
          power: Math.min(5, Math.max(1, Number(getByHeader(row, ["power"])) || 3)),
          interest: Math.min(5, Math.max(1, Number(getByHeader(row, ["interest"])) || 3)),
          expectations: getByHeader(row, ["expect"]) || "",
          engagementStrategy: getByHeader(row, ["strategy", "engage"]) || "Keep Informed",
        });
      });
    } else if (sName.includes("requirement")) {
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const title = getByHeader(row, ["title", "requirement", "name"]);
        if (!title) return;
        requirements.push({
          id: uid("xl_rq"),
          code: getByHeader(row, ["code", "id"]) || `REQ-${String(requirements.length + 1).padStart(3, "0")}`,
          title,
          category: "Functional",
          priority: "Must",
          acceptanceCriteria: getByHeader(row, ["criteria", "accept"]) || "",
          verificationMethod: "Test",
          status: "Approved",
        });
      });
    } else if (sName.includes("risk")) {
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const title = getByHeader(row, ["title", "risk", "name"]);
        if (!title) return;
        risks.push({
          id: uid("xl_rk"),
          code: getByHeader(row, ["code", "id"]) || `RSK-${String(risks.length + 1).padStart(3, "0")}`,
          rbsCategory: "Technical",
          rbsSubcategory: getByHeader(row, ["sub"]) || "General",
          title,
          description: getByHeader(row, ["desc"]) || title,
          probability: Math.min(5, Math.max(1, Number(getByHeader(row, ["prob"])) || 3)),
          impact: Math.min(5, Math.max(1, Number(getByHeader(row, ["impact"])) || 3)),
          responseStrategy: "Mitigate",
          mitigationPlan: getByHeader(row, ["mitigat"]) || "",
          contingencyPlan: "",
          owner: getByHeader(row, ["owner"]) || "",
          status: "Open",
        });
      });
    } else if (sName.includes("resource")) {
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const name = getByHeader(row, ["name"]);
        if (!name) return;
        resources.push({
          id: uid("xl_r"),
          name,
          role: getByHeader(row, ["role"]) || "Member",
          type: "work",
          maxHoursPerDay: Number(getByHeader(row, ["max", "hours"])) || 8,
          hourlyRate: Number(getByHeader(row, ["rate", "hourly"])) || 80,
          overtimeRate: Number(getByHeader(row, ["overtime"])) || 120,
          department: getByHeader(row, ["dept", "department"]) || "",
          email: getByHeader(row, ["email"]) || "",
        });
      });
    } else if (sName.includes("procure") || sName.includes("cost")) {
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const item = getByHeader(row, ["item", "name", "desc"]);
        if (!item) return;
        procurements.push({
          id: uid("xl_p"),
          code: getByHeader(row, ["code", "po"]) || `PROC-${procurements.length + 1}`,
          item,
          vendor: getByHeader(row, ["vendor", "supplier"]) || "TBD",
          contractType: "Fixed Price",
          estimatedCost: Number(getByHeader(row, ["est", "budget", "cost"])) || 0,
          actualCost: Number(getByHeader(row, ["actual"])) || 0,
          status: "Planned",
          dueDate: getByHeader(row, ["due", "date"]) || base,
        });
      });
    }
  });

  const parts: string[] = [];
  if (tasks.length) parts.push(`${tasks.length} tasks`);
  if (stakeholders.length) parts.push(`${stakeholders.length} stakeholders`);
  if (requirements.length) parts.push(`${requirements.length} requirements`);
  if (risks.length) parts.push(`${risks.length} risks`);
  if (resources.length) parts.push(`${resources.length} resources`);
  if (procurements.length) parts.push(`${procurements.length} procurements`);

  return {
    tasks,
    stakeholders,
    requirements,
    risks,
    resources,
    procurements,
    summary: parts.length ? `Imported ${parts.join(", ")}.` : "No recognizable project rows found.",
  };
}
