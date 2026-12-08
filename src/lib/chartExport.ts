import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

/**
 * Renders all SVG charts inside a DOM container to crisp 2x PNG data URLs.
 */
async function extractSvgsAsPngs(
  container: HTMLElement | null
): Promise<{ dataUrl: string; width: number; height: number }[]> {
  if (!container) return [];
  const svgs = Array.from(container.querySelectorAll("svg")).filter((svg) => {
    const rect = svg.getBoundingClientRect();
    return rect.width >= 80 && rect.height >= 60;
  });

  const results: { dataUrl: string; width: number; height: number }[] = [];

  for (const svg of svgs) {
    const rect = svg.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width));
    const h = Math.max(180, Math.round(rect.height));

    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(w));
    clone.setAttribute("height", String(h));

    // Inline basic font family so text renders crisply on canvas
    const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
    styleEl.textContent = `text { font-family: Arial, Helvetica, sans-serif; }`;
    clone.insertBefore(styleEl, clone.firstChild);

    const xml = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const scale = 2;
          const canvas = document.createElement("canvas");
          canvas.width = w * scale;
          canvas.height = h * scale;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas unavailable"));
            return;
          }
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/png"));
        };
        img.onerror = () => reject(new Error("Failed to rasterize SVG"));
        img.src = url;
      });
      results.push({ dataUrl, width: w, height: h });
    } catch {
      // Skip any SVG that couldn't be rasterized
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return results;
}

export interface ChartExportOptions {
  workspaceId: string;
  projectName: string;
  chartTitle: string;
  container: HTMLElement | null;
  tableHeaders?: string[];
  tableRows?: string[][];
}

export async function exportChartToPdf(opts: ChartExportOptions): Promise<void> {
  const { workspaceId, projectName, chartTitle, container, tableHeaders, tableRows } = opts;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  // Clean header bar
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 297, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text(chartTitle, 14, 10);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(
    `${projectName}  |  Workspace: ${workspaceId}  |  ${new Date().toLocaleDateString()}`,
    14,
    17
  );

  let y = 28;
  const images = await extractSvgsAsPngs(container);

  for (const img of images) {
    const maxW = 269;
    const maxH = 120;
    const ratio = Math.min(maxW / img.width, maxH / img.height);
    const drawW = img.width * ratio;
    const drawH = img.height * ratio;

    if (y + drawH > 195) {
      doc.addPage();
      y = 16;
    }
    doc.addImage(img.dataUrl, "PNG", 14, y, drawW, drawH);
    y += drawH + 8;
  }

  if (tableHeaders && tableRows && tableRows.length > 0) {
    if (y > 165) {
      doc.addPage();
      y = 16;
    }
    autoTable(doc, {
      startY: y,
      head: [tableHeaders],
      body: tableRows,
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [30, 58, 138] },
    });
  }

  const safe = chartTitle.replace(/[^a-zA-Z0-9_-]/g, "_");
  doc.save(`${workspaceId}_${safe}.pdf`);
}

export async function exportChartToDoc(opts: ChartExportOptions): Promise<void> {
  const { workspaceId, projectName, chartTitle, container, tableHeaders, tableRows } = opts;
  const images = await extractSvgsAsPngs(container);

  const imgHtml = images
    .map(
      (img) =>
        `<div style="margin:14px 0;"><img src="${img.dataUrl}" style="max-width:100%;height:auto;border:1px solid #e2e8f0;" /></div>`
    )
    .join("");

  const tableHtml =
    tableHeaders && tableRows && tableRows.length > 0
      ? `<table style="border-collapse:collapse;width:100%;font-size:11px;margin-top:14px;">
          <thead>
            <tr style="background:#1e3a8a;color:#ffffff;">
              ${tableHeaders.map((h) => `<th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">${h}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${tableRows
              .map(
                (r) =>
                  `<tr>${r
                    .map((c) => `<td style="border:1px solid #cbd5e1;padding:5px;">${String(c || "").replace(/</g, "&lt;")}</td>`)
                    .join("")}</tr>`
              )
              .join("")}
          </tbody>
        </table>`
      : "";

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${chartTitle}</title>
</head>
<body style="font-family:Calibri,Arial,sans-serif;color:#0f172a;padding:18px;">
  <h2 style="margin:0;color:#1e3a8a;">${chartTitle}</h2>
  <p style="margin:4px 0 14px;font-size:12px;color:#475569;">
    ${projectName} &nbsp;|&nbsp; Workspace: ${workspaceId} &nbsp;|&nbsp; Generated: ${new Date().toLocaleDateString()}
  </p>
  ${imgHtml}
  ${tableHtml}
</body>
</html>`;

  const blob = new Blob([html], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safe = chartTitle.replace(/[^a-zA-Z0-9_-]/g, "_");
  a.href = url;
  a.download = `${workspaceId}_${safe}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}
