import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { WorkoutProgram, Client, ColumnKey, DEFAULT_VISIBLE_COLUMNS, getItemNumbering, WorkoutItem } from "@/types";
import { getBrandSettings, getExercises } from "@/lib/store";
import { getSupersetMeta } from "@/lib/supersets";

interface ColumnDef {
  key: ColumnKey;
  header: string;
  itemKey: string;
  baseWidth: number;
  halign?: "center" | "left" | "right";
}

interface PdfExerciseRenderGroup {
  items: WorkoutItem[];
  isSuperset: boolean;
}

function buildExerciseRenderGroups(items: WorkoutItem[]): PdfExerciseRenderGroup[] {
  const groups: PdfExerciseRenderGroup[] = [];
  const seenSupersets = new Map<string, PdfExerciseRenderGroup>();

  for (const item of items) {
    if (item.item_type !== "exercise") continue;

    if (item.superset_group_id) {
      const existing = seenSupersets.get(item.superset_group_id);
      if (existing) {
        existing.items.push(item);
      } else {
        const group = { items: [item], isSuperset: true };
        seenSupersets.set(item.superset_group_id, group);
        groups.push(group);
      }
      continue;
    }

    groups.push({ items: [item], isSuperset: false });
  }

  return groups;
}

function orderItemsForSupersetRendering(items: WorkoutItem[]): WorkoutItem[] {
  const ordered: WorkoutItem[] = [];
  const usedItems = new Set<string>();
  const seenSupersets = new Set<string>();

  for (const item of items) {
    if (usedItems.has(item.id)) continue;

    if (item.item_type === "exercise" && item.superset_group_id) {
      if (seenSupersets.has(item.superset_group_id)) continue;
      seenSupersets.add(item.superset_group_id);

      const groupItems = items.filter(
        (candidate) => candidate.item_type === "exercise" && candidate.superset_group_id === item.superset_group_id,
      );
      for (const groupItem of groupItems) {
        if (usedItems.has(groupItem.id)) continue;
        usedItems.add(groupItem.id);
        ordered.push(groupItem);
      }
      continue;
    }

    usedItems.add(item.id);
    ordered.push(item);
  }

  return ordered;
}

const ALL_COL_DEFS: ColumnDef[] = [
  { key: "sets", header: "SETS", itemKey: "sets", baseWidth: 11, halign: "center" },
  { key: "reps", header: "REPS", itemKey: "reps", baseWidth: 13, halign: "center" },
  { key: "rest", header: "PAUSA", itemKey: "rest", baseWidth: 13, halign: "center" },
  { key: "rpe", header: "INTENSIDAD", itemKey: "rpe", baseWidth: 18, halign: "center" },
  { key: "notes", header: "NOTAS", itemKey: "notes", baseWidth: 26, halign: "left" },
];

function hexToRgb(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [181, 115, 90];
  return [parseInt(result[1], 16), parseInt(result[2], 16), parseInt(result[3], 16)];
}

function lightenColor(rgb: [number, number, number], amount: number): [number, number, number] {
  return [
    Math.min(255, rgb[0] + (255 - rgb[0]) * amount),
    Math.min(255, rgb[1] + (255 - rgb[1]) * amount),
    Math.min(255, rgb[2] + (255 - rgb[2]) * amount),
  ] as [number, number, number];
}

function drawPageAccents(doc: jsPDF, pw: number, ph: number, terracotta: [number, number, number], terracottaLight: [number, number, number]) {
  doc.setFillColor(...terracotta);
  doc.rect(0, 0, pw, 2.5, "F");
  doc.setFillColor(...terracottaLight);
  doc.rect(0, ph - 1, pw, 1, "F");
}

