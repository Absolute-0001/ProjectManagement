import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { WorkspaceData } from "@/types/project";
import { calculateCpm, calculateEvm, calculateTaskPlannedCost } from "./cpm";
import { formatCurrency } from "./dateUtils";

type DocWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };

function addSectionHeader(doc: DocWithAutoTable, title: string, y: number): number {
  if (y > 255) {
    doc.addPage();
    y = 20;
  }
  doc.setFillColor(30, 58, 138);
  doc.rect(14, y, 182, 8, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(title, 17, y + 5.6);
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "normal");
  return y + 12;
}

export function exportCharterPdf(ws: WorkspaceData): void {
  const doc = new jsPDF() as DocWithAutoTable;
  const c = ws.charter;

  // Title banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("PROJECT CHARTER", 14, 15);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(`${c.projectTitle || ws.name}   |   Workspace ID: ${ws.id}`, 14, 24);

  doc.setTextColor(30, 41, 59);
  autoTable(doc, {
    startY: 38,
    head: [["Charter Field", "Details"]],
    body: [
      ["Project Title", c.projectTitle || ws.name],
      ["Executive Sponsor", c.sponsor || "—"],
      ["Project Manager", c.projectManager || "—"],
      ["Prepared Date", c.preparedDate || "—"],
      ["Business Case", c.businessCase || "—"],
      ["Measurable Objectives", c.objectives || "—"],
      ["In-Scope Deliverables", c.scopeIn || "—"],
      ["Out-of-Scope", c.scopeOut || "—"],
      ["Constraints", c.constraints || "—"],
      ["Assumptions", c.assumptions || "—"],
      ["Budget Summary", c.budgetSummary || "—"],
      ["Success Criteria", c.successCriteria || "—"],
      ["Formal Approval", `${c.approvedBy || "Pending"} (${c.approvedDate || "—"})`],
    ],
    styles: { fontSize: 9.5, cellPadding: 3 },
    headStyles: { fillColor: [30, 58, 138] },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 48 } },
  });

  doc.save(`${ws.id}_Project_Charter.pdf`);
}

