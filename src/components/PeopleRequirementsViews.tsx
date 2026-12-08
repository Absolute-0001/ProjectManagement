"use client";

import React, { useState } from "react";
import { Download, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { OrgNode, Requirement, Stakeholder, WorkspaceData } from "@/types/project";
import { uid } from "@/lib/dateUtils";
import { exportSingleSheetExcel } from "@/lib/excelEngine";
import { exportChartToDoc, exportChartToPdf } from "@/lib/chartExport";

interface ViewProps {
  ws: WorkspaceData;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}

const CELL = "border border-slate-200 px-2 py-1";
const HEAD = "border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600";
const INPUT = "w-full bg-transparent text-xs outline-none focus:bg-blue-50/70";

/* ==================== STAKEHOLDER REGISTRY ==================== */
export function StakeholderRegistryView({ ws, onUpdate }: ViewProps) {
  const [showMatrix, setShowMatrix] = useState(false);

  const handleAdd = () => {
    const item: Stakeholder = {
      id: uid("stk"),
      name: "",
      role: "",
      organization: "",
      contact: "",
      power: 3,
      interest: 3,
      expectations: "",
      engagementStrategy: "Keep Informed",
    };
    onUpdate((prev) => ({ ...prev, stakeholders: [...prev.stakeholders, item] }));
  };

  const quad = (hp: boolean, hi: boolean) =>
    ws.stakeholders.filter((s) => (hp ? s.power >= 3 : s.power < 3) && (hi ? s.interest >= 3 : s.interest < 3));

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Stakeholder Registry</span>
          <button
            onClick={handleAdd}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
          <button
            onClick={() => setShowMatrix((v) => !v)}
            className={`rounded px-2.5 py-1 text-xs font-medium ${
              showMatrix ? "bg-slate-800 text-white" : "border border-slate-200 text-slate-600"
            }`}
          >
            {showMatrix ? "Hide Matrix" : "Power/Interest Matrix"}
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              exportChartToPdf({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: "Stakeholder Registry & Power/Interest",
                container: null,
                tableHeaders: ["Name", "Role", "Org", "Power", "Interest", "Strategy"],
                tableRows: ws.stakeholders.map((s) => [s.name, s.role, s.organization, String(s.power), String(s.interest), s.engagementStrategy]),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            onClick={() =>
              exportChartToDoc({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: "Stakeholder Registry & Power/Interest",
                container: null,
                tableHeaders: ["Name", "Role", "Org", "Power", "Interest", "Strategy"],
                tableRows: ws.stakeholders.map((s) => [s.name, s.role, s.organization, String(s.power), String(s.interest), s.engagementStrategy]),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Download className="h-3.5 w-3.5" /> .doc
          </button>
          <button
            onClick={() => exportSingleSheetExcel(ws, "stakeholders")}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> .xlsx
          </button>
        </div>
      </div>

      {showMatrix && (
        <div className="grid gap-2 md:grid-cols-2 text-xs">
          {[
            { label: "High Power / Low Interest — Keep Satisfied", items: quad(true, false), cls: "bg-amber-50 border-amber-200" },
            { label: "High Power / High Interest — Manage Closely", items: quad(true, true), cls: "bg-rose-50 border-rose-200" },
            { label: "Low Power / Low Interest — Monitor", items: quad(false, false), cls: "bg-slate-50 border-slate-200" },
            { label: "Low Power / High Interest — Keep Informed", items: quad(false, true), cls: "bg-blue-50 border-blue-200" },
          ].map((q) => (
            <div key={q.label} className={`rounded-lg border p-2.5 ${q.cls}`}>
              <div className="font-bold text-slate-700">{q.label}</div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {q.items.map((s) => (
                  <span key={s.id} className="rounded bg-white px-2 py-0.5 font-medium text-slate-800 shadow-2xs">
                    {s.name || "Unnamed"} ({s.power},{s.interest})
                  </span>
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
              <th className={HEAD}>Name</th>
              <th className={HEAD}>Role</th>
              <th className={HEAD}>Organization</th>
              <th className={HEAD}>Contact</th>
              <th className={`${HEAD} w-16 text-center`}>Power</th>
              <th className={`${HEAD} w-16 text-center`}>Interest</th>
              <th className={HEAD}>Engagement Strategy</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {ws.stakeholders.map((s, i) => (
              <tr key={s.id} className="hover:bg-blue-50/30">
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                <td className={CELL}>
                  <input value={s.name} placeholder="Name" onChange={(e) => onUpdate((prev) => ({ ...prev, stakeholders: prev.stakeholders.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)) }))} className={`${INPUT} font-medium`} />
                </td>
                <td className={CELL}>
                  <input value={s.role} placeholder="Role" onChange={(e) => onUpdate((prev) => ({ ...prev, stakeholders: prev.stakeholders.map((x) => (x.id === s.id ? { ...x, role: e.target.value } : x)) }))} className={INPUT} />
                </td>
                <td className={CELL}>
                  <input value={s.organization} placeholder="Org" onChange={(e) => onUpdate((prev) => ({ ...prev, stakeholders: prev.stakeholders.map((x) => (x.id === s.id ? { ...x, organization: e.target.value } : x)) }))} className={INPUT} />
                </td>
                <td className={CELL}>
                  <input value={s.contact} placeholder="Email" onChange={(e) => onUpdate((prev) => ({ ...prev, stakeholders: prev.stakeholders.map((x) => (x.id === s.id ? { ...x, contact: e.target.value } : x)) }))} className={INPUT} />
                </td>
                <td className={CELL}>
                  <select value={s.power} onChange={(e) => onUpdate((prev) => ({ ...prev, stakeholders: prev.stakeholders.map((x) => (x.id === s.id ? { ...x, power: Number(e.target.value) } : x)) }))} className={`${INPUT} text-center`}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </td>
                <td className={CELL}>
                  <select value={s.interest} onChange={(e) => onUpdate((prev) => ({ ...prev, stakeholders: prev.stakeholders.map((x) => (x.id === s.id ? { ...x, interest: Number(e.target.value) } : x)) }))} className={`${INPUT} text-center`}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </td>
                <td className={CELL}>
                  <input value={s.engagementStrategy} onChange={(e) => onUpdate((prev) => ({ ...prev, stakeholders: prev.stakeholders.map((x) => (x.id === s.id ? { ...x, engagementStrategy: e.target.value } : x)) }))} className={INPUT} />
                </td>
                <td className={`${CELL} text-center`}>
                  <button onClick={() => onUpdate((prev) => ({ ...prev, stakeholders: prev.stakeholders.filter((x) => x.id !== s.id) }))} className="text-slate-300 hover:text-red-600">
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

/* ==================== ORGANIZATIONAL CHART (TABLE + VISUAL) ==================== */
export function OrgChartView({ ws, onUpdate }: ViewProps) {
  const [viewMode, setViewMode] = useState<"table" | "chart">("table");

  const handleAddNode = (parentId: string | null = null) => {
    const colors = ["#2563eb", "#0f766e", "#4f46e5", "#d97706", "#db2777"];
    const node: OrgNode = {
      id: uid("org"),
      parentId,
      name: "New Member",
      title: "Role",
      department: "Team",
      color: colors[ws.orgNodes.length % colors.length],
    };
    onUpdate((prev) => ({ ...prev, orgNodes: [...prev.orgNodes, node] }));
  };

  const roots = ws.orgNodes.filter((n) => !n.parentId);
  const childrenOf = (id: string) => ws.orgNodes.filter((n) => n.parentId === id);

  const renderTree = (node: OrgNode) => {
    const kids = childrenOf(node.id);
    return (
      <div key={node.id} className="flex flex-col items-center">
        <div
          style={{ borderTopColor: node.color || "#2563eb" }}
          className="w-48 rounded-lg border border-t-4 border-slate-200 bg-white p-2.5 text-xs shadow-2xs"
        >
          <div className="font-bold text-slate-900">{node.name}</div>
          <div className="text-[11px] text-blue-600">{node.title}</div>
          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
            <span>{node.department}</span>
            <button onClick={() => handleAddNode(node.id)} className="font-semibold text-blue-600 hover:underline">
              + Report
            </button>
          </div>
        </div>
        {kids.length > 0 && (
          <div className="mt-3 flex flex-col items-center">
            <div className="h-3 w-px bg-slate-300" />
            <div className="flex gap-5 border-t border-slate-300 pt-3">{kids.map(renderTree)}</div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Organizational Chart</span>
          <button
            onClick={() => handleAddNode(ws.orgNodes[0]?.id || null)}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
          <div className="inline-flex rounded border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button onClick={() => setViewMode("table")} className={`rounded px-2 py-0.5 ${viewMode === "table" ? "bg-white font-semibold shadow-2xs" : "text-slate-500"}`}>
              Sheet
            </button>
            <button onClick={() => setViewMode("chart")} className={`rounded px-2 py-0.5 ${viewMode === "chart" ? "bg-white font-semibold shadow-2xs" : "text-slate-500"}`}>
              Visual Chart
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              exportChartToPdf({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: "Organizational Chart",
                container: null,
                tableHeaders: ["Name", "Title", "Department", "Reports To", "Email"],
                tableRows: ws.orgNodes.map((n) => [
                  n.name,
                  n.title,
                  n.department,
                  ws.orgNodes.find((p) => p.id === n.parentId)?.name || "Top Level",
                  n.email || "",
                ]),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            onClick={() =>
              exportChartToDoc({
                workspaceId: ws.id,
                projectName: ws.name,
                chartTitle: "Organizational Chart",
                container: null,
                tableHeaders: ["Name", "Title", "Department", "Reports To", "Email"],
                tableRows: ws.orgNodes.map((n) => [
                  n.name,
                  n.title,
                  n.department,
                  ws.orgNodes.find((p) => p.id === n.parentId)?.name || "Top Level",
                  n.email || "",
                ]),
              })
            }
            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Download className="h-3.5 w-3.5" /> .doc
          </button>
          <button
            onClick={() => exportSingleSheetExcel(ws, "org")}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> .xlsx
          </button>
        </div>
      </div>

      {viewMode === "chart" ? (
        <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-6">
          <div className="flex min-w-max justify-center gap-8">{roots.map(renderTree)}</div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${HEAD} w-9 text-center`}>#</th>
                <th className={HEAD}>Name</th>
                <th className={HEAD}>Title</th>
                <th className={HEAD}>Department</th>
                <th className={HEAD}>Reports To</th>
                <th className={HEAD}>Email</th>
                <th className={`${HEAD} w-9`} />
              </tr>
            </thead>
            <tbody>
              {ws.orgNodes.map((n, i) => (
                <tr key={n.id} className="hover:bg-blue-50/30">
                  <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                  <td className={CELL}>
                    <input value={n.name} onChange={(e) => onUpdate((prev) => ({ ...prev, orgNodes: prev.orgNodes.map((x) => (x.id === n.id ? { ...x, name: e.target.value } : x)) }))} className={`${INPUT} font-medium`} />
                  </td>
                  <td className={CELL}>
                    <input value={n.title} onChange={(e) => onUpdate((prev) => ({ ...prev, orgNodes: prev.orgNodes.map((x) => (x.id === n.id ? { ...x, title: e.target.value } : x)) }))} className={INPUT} />
                  </td>
                  <td className={CELL}>
                    <input value={n.department} onChange={(e) => onUpdate((prev) => ({ ...prev, orgNodes: prev.orgNodes.map((x) => (x.id === n.id ? { ...x, department: e.target.value } : x)) }))} className={INPUT} />
                  </td>
                  <td className={CELL}>
                    <select value={n.parentId || ""} onChange={(e) => onUpdate((prev) => ({ ...prev, orgNodes: prev.orgNodes.map((x) => (x.id === n.id ? { ...x, parentId: e.target.value || null } : x)) }))} className={INPUT}>
                      <option value="">Top Level</option>
                      {ws.orgNodes.filter((p) => p.id !== n.id).map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.title})</option>
                      ))}
                    </select>
                  </td>
                  <td className={CELL}>
                    <input value={n.email || ""} onChange={(e) => onUpdate((prev) => ({ ...prev, orgNodes: prev.orgNodes.map((x) => (x.id === n.id ? { ...x, email: e.target.value } : x)) }))} className={INPUT} />
                  </td>
                  <td className={`${CELL} text-center`}>
                    <button onClick={() => onUpdate((prev) => ({ ...prev, orgNodes: prev.orgNodes.filter((x) => x.id !== n.id).map((x) => (x.parentId === n.id ? { ...x, parentId: n.parentId } : x)) }))} className="text-slate-300 hover:text-red-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ==================== REQUIREMENT REGISTRY (RTM) ==================== */
export function RequirementRegistryView({ ws, onUpdate }: ViewProps) {
  const handleAdd = () => {
    const req: Requirement = {
      id: uid("req"),
      code: `REQ-${String(ws.requirements.length + 1).padStart(3, "0")}`,
      title: "",
      category: "Functional",
      priority: "Must",
      acceptanceCriteria: "",
      verificationMethod: "Test",
      status: "Draft",
    };
    onUpdate((prev) => ({ ...prev, requirements: [...prev.requirements, req] }));
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">Requirement Registry</span>
          <button
            onClick={handleAdd}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Row
          </button>
        </div>
        <button
          onClick={() => exportSingleSheetExcel(ws, "requirements")}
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
              <th className={`${HEAD} w-24`}>Code</th>
              <th className={HEAD}>Requirement</th>
              <th className={`${HEAD} w-28`}>Category</th>
              <th className={`${HEAD} w-20`}>Priority</th>
              <th className={`${HEAD} w-40`}>Linked WBS</th>
              <th className={`${HEAD} w-28`}>Verification</th>
              <th className={`${HEAD} w-28`}>Status</th>
              <th className={HEAD}>Acceptance Criteria</th>
              <th className={`${HEAD} w-9`} />
            </tr>
          </thead>
          <tbody>
            {ws.requirements.map((r, i) => (
              <tr key={r.id} className="hover:bg-blue-50/30">
                <td className={`${CELL} bg-slate-50 text-center font-mono text-[11px] text-slate-400`}>{i + 1}</td>
                <td className={`${CELL} font-mono font-semibold text-teal-700`}>
                  <input value={r.code} onChange={(e) => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.map((x) => (x.id === r.id ? { ...x, code: e.target.value } : x)) }))} className={INPUT} />
                </td>
                <td className={CELL}>
                  <input value={r.title} placeholder="Requirement title" onChange={(e) => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.map((x) => (x.id === r.id ? { ...x, title: e.target.value } : x)) }))} className={`${INPUT} font-medium`} />
                </td>
                <td className={CELL}>
                  <select value={r.category} onChange={(e) => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.map((x) => (x.id === r.id ? { ...x, category: e.target.value as Requirement["category"] } : x)) }))} className={INPUT}>
                    <option>Functional</option>
                    <option>Non-Functional</option>
                    <option>Business</option>
                    <option>Regulatory</option>
                    <option>Technical</option>
                  </select>
                </td>
                <td className={CELL}>
                  <select value={r.priority} onChange={(e) => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.map((x) => (x.id === r.id ? { ...x, priority: e.target.value as Requirement["priority"] } : x)) }))} className={INPUT}>
                    <option value="Must">Must</option>
                    <option value="Should">Should</option>
                    <option value="Could">Could</option>
                    <option value="Wont">Won&apos;t</option>
                  </select>
                </td>
                <td className={CELL}>
                  <select value={r.taskId || ""} onChange={(e) => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.map((x) => (x.id === r.id ? { ...x, taskId: e.target.value || undefined } : x)) }))} className={INPUT}>
                    <option value="">—</option>
                    {ws.tasks.map((t) => <option key={t.id} value={t.id}>{t.wbsCode} {t.name}</option>)}
                  </select>
                </td>
                <td className={CELL}>
                  <select value={r.verificationMethod} onChange={(e) => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.map((x) => (x.id === r.id ? { ...x, verificationMethod: e.target.value as Requirement["verificationMethod"] } : x)) }))} className={INPUT}>
                    <option>Test</option>
                    <option>Inspection</option>
                    <option>Demonstration</option>
                    <option>Analysis</option>
                  </select>
                </td>
                <td className={CELL}>
                  <select value={r.status} onChange={(e) => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.map((x) => (x.id === r.id ? { ...x, status: e.target.value as Requirement["status"] } : x)) }))} className={INPUT}>
                    <option>Draft</option>
                    <option>Approved</option>
                    <option>In Progress</option>
                    <option>Verified</option>
                    <option>Deferred</option>
                  </select>
                </td>
                <td className={CELL}>
                  <input value={r.acceptanceCriteria} onChange={(e) => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.map((x) => (x.id === r.id ? { ...x, acceptanceCriteria: e.target.value } : x)) }))} className={INPUT} />
                </td>
                <td className={`${CELL} text-center`}>
                  <button onClick={() => onUpdate((prev) => ({ ...prev, requirements: prev.requirements.filter((x) => x.id !== r.id) }))} className="text-slate-300 hover:text-red-600">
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
