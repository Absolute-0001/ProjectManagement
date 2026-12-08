export type DependencyType = "FS" | "SS" | "FF" | "SF";

export type TaskStatus = "Not Started" | "In Progress" | "In Review" | "Blocked" | "Completed";

export interface ProjectTask {
  id: string;
  wbsCode: string;
  parentId: string | null;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  durationDays: number;
  percentComplete: number; // 0-100
  isMilestone: boolean;
  isSummary: boolean;
  baselineStart?: string;
  baselineEnd?: string;
  fixedCost: number;
  actualCost: number;
  crashDurationDays?: number; // minimum possible duration if crashed
  crashCost?: number; // additional cost to crash to minimum duration
  status: TaskStatus;
  notes?: string;
}

export interface TaskDependency {
  id: string;
  predecessorId: string;
  successorId: string;
  type: DependencyType;
  lagDays: number;
}

export interface ProjectResource {
  id: string;
  name: string;
  role: string;
  type: "work" | "material" | "cost";
  maxHoursPerDay: number;
  hourlyRate: number;
  overtimeRate: number;
  quantity?: number;
  unitCost?: number;
  notes?: string;
  department?: string;
  email?: string;
}

export interface TaskAssignment {
  id: string;
  taskId: string;
  resourceId: string;
  allocationPercent: number; // e.g., 100 = 8h/day
  actualHours: number;
}

export interface ProjectCharter {
  projectTitle: string;
  sponsor: string;
  projectManager: string;
  preparedDate: string;
  businessCase: string;
  objectives: string;
  scopeIn: string;
  scopeOut: string;
  constraints: string;
  assumptions: string;
  budgetSummary: string;
  successCriteria: string;
  approvedBy: string;
  approvedDate: string;
}

export interface ProjectPlanSection {
  id: string;
  key: string;
  title: string;
  content: string;
  includeInPdf: boolean;
  order: number;
}

export interface Stakeholder {
  id: string;
  name: string;
  role: string;
  organization: string;
  contact: string;
  power: number; // 1-5
  interest: number; // 1-5
  expectations: string;
  engagementStrategy: string;
}

export interface OrgNode {
  id: string;
  parentId: string | null;
  name: string;
  title: string;
  department: string;
  email?: string;
  color?: string;
}

export interface Requirement {
  id: string;
  code: string;
  title: string;
  category: "Functional" | "Non-Functional" | "Business" | "Regulatory" | "Technical";
  priority: "Must" | "Should" | "Could" | "Wont";
  stakeholderId?: string;
  taskId?: string;
  acceptanceCriteria: string;
  verificationMethod: "Test" | "Inspection" | "Demonstration" | "Analysis";
  status: "Draft" | "Approved" | "In Progress" | "Verified" | "Deferred";
}

export type RbsCategory = "Technical" | "External" | "Organizational" | "Project Management";

export interface RiskItem {
  id: string;
  code: string;
  rbsCategory: RbsCategory;
  rbsSubcategory: string;
  title: string;
  description: string;
  probability: number; // 1-5
  impact: number; // 1-5
  responseStrategy: "Avoid" | "Mitigate" | "Transfer" | "Accept";
  mitigationPlan: string;
  contingencyPlan: string;
  owner: string;
  taskId?: string;
  status: "Open" | "Monitoring" | "Mitigated" | "Closed";
}

export interface ProcurementItem {
  id: string;
  code: string;
  item: string;
  vendor: string;
  contractType: "Fixed Price" | "Time & Materials" | "Cost Reimbursable";
  estimatedCost: number;
  actualCost: number;
  status: "Planned" | "RFP Sent" | "Contracted" | "Delivered" | "Closed";
  dueDate: string;
  taskId?: string;
  notes?: string;
}

export interface QualityItem {
  id: string;
  code: string;
  itemType: "Standard" | "Checklist" | "Inspection";
  title: string;
  metric: string;
  target: string;
  actual: string;
  taskId?: string;
  owner: string;
  status: "Pending" | "Pass" | "Fail" | "Needs Action";
  notes?: string;
}