export function exportProjectPlanPdf(ws: WorkspaceData): void {
  const doc = new jsPDF() as DocWithAutoTable;
  const cpm = calculateCpm(ws.tasks, ws.dependencies);
  const evm = calculateEvm(ws);

  // Cover Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 42, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text("MASTER PROJECT MANAGEMENT PLAN", 14, 18);
  doc.setFontSize(12);
  doc.setFont("helvetica", "normal");
  doc.text(ws.name, 14, 27);
  doc.setFontSize(9);
  doc.text(
    `Workspace ID: ${ws.id}  |  Generated: ${new Date().toLocaleDateString()}  |  Sponsor: ${ws.charter.sponsor || "N/A"}  |  PM: ${ws.charter.projectManager || "N/A"}`,
    14,
    35
  );

  let y = 50;
  doc.setTextColor(30, 41, 59);

  // 1. Editable Plan Narrative Sections
  const includedSections = [...ws.planSections]
    .filter((s) => s.includeInPdf)
    .sort((a, b) => a.order - b.order);

  for (const sec of includedSections) {
    y = addSectionHeader(doc, sec.title, y);
    doc.setFontSize(9.5);
    const lines = doc.splitTextToSize(sec.content || "—", 180);
    doc.text(lines, 15, y);
    y += lines.length * 4.8 + 6;
  }

  // 2. Charter Overview
  y = addSectionHeader(doc, "Project Charter Snapshot", y);
  autoTable(doc, {
    startY: y,
    body: [
      ["Business Case", ws.charter.businessCase || "—"],
      ["Objectives", ws.charter.objectives || "—"],
      ["Scope (In / Out)", `IN: ${ws.charter.scopeIn || "—"}\nOUT: ${ws.charter.scopeOut || "—"}`],
      ["Budget Summary", ws.charter.budgetSummary || "—"],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 38 } },
  });
  y = (doc.lastAutoTable?.finalY || y) + 8;

  // 3. WBS, Gantt Schedule & Critical Path
  y = addSectionHeader(doc, "WBS Schedule, Milestones & Critical Path", y);
  autoTable(doc, {
    startY: y,
    head: [["WBS", "Task / Milestone", "Start", "End", "Days", "%", "Float", "Critical"]],
    body: ws.tasks.map((t) => {
      const m = cpm.get(t.id);
      return [
        t.wbsCode,
        t.isMilestone ? `◆ ${t.name}` : t.name,
        t.startDate,
        t.endDate,
        String(t.durationDays),
        `${t.percentComplete}%`,
        m ? `${m.totalFloat}d` : "—",
        m?.isCritical ? "YES" : "",
      ];
    }),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [30, 58, 138] },
  });
  y = (doc.lastAutoTable?.finalY || y) + 8;

  // 4. Cost, Procurement & EVM Summary
  y = addSectionHeader(doc, "Cost Baseline, Earned Value (EVM) & Procurement", y);
  autoTable(doc, {
    startY: y,
    head: [["BAC (Total Budget)", "Planned Value (PV)", "Earned Value (EV)", "Actual Cost (AC)", "CPI", "SPI", "EAC"]],
    body: [[
      formatCurrency(evm.bac, ws.currency),
      formatCurrency(evm.pv, ws.currency),
      formatCurrency(evm.ev, ws.currency),
      formatCurrency(evm.ac, ws.currency),
      evm.cpi.toFixed(2),
      evm.spi.toFixed(2),
      formatCurrency(evm.eac, ws.currency),
    ]],
    styles: { fontSize: 8.5, halign: "center" },
    headStyles: { fillColor: [15, 118, 110] },
  });
  y = (doc.lastAutoTable?.finalY || y) + 6;

  if (ws.procurements.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [["Code", "Procurement Item", "Vendor", "Contract", "Est. Cost", "Actual", "Status"]],
      body: ws.procurements.map((p) => [
        p.code,
        p.item,
        p.vendor,
        p.contractType,
        formatCurrency(p.estimatedCost, ws.currency),
        formatCurrency(p.actualCost, ws.currency),
        p.status,
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [51, 65, 85] },
    });
    y = (doc.lastAutoTable?.finalY || y) + 8;
  }

  // 5. Stakeholders
  if (ws.stakeholders.length > 0) {
    y = addSectionHeader(doc, "Stakeholder Registry", y);
    autoTable(doc, {
      startY: y,
      head: [["Name", "Role", "Org", "Power", "Interest", "Engagement Strategy"]],
      body: ws.stakeholders.map((s) => [
        s.name,
        s.role,
        s.organization,
        String(s.power),
        String(s.interest),
        s.engagementStrategy,
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [30, 58, 138] },
    });
    y = (doc.lastAutoTable?.finalY || y) + 8;
  }

  // 6. Requirements
  if (ws.requirements.length > 0) {
    y = addSectionHeader(doc, "Requirement Registry (RTM)", y);
    autoTable(doc, {
      startY: y,
      head: [["Code", "Requirement", "Category", "Priority", "Method", "Status"]],
      body: ws.requirements.map((r) => [
        r.code,
        r.title,
        r.category,
        r.priority,
        r.verificationMethod,
        r.status,
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [30, 58, 138] },
    });
    y = (doc.lastAutoTable?.finalY || y) + 8;
  }

  // 7. Risks & RBS
  if (ws.risks.length > 0) {
    y = addSectionHeader(doc, "Risk Register & RBS", y);
    autoTable(doc, {
      startY: y,
      head: [["Code", "RBS Category", "Risk", "P×I", "Strategy", "Owner", "Mitigation"]],
      body: ws.risks.map((r) => [
        r.code,
        `${r.rbsCategory} / ${r.rbsSubcategory}`,
        r.title,
        `${r.probability}×${r.impact}=${r.probability * r.impact}`,
        r.responseStrategy,
        r.owner,
        r.mitigationPlan,
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [185, 28, 28] },
    });
    y = (doc.lastAutoTable?.finalY || y) + 8;
  }

  // 8. Quality & Communication Plans
  if (ws.qualityItems.length > 0) {
    y = addSectionHeader(doc, "Quality Management Plan", y);
    autoTable(doc, {
      startY: y,
      head: [["Code", "Type", "Quality Item", "Metric", "Target", "Status"]],
      body: ws.qualityItems.map((q) => [q.code, q.itemType, q.title, q.metric, q.target, q.status]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [30, 58, 138] },
    });
    y = (doc.lastAutoTable?.finalY || y) + 8;
  }

  if (ws.communications.length > 0) {
    y = addSectionHeader(doc, "Communication Management Plan", y);
    autoTable(doc, {
      startY: y,
      head: [["Topic", "Audience", "Channel", "Frequency", "Owner", "Purpose"]],
      body: ws.communications.map((c) => [
        c.topic,
        c.audience,
        c.channel,
        c.frequency,
        c.owner,
        c.purpose,
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [30, 58, 138] },
    });
  }

  // Task cost footnote check (unused helper guard)
  void calculateTaskPlannedCost;

  doc.save(`${ws.id}_Master_Project_Plan.pdf`);
}
