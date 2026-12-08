import JSZip from "jszip";
import { WorkspaceData } from "@/types/project";
import {
  SingleSheetKey,
  buildCustomTemplateExcelBuffer,
  buildSingleSheetExcelBuffer,
  buildWorkspaceWorkbookBuffer,
} from "./excelEngine";
import { exportToProjectLibreXml } from "./projectLibre";

const ALL_TEMPLATE_KEYS: SingleSheetKey[] = [
  "charter",
  "plan",
  "wbs",
  "milestones",
  "cpm",
  "stakeholders",
  "org",
  "requirements",
  "risks",
  "resources",
  "resources_members",
  "resources_other",
  "cost",
  "quality",
  "communication",
  "bmc",
  "raci",
  "swot",
  "changes",
  "lessons",
  "activity",
];

export async function downloadAllWorkspaceFilesZip(ws: WorkspaceData): Promise<void> {
  const zip = new JSZip();

  // 1. Master combined Excel workbook
  const masterExcel = await buildWorkspaceWorkbookBuffer(ws);
  zip.file(`${ws.id}_Master_Workbook.xlsx`, masterExcel);

  // 2. ProjectLibre XML schedule
  zip.file(`${ws.id}_ProjectLibre.xml`, exportToProjectLibreXml(ws));

  // 3. Full JSON backup
  zip.file(`${ws.id}_Workspace_Backup.json`, JSON.stringify(ws, null, 2));

  // 4. Individual Excel files for every built-in template
  const tplFolder = zip.folder("templates");
  if (tplFolder) {
    for (const key of ALL_TEMPLATE_KEYS) {
      const { buffer, filename } = await buildSingleSheetExcelBuffer(ws, key);
      tplFolder.file(filename, buffer);
    }

    // 5. Custom user-created templates (Excel, Editable PDF, Editable Doc)
    for (const custom of ws.customTemplates || []) {
      if (custom.kind === "pdf" && custom.fileDataUrl?.startsWith("data:")) {
        const b64 = custom.fileDataUrl.split(",")[1];
        if (b64) tplFolder.file(custom.fileName || `${custom.name}.pdf`, b64, { base64: true });
      } else if (custom.kind === "doc") {
        tplFolder.file(`${custom.name.replace(/[^a-zA-Z0-9_-]/g, "_")}.doc`, custom.docContent || "");
      } else {
        const { buffer, filename } = await buildCustomTemplateExcelBuffer(ws.id, custom);
        tplFolder.file(filename, buffer);
      }
    }
  }

  // 6. Uploaded files (if embedded dataUrl is available)
  const uploadedFolder = zip.folder("uploaded_files");
  if (uploadedFolder && ws.files.length > 0) {
    for (const f of ws.files) {
      if (f.dataUrl && f.dataUrl.startsWith("data:")) {
        const base64 = f.dataUrl.split(",")[1];
        if (base64) uploadedFolder.file(f.name, base64, { base64: true });
      }
    }
  }

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${ws.id}_All_Workspace_Files.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