export interface CommunicationItem {
  id: string;
  topic: string;
  audience: string;
  channel: "Meeting" | "Email" | "Slack/Teams" | "Dashboard" | "Report";
  frequency: "Daily" | "Weekly" | "Bi-Weekly" | "Monthly" | "Milestone" | "Ad-hoc";
  owner: string;
  purpose: string;
  escalationPath?: string;
}

export interface WorkspaceFile {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  category: "projectlibre" | "excel" | "pdf" | "document" | "other";
  storagePath?: string;
  dataUrl?: string; // local fallback or preview
  notes?: string;
}

export interface WorkspaceComment {
  id: string;
  entityType: "workspace" | "task" | "risk" | "requirement";
  entityId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  user: string;
  template: string;
  action: string;
  timestamp: string;
}

export interface BusinessModelCanvas {
  keyPartners: string;
  keyActivities: string;
  keyResources: string;
  valuePropositions: string;
  customerRelationships: string;
  channels: string;
  customerSegments: string;
  costStructure: string;
  revenueStreams: string;
}

export type RaciRole = "" | "R" | "A" | "C" | "I";

export interface SwotItem {
  id: string;
  quadrant: "Strengths" | "Weaknesses" | "Opportunities" | "Threats";
  title: string;
  impact: "High" | "Medium" | "Low";
  notes: string;
}

export interface ChangeRequest {
  id: string;
  code: string;
  title: string;
  requestedBy: string;
  requestDate: string;
  scheduleImpact: string;
  costImpact: number;
  status: "Pending" | "Approved" | "Rejected" | "Deferred";
  approver: string;
}

export interface LessonItem {
  id: string;
  code: string;
  category: "Schedule" | "Cost" | "Quality" | "Technical" | "Communication" | "Risk";
  whatHappened: string;
  rootCause: string;
  recommendation: string;
  owner: string;
}

export interface PdfAnnotation {
  id: string;
  page: number; // 1-based
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  asFormField?: boolean;
  fieldName?: string;
}

export interface CustomTemplate {
  id: string;
  name: string;
  kind?: "sheet" | "pdf" | "doc";
  category?: string;
  columns: string[];
  rows: Record<string, string>[];
  fileName?: string;
  fileDataUrl?: string; // base64 dataUrl for PDF / DOCX
  docContent?: string; // editable HTML/text for DOCX / DOC templates
  pdfAnnotations?: PdfAnnotation[];
  createdBy: string;
  createdAt: string;
}

export interface TemplatePref {
  label?: string;
  category?: string;
  hidden?: boolean;
  deleted?: boolean;
}

export interface PresenceMember {
  clientId: string;
  name: string;
  color: string;
  activeTab: string;
  lastSeen: number;
}

export interface WorkspaceData {
  id: string; // e.g., PRJ-7X9K-2M4Q
  name: string;
  description: string;
  currency: string;
  createdAt: string;
  updatedAt: string;
  charter: ProjectCharter;
  planSections: ProjectPlanSection[];
  tasks: ProjectTask[];
  dependencies: TaskDependency[];
  resources: ProjectResource[];
  assignments: TaskAssignment[];
  stakeholders: Stakeholder[];
  orgNodes: OrgNode[];
  requirements: Requirement[];
  risks: RiskItem[];
  procurements: ProcurementItem[];
  qualityItems: QualityItem[];
  communications: CommunicationItem[];
  files: WorkspaceFile[];
  comments: WorkspaceComment[];
  bmc?: BusinessModelCanvas;
  raci?: Record<string, Record<string, RaciRole>>; // taskId -> resourceId -> R/A/C/I
  swot?: SwotItem[];
  changeRequests?: ChangeRequest[];
  lessons?: LessonItem[];
  customTemplates?: CustomTemplate[];
  customCharterFields?: { id: string; label: string; value: string }[];
  charterAttachment?: WorkspaceFile;
  categories?: string[];
  templatePrefs?: Record<string, TemplatePref>;
  activityLog?: ActivityLogEntry[];
}

export interface CpmTaskMetrics {
  taskId: string;
  es: number; // Early Start (day offset from project start)
  ef: number; // Early Finish
  ls: number; // Late Start
  lf: number; // Late Finish
  totalFloat: number;
  freeFloat: number;
  isCritical: boolean;
}
