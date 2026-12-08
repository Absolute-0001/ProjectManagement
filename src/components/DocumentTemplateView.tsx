"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Download,
  Edit3,
  FileText,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { CustomTemplate, PdfAnnotation, WorkspaceData } from "@/types/project";
import { uid } from "@/lib/dateUtils";

interface DocumentTemplateViewProps {
  ws: WorkspaceData;
  template: CustomTemplate;
  onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData, logAction?: string) => void;
  onDeleteTemplate: (id: string) => void;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2) || "0f", 16) / 255;
  const g = parseInt(clean.slice(2, 4) || "17", 16) / 255;
  const b = parseInt(clean.slice(4, 6) || "2a", 16) / 255;
  return [r, g, b];
}

export default function DocumentTemplateView({
  template,
  onUpdate,
  onDeleteTemplate,
}: DocumentTemplateViewProps) {
  if (template.kind === "pdf") {
    return (
      <PdfTemplateEditor
        template={template}
        onUpdate={onUpdate}
        onDeleteTemplate={onDeleteTemplate}
      />
    );
  }
  return (
    <DocTemplateEditor
      template={template}
      onUpdate={onUpdate}
      onDeleteTemplate={onDeleteTemplate}
    />
  );
}

/* ==================== INTERACTIVE PDF VIEWER & EDITOR ==================== */
function PdfTemplateEditor({
  template,
  onUpdate,
  onDeleteTemplate,
}: Omit<DocumentTemplateViewProps, "ws">) {
  const [editOpen, setEditOpen] = useState(true);
  const [blobUrl, setBlobUrl] = useState<string>("");
  const [pageCount, setPageCount] = useState(1);
  const [formFields, setFormFields] = useState<{ name: string; value: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // New overlay / fillable field controls
  const [pageNum, setPageNum] = useState(1);
  const [posX, setPosX] = useState(60);
  const [posY, setPosY] = useState(700);
  const [fontSize, setFontSize] = useState(12);
  const [color, setColor] = useState("#0f172a");
  const [textVal, setTextVal] = useState("");
  const [asFormField, setAsFormField] = useState(false);
  const [fieldName, setFieldName] = useState("");

  const annotations = template.pdfAnnotations || [];

  const patchTemplate = (fn: (t: CustomTemplate) => CustomTemplate, logAction?: string) => {
    onUpdate(
      (prev) => ({
        ...prev,
        customTemplates: (prev.customTemplates || []).map((t) =>
          t.id === template.id ? fn(t) : t
        ),
      }),
      logAction
    );
  };

  // Load PDF bytes into Blob URL for preview + inspect page count & AcroForm fields
  useEffect(() => {
    let url = "";
    let cancelled = false;
    (async () => {
      if (!template.fileDataUrl) return;
      try {
        const bytes = dataUrlToUint8Array(template.fileDataUrl);
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const blob = new Blob([copy.buffer], { type: "application/pdf" });
        url = URL.createObjectURL(blob);
        if (!cancelled) setBlobUrl(url);

        const { PDFDocument } = await import("pdf-lib");
        const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        if (!cancelled) setPageCount(pdfDoc.getPageCount());

        try {
          const form = pdfDoc.getForm();
          const fields = form.getFields();
          const extracted: { name: string; value: string }[] = [];
          fields.forEach((f) => {
            const name = f.getName();
            let val = "";
            try {
              const tf = form.getTextField(name);
              val = tf.getText() || "";
            } catch {
              // Non-text field
            }
            extracted.push({ name, value: val });
          });
          if (!cancelled) setFormFields(extracted);
        } catch {
          if (!cancelled) setFormFields([]);
        }
      } catch {
        // Invalid PDF bytes fallback
      }
    })();

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [template.fileDataUrl]);

  const handleAddAnnotation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textVal.trim() && !asFormField) return;
    const ann: PdfAnnotation = {
      id: uid("ann"),
      page: Math.min(pageCount, Math.max(1, Number(pageNum) || 1)),
      x: Number(posX) || 50,
      y: Number(posY) || 700,
      text: textVal.trim(),
      size: Number(fontSize) || 12,
      color,
      asFormField,
      fieldName: asFormField ? fieldName.trim() || `field_${Date.now()}` : undefined,
    };
    patchTemplate(
      (t) => ({ ...t, pdfAnnotations: [...(t.pdfAnnotations || []), ann] }),
      `Staged PDF edit on "${template.name}"`
    );
    setTextVal("");
    setFieldName("");
  };

  const handleApplyAndSavePdf = async () => {
    if (!template.fileDataUrl) return;
    setSaving(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const bytes = dataUrlToUint8Array(template.fileDataUrl);
      const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const form = pdfDoc.getForm();

      // 1. Update existing AcroForm fields
      for (const ff of formFields) {
        try {
          const tf = form.getTextField(ff.name);
          tf.setText(ff.value);
        } catch {
          // Ignore non-text fields
        }
      }

      // 2. Apply staged text overlays & new fillable form fields
      const pages = pdfDoc.getPages();
      for (const ann of annotations) {
        const page = pages[Math.min(pages.length - 1, Math.max(0, ann.page - 1))];
        if (!page) continue;
        if (ann.asFormField) {
          const fname = ann.fieldName || `field_${ann.id}`;
          const tf = form.createTextField(fname);
          tf.setText(ann.text || "");
          tf.addToPage(page, {
            x: ann.x,
            y: ann.y,
            width: 220,
            height: Math.max(20, ann.size + 10),
          });
        } else {
          const [r, g, b] = hexToRgbTuple(ann.color);
          page.drawText(ann.text, {
            x: ann.x,
            y: ann.y,
            size: ann.size,
            font,
            color: rgb(r, g, b),
          });
        }
      }

      const modifiedBytes = await pdfDoc.save();
      const nextDataUrl = uint8ArrayToDataUrl(modifiedBytes, "application/pdf");
      patchTemplate(
        (t) => ({
          ...t,
          fileDataUrl: nextDataUrl,
          pdfAnnotations: [],
        }),
        `Saved edited PDF "${template.name}"`
      );
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!blobUrl) return;
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = template.fileName || `${template.name}.pdf`;
    a.click();
  };

  const handleReplacePdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      patchTemplate(
        (t) => ({
          ...t,
          fileName: file.name,
          fileDataUrl: String(reader.result || ""),
          pdfAnnotations: [],
        }),
        `Replaced PDF template with "${file.name}"`
      );
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="flex h-full flex-col gap-2">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <FileText className="h-4 w-4 text-rose-600" />
          <input
            value={template.name}
            onChange={(e) => patchTemplate((t) => ({ ...t, name: e.target.value }))}
            className="rounded border border-transparent px-1 text-xs font-bold text-slate-900 outline-none hover:border-slate-200 focus:border-blue-500"
          />
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
            {pageCount} page{pageCount > 1 ? "s" : ""}
          </span>
          <button
            onClick={() => setEditOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold ${
              editOpen
                ? "bg-blue-600 text-white"
                : "border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" /> {editOpen ? "Editing PDF" : "Edit PDF"}
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" /> Replace
            <input type="file" accept=".pdf" onChange={handleReplacePdf} className="hidden" />
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleApplyAndSavePdf}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {saving ? "Saving..." : savedNotice ? "Saved!" : "Apply & Save PDF"}
          </button>
          <button
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Download className="h-3.5 w-3.5" /> Download PDF
          </button>
          <button
            onClick={() => onDeleteTemplate(template.id)}
            className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Main Viewer + PDF Editor Split */}
      <div className="flex flex-1 gap-2 overflow-hidden">
        <div className="flex-1 overflow-hidden rounded-lg border border-slate-200 bg-slate-200">
          {blobUrl ? (
            <iframe src={blobUrl} className="h-full w-full" title={template.name} />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No PDF preview available.
            </div>
          )}
        </div>

        {editOpen && (
          <aside className="flex w-80 shrink-0 flex-col gap-3 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 text-xs">
            {/* Existing Fillable Form Fields */}
            {formFields.length > 0 && (
              <div className="space-y-2 border-b border-slate-200 pb-3">
                <div className="font-bold text-slate-800">
                  Fillable PDF Form Fields ({formFields.length})
                </div>
                {formFields.map((ff, idx) => (
                  <div key={ff.name}>
                    <label className="text-[11px] font-medium text-slate-600">{ff.name}</label>
                    <input
                      value={ff.value}
                      onChange={(e) =>
                        setFormFields((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x))
                        )
                      }
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Add Text or Create Fillable Field */}
            <form onSubmit={handleAddAnnotation} className="space-y-2.5 border-b border-slate-200 pb-3">
              <div className="font-bold text-slate-800">Add Text or Make Fillable Field</div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setAsFormField(false)}
                  className={`flex-1 rounded py-1 font-semibold ${
                    !asFormField ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Text Overlay
                </button>
                <button
                  type="button"
                  onClick={() => setAsFormField(true)}
                  className={`flex-1 rounded py-1 font-semibold ${
                    asFormField ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Fillable Field
                </button>
              </div>

              {asFormField && (
                <input
                  value={fieldName}
                  onChange={(e) => setFieldName(e.target.value)}
                  placeholder="Field name (e.g. SponsorSignature)"
                  className="w-full rounded border border-slate-300 px-2 py-1 outline-none focus:border-blue-500"
                />
              )}

              <input
                value={textVal}
                onChange={(e) => setTextVal(e.target.value)}
                placeholder={asFormField ? "Default text (optional)" : "Text to place on PDF..."}
                className="w-full rounded border border-slate-300 px-2 py-1.5 outline-none focus:border-blue-500"
              />

              <div className="grid grid-cols-4 gap-1.5">
                <div>
                  <label className="text-[10px] text-slate-500">Page</label>
                  <input type="number" min={1} max={pageCount} value={pageNum} onChange={(e) => setPageNum(Number(e.target.value))} className="w-full rounded border border-slate-300 px-1.5 py-1" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">X</label>
                  <input type="number" value={posX} onChange={(e) => setPosX(Number(e.target.value))} className="w-full rounded border border-slate-300 px-1.5 py-1" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Y</label>
                  <input type="number" value={posY} onChange={(e) => setPosY(Number(e.target.value))} className="w-full rounded border border-slate-300 px-1.5 py-1" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Size</label>
                  <input type="number" min={6} max={48} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full rounded border border-slate-300 px-1.5 py-1" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1 text-[10px]">
                  <button type="button" onClick={() => { setPosX(60); setPosY(740); }} className="rounded bg-slate-100 px-1.5 py-0.5 hover:bg-slate-200">Top</button>
                  <button type="button" onClick={() => { setPosX(60); setPosY(420); }} className="rounded bg-slate-100 px-1.5 py-0.5 hover:bg-slate-200">Mid</button>
                  <button type="button" onClick={() => { setPosX(60); setPosY(100); }} className="rounded bg-slate-100 px-1.5 py-0.5 hover:bg-slate-200">Bottom</button>
                </div>
                {!asFormField && (
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-6 w-8 cursor-pointer rounded border border-slate-200" />
                )}
              </div>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1 rounded bg-slate-900 py-1.5 font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" /> Stage Edit (then click Apply & Save)
              </button>
            </form>

            {/* Staged Annotations */}
            <div className="space-y-1.5">
              <div className="font-bold text-slate-800">Staged Edits ({annotations.length})</div>
              {annotations.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Add text or fillable fields above, then click &quot;Apply & Save PDF&quot; to
                  update the PDF live.
                </p>
              ) : (
                annotations.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px]"
                  >
                    <div className="truncate pr-2">
                      <span className="font-bold text-blue-700">
                        {a.asFormField ? `[Field: ${a.fieldName}]` : a.text}
                      </span>{" "}
                      <span className="text-slate-400">
                        (p{a.page}, {a.x},{a.y})
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        patchTemplate((t) => ({
                          ...t,
                          pdfAnnotations: (t.pdfAnnotations || []).filter((x) => x.id !== a.id),
                        }))
                      }
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

/* ==================== EDITABLE DOCX / DOCUMENT TEMPLATE ==================== */
function DocTemplateEditor({
  template,
  onUpdate,
  onDeleteTemplate,
}: Omit<DocumentTemplateViewProps, "ws">) {
  const patchTemplate = (fn: (t: CustomTemplate) => CustomTemplate, logAction?: string) => {
    onUpdate(
      (prev) => ({
        ...prev,
        customTemplates: (prev.customTemplates || []).map((t) =>
          t.id === template.id ? fn(t) : t
        ),
      }),
      logAction
    );
  };

  const handleDownloadWord = () => {
    const html = `<html><head><meta charset="utf-8"><title>${template.name}</title></head><body style="font-family:Calibri,sans-serif;line-height:1.5;white-space:pre-wrap;">${(template.docContent || "").replace(/</g, "&lt;")}</body></html>`;
    const blob = new Blob([html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${template.name.replace(/[^a-zA-Z0-9_-]/g, "_")}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    const { default: jsPDF } = await import("jspdf");
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text(template.name, 14, 18);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(template.docContent || "", 180);
    let y = 28;
    for (const line of lines) {
      if (y > 280) {
        doc.addPage();
        y = 18;
      }
      doc.text(line, 14, y);
      y += 5;
    }
    doc.save(`${template.name.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`);
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-blue-600" />
          <input
            value={template.name}
            onChange={(e) => patchTemplate((t) => ({ ...t, name: e.target.value }))}
            className="rounded border border-transparent px-1 text-xs font-bold text-slate-900 outline-none hover:border-slate-200 focus:border-blue-500"
          />
          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
            Editable Document
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDownloadWord}
            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Download className="h-3.5 w-3.5" /> Download .doc
          </button>
          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </button>
          <button
            onClick={() => onDeleteTemplate(template.id)}
            className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white p-6">
        <textarea
          value={template.docContent || ""}
          onChange={(e) => patchTemplate((t) => ({ ...t, docContent: e.target.value }))}
          placeholder="Document template content..."
          className="h-full min-h-[480px] w-full resize-none font-sans text-sm leading-relaxed text-slate-800 outline-none"
        />
      </div>
    </div>
  );
}
