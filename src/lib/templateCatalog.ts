export interface BuiltInTemplateDef {
  id: string;
  defaultLabel: string;
  defaultCategory: string;
  format: "PDF" | "XLSX" | "XML";
}

export const BUILT_IN_TEMPLATES: BuiltInTemplateDef[] = [
  { id: "gantt", defaultLabel: "Gantt Chart", defaultCategory: "Core", format: "XML" },
  { id: "plan", defaultLabel: "Project Plan", defaultCategory: "Core", format: "PDF" },
  { id: "charter", defaultLabel: "Project Charter", defaultCategory: "Core", format: "PDF" },
  { id: "wbs", defaultLabel: "WBS Registry", defaultCategory: "Schedule & Scope", format: "XLSX" },
  { id: "milestones", defaultLabel: "Milestones", defaultCategory: "Schedule & Scope", format: "XLSX" },
  { id: "cpm", defaultLabel: "Critical Path", defaultCategory: "Schedule & Scope", format: "XLSX" },
  { id: "requirements", defaultLabel: "Requirements", defaultCategory: "Schedule & Scope", format: "XLSX" },
  { id: "bmc", defaultLabel: "Business Model Canvas", defaultCategory: "Strategy & People", format: "XLSX" },
  { id: "swot", defaultLabel: "SWOT Analysis", defaultCategory: "Strategy & People", format: "XLSX" },
  { id: "raci", defaultLabel: "RACI Matrix", defaultCategory: "Strategy & People", format: "XLSX" },
  { id: "stakeholders", defaultLabel: "Stakeholders", defaultCategory: "Strategy & People", format: "XLSX" },
  { id: "org", defaultLabel: "Org Chart", defaultCategory: "Strategy & People", format: "XLSX" },
  { id: "risks", defaultLabel: "Risks & RBS", defaultCategory: "Risk, Resources & Cost", format: "XLSX" },
  { id: "resources", defaultLabel: "Resources", defaultCategory: "Risk, Resources & Cost", format: "XLSX" },
  { id: "cost", defaultLabel: "Cost & Optimizer", defaultCategory: "Risk, Resources & Cost", format: "XLSX" },
  { id: "quality", defaultLabel: "Quality Plan", defaultCategory: "Governance & Logs", format: "XLSX" },
  { id: "communication", defaultLabel: "Communication", defaultCategory: "Governance & Logs", format: "XLSX" },
  { id: "changes", defaultLabel: "Change Requests", defaultCategory: "Governance & Logs", format: "XLSX" },
  { id: "lessons", defaultLabel: "Lessons Learned", defaultCategory: "Governance & Logs", format: "XLSX" },
  { id: "activity", defaultLabel: "Activity Log", defaultCategory: "Governance & Logs", format: "XLSX" },
];