export async function exportRoutinePDF(program: WorkoutProgram, client: Client) {
  const brand = await getBrandSettings();
  // Build exercise lookup so we can fallback to the exercise's youtube_url
  // when the saved item doesn't have one (older items / replaced exercises).
  const allExercises = await getExercises().catch(() => []);
  const exerciseUrlById = new Map<string, string>();
  allExercises.forEach(ex => {
    if (ex.youtube_url) exerciseUrlById.set(ex.id, ex.youtube_url);
  });
  const resolveYoutubeUrl = (item: { youtube_url?: string; exercise_id?: string }) =>
    item.youtube_url || (item.exercise_id ? exerciseUrlById.get(item.exercise_id) : undefined) || "";
  const doc = new jsPDF();
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();

  // ── Colors — Dusty Rose + Charcoal ──
  const terracotta: [number, number, number] = hexToRgb(brand.primary_color || '#B5838D');
  const terracottaLight = lightenColor(terracotta, 0.82);
  const terracottaMid = lightenColor(terracotta, 0.68);
  const terracottaUltraLight = lightenColor(terracotta, 0.92);
  const warmDark: [number, number, number] = brand.text_color ? hexToRgb(brand.text_color) : [45, 45, 45];
  const warmMid: [number, number, number] = [120, 110, 112];
  const warmLight: [number, number, number] = brand.background_color ? hexToRgb(brand.background_color) : [248, 243, 244];
  const lineColor: [number, number, number] = [230, 225, 226];
  const dayBlockColor: [number, number, number] = [45, 45, 45];

  // ══════════════════════════════════════
  // PAGE 1 — COVER PAGE
  // ══════════════════════════════════════
  drawPageAccents(doc, pw, ph, terracotta, terracottaLight);

  // Top decorative line
  const centerX = pw / 2;

  // Brand name — large, spaced
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  doc.setTextColor(...terracotta);
  const brandLines = doc.splitTextToSize(brand.brand_name.toUpperCase(), pw - 50);
  let coverY = ph * 0.28;
  brandLines.forEach((line: string) => {
    doc.text(line, centerX, coverY, { align: "center" });
    coverY += 12;
  });

  // Cover subtitle (configurable from settings)
  if (brand.cover_subtitle) {
    coverY += 2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...warmMid);
    doc.text(brand.cover_subtitle.toUpperCase(), centerX, coverY, { align: "center" });
    coverY += 8;
  }

  // Decorative separator
  coverY += 6;
  doc.setDrawColor(...terracotta);
  doc.setLineWidth(0.4);
  doc.line(centerX - 25, coverY, centerX + 25, coverY);
  doc.setFillColor(...terracotta);
  const dY = coverY;
  doc.triangle(centerX, dY - 2, centerX + 2, dY, centerX, dY + 2, "F");
  doc.triangle(centerX, dY - 2, centerX - 2, dY, centerX, dY + 2, "F");
  coverY += 14;

  // Client name
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(...warmMid);
  doc.text("PREPARADO PARA", centerX, coverY, { align: "center" });
  coverY += 9;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...warmDark);
  doc.text(client.name.toUpperCase(), centerX, coverY, { align: "center" });
  coverY += 14;

  // Routine name
  doc.setFont("helvetica", "normal");
  doc.setFontSize(13);
  doc.setTextColor(...terracotta);
  doc.text(program.name, centerX, coverY, { align: "center" });
  coverY += 10;

  // Meta info
  const metaParts: string[] = [];
  if (program.date) metaParts.push(`Fecha: ${program.date}`);
  if (program.objective) metaParts.push(`Objetivo: ${program.objective}`);
  metaParts.push(`Versión ${program.version}`);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...warmMid);
  doc.text(metaParts.join("    •    "), centerX, coverY, { align: "center" });
  coverY += 8;

  // Website URL
  if (brand.website_url) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...terracotta);
    doc.text(brand.website_url, centerX, coverY, { align: "center" });
    coverY += 10;
  } else {
    coverY += 4;
  }

  // Cover text (coach notes for this routine)
  if (program.cover_text) {
    const maxWidth = pw - 60;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...warmDark);
    const coverTextLines = doc.splitTextToSize(program.cover_text, maxWidth);
    const lineHeight = 5;
    const blockHeight = coverTextLines.length * lineHeight + 12;

    // Background box
    doc.setFillColor(...warmLight);
    doc.roundedRect(30, coverY - 2, pw - 60, blockHeight, 3, 3, "F");

    // Left accent
    doc.setFillColor(...terracotta);
    doc.roundedRect(30, coverY - 2, 2, blockHeight, 1, 1, "F");

    coverY += 6;
    coverTextLines.forEach((line: string) => {
      doc.text(line, 40, coverY);
      coverY += lineHeight;
    });
  }

  // General notes
  if (program.notes) {
    coverY += 6;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(...warmMid);
    const noteLines = doc.splitTextToSize(program.notes, pw - 70);
    noteLines.forEach((line: string) => {
      doc.text(line, centerX, coverY, { align: "center" });
      coverY += 4.5;
    });
  }

  // ══════════════════════════════════════
  // PAGE 2+ — ROUTINE BLOCKS
  // ══════════════════════════════════════

  // Visible columns
  const visibleKeys = (program.visible_columns || DEFAULT_VISIBLE_COLUMNS).filter(k => k !== 'rir' as string);
  const activeCols = ALL_COL_DEFS.filter(c => visibleKeys.includes(c.key));

  const tableWidth = pw - 30;
  const exerciseMinWidth = 56;
  const totalBaseWidth = activeCols.reduce((s, c) => s + c.baseWidth, 0);
  const dataColumnsWidth = tableWidth - exerciseMinWidth;
  const colStyles: Record<number, any> = {
    0: { cellWidth: exerciseMinWidth, fontStyle: "bold" },
  };
  activeCols.forEach((col, i) => {
    const w = (col.baseWidth / totalBaseWidth) * dataColumnsWidth;
    colStyles[i + 1] = { cellWidth: w, halign: col.halign || "center" };
  });

  const BODY_FONT_SIZE = 8;
  const DEFAULT_CELL_PADDING = { top: 3, bottom: 3, left: 4, right: 4 };
  const SUPERSET_FIRST_PADDING = { top: 8, bottom: 3, left: 5, right: 5 };

  function getCellText(value: unknown): string {
    return value && value !== "—" ? `${value}` : "";
  }

  function getWrappedLineCount(text: string, width: number): number {
    if (!text) return 1;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(BODY_FONT_SIZE);
    return Math.max(1, doc.splitTextToSize(text, Math.max(8, width)).length);
  }

  // Start new page for routine content
  doc.addPage();
  drawPageAccents(doc, pw, ph, terracotta, terracottaLight);

  // Mini header on routine pages
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...warmMid);
  const headerText = `${brand.brand_name}  •  ${client.name}  •  ${program.name}`;
  doc.text(headerText, centerX, 10, { align: "center" });

  // ── Helper: ensure enough vertical space, otherwise new page ──
  const PAGE_BOTTOM_MARGIN = 25;
  function pushToNextPage(startY = 22): void {
    doc.addPage();
    drawPageAccents(doc, pw, ph, terracotta, terracottaLight);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...warmMid);
    doc.text(headerText, centerX, 10, { align: "center" });
    y = startY;
  }

  function ensureSpace(needed: number, nextPageStartY = 22): void {
    const remaining = ph - PAGE_BOTTOM_MARGIN - y;
    if (needed > remaining && y > 30) pushToNextPage(nextPageStartY);
  }

  let y = 18;

  program.blocks.forEach((block, blockIdx) => {
    // Block separator (between blocks) — skip after day blocks
    if (blockIdx > 0) {
      const prevBlock = program.blocks[blockIdx - 1];
      if (prevBlock.block_type !== 'day') {
        ensureSpace(10);
        doc.setDrawColor(...lineColor);
        doc.setLineWidth(0.15);
        doc.line(50, y - 2, pw - 50, y - 2);
      }
      y += 8;
    }

    // Day block: prominent dark separator
    if (block.block_type === 'day') {
      // Ensure day header + at least some content below (~50pt)
      ensureSpace(50);
      const headerWidth = pw - 30;
      doc.setFillColor(...dayBlockColor);
      doc.roundedRect(15, y - 4.5, headerWidth, 12, 2, 2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(block.name.toUpperCase(), centerX, y + 3, { align: "center" });
      y += 12;
      return; // day blocks have no items
    }

    // Regular block header — darker background for visual hierarchy
    ensureSpace(40);
    const headerWidth = pw - 30;
    doc.setFillColor(...terracottaMid);
    doc.roundedRect(15, y - 4.5, headerWidth, 10, 2, 2, "F");
    doc.setFillColor(...terracotta);
    doc.roundedRect(15, y - 4.5, 2, 10, 1, 1, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...warmDark);
    doc.text(block.name.toUpperCase(), 24, y + 2);
    y += 10;

    const renderedBlockItems = orderItemsForSupersetRendering(block.items as WorkoutItem[]);
    if (renderedBlockItems.length > 0) {
      const numbering = getItemNumbering(renderedBlockItems);
      let currentIndex = 0;

      while (currentIndex < renderedBlockItems.length) {
        const item = renderedBlockItems[currentIndex];

         if (item.item_type === "text") {
          doc.setFont("helvetica", "italic");
          doc.setFontSize(7.5);
          const textLines = doc.splitTextToSize(item.text_content || "", pw - 50);
          const lineH = 3.5;
          const textHeight = textLines.length * lineH + 3;
          ensureSpace(textHeight);

          // Compact note block with subtle accent
          doc.setFillColor(...warmLight);
          doc.roundedRect(22, y, pw - 44, textHeight, 1.5, 1.5, "F");
          doc.setFillColor(...terracotta);
          doc.roundedRect(22, y, 1.5, textHeight, 0.75, 0.75, "F");

          doc.setFont("helvetica", "italic");
          doc.setFontSize(7.5);
          doc.setTextColor(...warmMid);
          let textY = y + 2.5;
          textLines.forEach((line: string) => {
            doc.text(line, 28, textY);
            textY += lineH;
          });
          y += textHeight + 1;
          currentIndex++;
        } else {
          const exerciseBatch: typeof block.items = [];
          while (currentIndex < renderedBlockItems.length && renderedBlockItems[currentIndex].item_type !== "text") {
            exerciseBatch.push(renderedBlockItems[currentIndex]);
            currentIndex++;
          }

          // ── Split batch into render groups.
          // Important: match the builder/portal behavior and group by superset_group_id
          // even if saved order_index is desynced or non-contiguous.
          const renderGroups = buildExerciseRenderGroups(exerciseBatch as WorkoutItem[]);

          const HEADER_HEIGHT = 12;
          const headers = ["EJERCICIO", ...activeCols.map(c => c.header)];
          let needsHeader = true;

          for (const renderGroupInfo of renderGroups) {
            const renderGroup = renderGroupInfo.items;
            let estimatedHeight = needsHeader ? HEADER_HEIGHT : 0;
            const isSupersetGroup = renderGroupInfo.isSuperset && renderGroup.length > 1;

            renderGroup.forEach((ei, idx) => {
              const num = numbering.get(ei.id) || "";
              const displayName = num ? `${num}. ${ei.exercise_name || ""}` : (ei.exercise_name || "");
              let maxLines = getWrappedLineCount(displayName, exerciseMinWidth - 10);

              if (isSupersetGroup && idx === 0) maxLines += 1;

              activeCols.forEach((col, colIdx) => {
                const colWidth = (colStyles[colIdx + 1]?.cellWidth || 12) - 8;
                maxLines = Math.max(maxLines, getWrappedLineCount(getCellText((ei as any)[col.itemKey]), colWidth));
              });

              const padding = isSupersetGroup && idx === 0 ? SUPERSET_FIRST_PADDING : DEFAULT_CELL_PADDING;
              const contentHeight = maxLines * 4.2 + padding.top + padding.bottom;
              estimatedHeight += Math.max(isSupersetGroup && idx === 0 ? 24 : 16, contentHeight);
            });

            if (isSupersetGroup) {
              estimatedHeight += 12;
              const remaining = ph - PAGE_BOTTOM_MARGIN - y;
              if (remaining < estimatedHeight + 8) pushToNextPage(26);
            }

            ensureSpace(estimatedHeight, isSupersetGroup ? 26 : 22);

            // Build table data for this group — oculta pausa en items intermedios de superseries
            const supersetGroupSize = isSupersetGroup ? renderGroup.length : 0;
            const groupTableData = renderGroup.map((ei, ridx) => {
              const num = numbering.get(ei.id) || "";
              const name = ei.exercise_name || "";
              const displayName = num ? `${num}. ${name}` : name;
              const row: string[] = [displayName];
              const isLastInSuperset = isSupersetGroup && ridx === supersetGroupSize - 1;
              activeCols.forEach(col => {
                const value = (ei as any)[col.itemKey];
                // En superseries, mostrar pausa solo en el último item del grupo
                if (col.itemKey === 'rest' && isSupersetGroup && !isLastInSuperset) {
                  row.push('');
                } else {
                  row.push(getCellText(value));
                }
              });
              return row;
            });

            const supersetRows = new Set<number>();
            const supersetFirstRow = new Map<number, string>();

            renderGroup.forEach((ei, idx) => {
              if (ei.superset_group_id) {
                supersetRows.add(idx);
                const groupItems = renderGroup.filter(x => x.superset_group_id === ei.superset_group_id);
                if (groupItems[0]?.id === ei.id) supersetFirstRow.set(idx, ei.superset_group_id);
              }
            });

            autoTable(doc, {
              startY: y,
              head: needsHeader ? [headers] : undefined,
              showHead: needsHeader ? 'firstPage' : false as any,
              body: groupTableData,
              margin: { left: 15, right: 15, bottom: 25 },
              tableWidth: tableWidth,
              pageBreak: "avoid",
              rowPageBreak: "avoid",
              styles: {
                fontSize: BODY_FONT_SIZE,
                cellPadding: DEFAULT_CELL_PADDING,
                textColor: warmDark,
                lineColor: lineColor,
                lineWidth: 0,
                font: "helvetica",
                overflow: "linebreak",
                valign: "middle",
              },
              headStyles: {
                fillColor: warmLight,
                textColor: terracotta,
                fontStyle: "bold",
                fontSize: 5.5,
                cellPadding: { top: 2.5, bottom: 2.5, left: 4, right: 4 },
              },
              bodyStyles: { fillColor: warmLight as any },
              alternateRowStyles: { fillColor: warmLight as any },
              columnStyles: colStyles,
              willDrawCell: (data) => {
                if (data.section !== "body") return;

                if (supersetRows.has(data.row.index)) {
                  data.cell.styles.fillColor = terracottaUltraLight as any;
                }

                if (supersetFirstRow.has(data.row.index)) {
                  data.cell.styles.cellPadding = SUPERSET_FIRST_PADDING;
                }
              },
              didDrawCell: (data) => {
                // Header bottom accent line
                if (data.section === "head") {
                  doc.setDrawColor(...terracotta);
                  doc.setLineWidth(0.3);
                  doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
                }

                if (data.section === "body") {
                  doc.setDrawColor(...lineColor);
                  doc.setLineWidth(0.15);
                  doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);

                  const rowIdx = data.row.index;
                  const isSupersetRow = supersetRows.has(rowIdx);
                  const isFirstSuperset = supersetFirstRow.has(rowIdx);

                  // Colored exercise numbering for non-superset rows
                  if (data.column.index === 0 && !isSupersetRow) {
                    const cellText = groupTableData[rowIdx][0];
                    const numMatch = cellText.match(/^(\d+[A-Z]?)\.\s*/);
                    if (numMatch) {
                      doc.setFillColor(...warmLight);
                      doc.rect(data.cell.x, data.cell.y, data.cell.width, data.cell.height, "F");
                      doc.setDrawColor(...lineColor);
                      doc.setLineWidth(0.15);
                      doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);

                      const numText = numMatch[1] + ".";
                      const restText = cellText.slice(numMatch[0].length);
                      const textY = data.cell.y + data.cell.height / 2 + 1;

                      doc.setFont("helvetica", "bold");
                      doc.setFontSize(8);
                      doc.setTextColor(...terracotta);
                      doc.text(numText, data.cell.x + 4, textY);
                      const numWidth = doc.getTextWidth(numText + " ");
                      doc.setTextColor(...warmDark);
                      doc.text(restText, data.cell.x + 4 + numWidth, textY, { maxWidth: data.cell.width - 8 - numWidth });
                    }
                  }

                  if (isSupersetRow && data.column.index === 0) {
                    doc.setFillColor(...terracotta);
                    doc.rect(data.cell.x, data.cell.y, 1.5, data.cell.height, "F");

                    if (isFirstSuperset) {
                      const meta = getSupersetMeta(renderGroup.length);
                      doc.setFont("helvetica", "bold");
                      doc.setFontSize(5.5);
                      doc.setTextColor(...terracotta);
                      doc.text(meta.shortBadge, data.cell.x + 6, data.cell.y + 4.5);
                    }
                  }
                }

                // YouTube link (works for both regular and superset rows)
                if (data.section === "body" && data.column.index === 0) {
                  const ei = renderGroup[data.row.index];
                  const url = ei ? resolveYoutubeUrl(ei) : "";
                  if (url) {
                    doc.link(data.cell.x, data.cell.y, data.cell.width, data.cell.height, { url });
                    const cellText = groupTableData[data.row.index][0];
                    const textWidth = doc.getTextWidth(cellText);
                    doc.setDrawColor(...terracotta);
                    doc.setLineWidth(0.25);
                    const isSupersetRow = supersetRows.has(data.row.index);
                    const isFirstSuperset = supersetFirstRow.has(data.row.index);
                    // For superset first row, push underline down to account for SUPERSERIE label
                    const underlineY = data.cell.y + data.cell.height / 2 + (isFirstSuperset ? 4 : 2.5);
                    const startX = data.cell.x + (isSupersetRow ? 6 : 5);
                    doc.line(startX, underlineY, startX + Math.min(textWidth, data.cell.width - 10), underlineY);
                  }
                }
              },
              didDrawPage: () => {
                drawPageAccents(doc, pw, ph, terracotta, terracottaLight);
                doc.setFont("helvetica", "normal");
                doc.setFontSize(7);
                doc.setTextColor(...warmMid);
                doc.text(headerText, centerX, 10, { align: "center" });
              },
            });

            y = (doc as any).lastAutoTable.finalY + 2;
            needsHeader = false;
          }

          y += 2;
        }
      }
      y += 1;
    } else {
      y += 2;
    }
  });

  // ── Footer on every page (skip cover page) ──
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...lineColor);
    doc.setLineWidth(0.2);
    doc.line(30, ph - 14, pw - 30, ph - 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(...warmMid);
    const footerText = brand.footer_text || `Diseñado para ${client.name} • ${brand.brand_name}`;
    if (i === 1) {
      // Cover page — just brand footer
      doc.text(footerText, centerX, ph - 8, { align: "center" });
    } else {
      // Routine pages — footer + page number
      doc.text(footerText, centerX, ph - 8, { align: "center" });
      doc.setFontSize(6);
      doc.text(`${i - 1} / ${totalPages - 1}`, pw - 15, ph - 8, { align: "right" });
    }
  }

  doc.save(`${program.name.replace(/\s+/g, "_")}_${client.name.replace(/\s+/g, "_")}.pdf`);
}
