/**
 * TabLinkPDF Studio — Browser Application Controller
 * Zero network requests, zero external CDNs, 100% local offline execution under connect-src 'none'.
 */

import {
  FREE_LIMITS,
  MIN_TOUCH_TARGET_PT,
  auditDocument,
  buildMergedLinkedPdf,
  checkExportEntitlement,
  exportLayoutPresetJson,
  extractPreviewCommands,
  generateBackToIndexPreset,
  generateCalendarGridPreset,
  generateSidebarTabsPreset,
  importLayoutPresetJson,
  parsePdf,
  resolveHotspotsForPage,
  verifyLicenseKey,
} from "./core.js";
import { SAMPLES, decodeSampleBytes } from "./samples_bundle.js";

const STORAGE_LICENSE_KEY = "tablinkpdf_license_key_v1";
const STORAGE_THEME_KEY = "tablinkpdf_theme_v1";

export const GUMROAD_PASS_URL = "https://santorocapital.gumroad.com/l/tablinkpdf-pass";
export const GUMROAD_PRO_URL = "https://santorocapital.gumroad.com/l/tablinkpdf-pro";

// ============================================================================
// Application State
// ============================================================================

const state = {
  sources: [], // [{ id, name, bytes, parsed }]
  mergedPages: [], // flattened parsed pages across sources with globalPageNumber & sourceName
  currentPage: 1, // 1-based
  hotspots: [],
  selectedHotspotId: null,
  mode: "editor", // 'editor' | 'simulator' | 'auditor'
  drawMode: false,
  license: null, // result of verifyLicenseKey
  simHistory: [],
  simClicks: 0,
  lastAudit: null,
  // Canvas pointer interaction
  pointer: {
    active: false,
    kind: null, // 'draw' | 'move'
    startNormX: 0,
    startNormY: 0,
    currNormX: 0,
    currNormY: 0,
    dragOffsetX: 0,
    dragOffsetY: 0,
  },
  flashRect: null, // visual feedback ring on simulator click
};

// ============================================================================
// DOM References
// ============================================================================

const el = {
  btnThemeToggle: document.getElementById("btn-theme-toggle"),
  btnLicenseStatus: document.getElementById("btn-license-status"),
  btnDemoMerge: document.getElementById("btn-demo-merge"),
  btnDemoAudit: document.getElementById("btn-demo-audit"),
  btnEmptyDemoMerge: document.getElementById("btn-empty-demo-merge"),
  btnEmptyDemoAudit: document.getElementById("btn-empty-demo-audit"),

  dropzone: document.getElementById("pdf-dropzone"),
  fileInput: document.getElementById("pdf-file-input"),
  fileList: document.getElementById("file-list"),
  badgePageCount: document.getElementById("badge-page-count"),
  badgeHotspotCount: document.getElementById("badge-hotspot-count"),

  cfgTabCount: document.getElementById("cfg-tab-count"),
  cfgTabEdge: document.getElementById("cfg-tab-edge"),
  btnGenTabs: document.getElementById("btn-gen-tabs"),

  cfgCalPage: document.getElementById("cfg-cal-page"),
  cfgCalOffset: document.getElementById("cfg-cal-offset"),
  cfgCalTarget: document.getElementById("cfg-cal-target"),
  btnGenCalendar: document.getElementById("btn-gen-calendar"),

  btnGenBack: document.getElementById("btn-gen-back"),
  btnDrawMode: document.getElementById("btn-draw-mode"),
  btnClearHotspots: document.getElementById("btn-clear-hotspots"),

  btnExportPreset: document.getElementById("btn-export-preset"),
  presetFileInput: document.getElementById("preset-file-input"),

  modeTabs: document.querySelectorAll(".mode-tab"),
  badgeAuditPill: document.getElementById("badge-audit-pill"),
  btnPrevPage: document.getElementById("btn-prev-page"),
  btnNextPage: document.getElementById("btn-next-page"),
  selectPage: document.getElementById("select-page"),

  simulatorBar: document.getElementById("simulator-bar"),
  btnSimBack: document.getElementById("btn-sim-back"),
  simBreadcrumb: document.getElementById("sim-breadcrumb"),
  simClickCounter: document.getElementById("sim-click-counter"),

  canvasView: document.getElementById("canvas-view"),
  ipadShell: document.getElementById("ipad-shell"),
  ipadPageMeta: document.getElementById("ipad-page-meta"),
  canvasWrap: document.getElementById("canvas-wrap"),
  canvas: document.getElementById("pdf-canvas"),
  canvasEmptyOverlay: document.getElementById("canvas-empty-overlay"),
  canvasTooltip: document.getElementById("canvas-tooltip"),
  pageGeometryMeta: document.getElementById("page-geometry-meta"),

  auditorView: document.getElementById("auditor-view"),
  auditScoreNum: document.getElementById("audit-score-num"),
  auditKpiLinks: document.getElementById("audit-kpi-links"),
  auditKpiBroken: document.getElementById("audit-kpi-broken"),
  auditKpiSmall: document.getElementById("audit-kpi-small"),
  auditKpiGeo: document.getElementById("audit-kpi-geo"),
  auditIncludeExisting: document.getElementById("audit-include-existing"),
  btnRunAudit: document.getElementById("btn-run-audit"),
  auditIssuesList: document.getElementById("audit-issues-list"),

  inspectorTargetPill: document.getElementById("inspector-target-pill"),
  inspectorEmpty: document.getElementById("inspector-empty"),
  inspectorForm: document.getElementById("inspector-form"),
  inpLabel: document.getElementById("inp-label"),
  inpTarget: document.getElementById("inp-target"),
  inpScope: document.getElementById("inp-scope"),
  inpPtReadout: document.getElementById("inp-pt-readout"),
  btnJumpTarget: document.getElementById("btn-jump-target"),
  btnDeleteHotspot: document.getElementById("btn-delete-hotspot"),

  exportTierPill: document.getElementById("export-tier-pill"),
  statPages: document.getElementById("stat-pages"),
  statTabs: document.getElementById("stat-tabs"),
  statTotalLinks: document.getElementById("stat-total-links"),
  optStripLinks: document.getElementById("opt-strip-links"),
  optOutlines: document.getElementById("opt-outlines"),
  btnExportFreeTest: document.getElementById("btn-export-free-test"),
  btnExportFull: document.getElementById("btn-export-full"),
  exportFeedback: document.getElementById("export-feedback"),
  btnOpenPricing: document.getElementById("btn-open-pricing"),

  proDialog: document.getElementById("pro-dialog"),
  btnCloseDialog: document.getElementById("btn-close-dialog"),
  dialogLimitBanner: document.getElementById("dialog-limit-banner"),
  checkoutStatusNote: document.getElementById("checkout-status-note"),
  licenseForm: document.getElementById("license-form"),
  inputLicenseKey: document.getElementById("input-license-key"),
  licenseFeedback: document.getElementById("license-feedback"),
  activeLicenseActions: document.getElementById("active-license-actions"),
  btnRemoveLicense: document.getElementById("btn-remove-license"),
  checkoutButtons: document.querySelectorAll(".btn-checkout-info"),

  toast: document.getElementById("toast"),
};

const ctx = el.canvas.getContext("2d");

// ============================================================================
// Utilities & Toast
// ============================================================================

let toastTimer = null;
function showToast(msg, durationMs = 3400) {
  el.toast.textContent = msg;
  el.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add("hidden"), durationMs);
}

function downloadBlob(bytes, filename, mimeType = "application/pdf") {
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function countSidebarTabs() {
  return state.hotspots.filter((h) => h.group === "sidebar-tab").length;
}

function countTotalLinksToWrite() {
  const totalPages = state.mergedPages.length;
  if (!totalPages) return 0;
  let total = 0;
  for (let p = 1; p <= totalPages; p++) {
    total += resolveHotspotsForPage(state.hotspots, p, totalPages, null).length;
  }
  return total;
}

// ============================================================================
// Document Management & Merging State
// ============================================================================

function rebuildMergedPages() {
  const merged = [];
  for (const src of state.sources) {
    for (const page of src.parsed.pages) {
      merged.push({
        ...page,
        globalPageNumber: merged.length + 1,
        sourceName: src.name,
        _previewCache: null,
      });
    }
  }
  state.mergedPages = merged;
  if (state.currentPage > merged.length) {
    state.currentPage = Math.max(1, merged.length);
  }
  if (merged.length > 0 && state.currentPage < 1) {
    state.currentPage = 1;
  }

  // Clamp existing hotspot targets inside bounds
  for (const hs of state.hotspots) {
    if (hs.targetPage > merged.length && merged.length > 0) {
      hs.targetPage = merged.length;
    }
  }

  refreshAllViews();
}

function appendPdfBytes(name, bytes) {
  const parsed = parsePdf(bytes, name);
  state.sources.push({
    id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    bytes,
    parsed,
  });
}

async function handleUploadedFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  let added = 0;
  for (const file of files) {
    try {
      const buf = await file.arrayBuffer();
      appendPdfBytes(file.name, new Uint8Array(buf));
      added++;
    } catch (err) {
      showToast(`Failed to parse "${file.name}": ${err.message}`, 5000);
    }
  }
  if (added > 0) {
    rebuildMergedPages();
    showToast(`Loaded ${added} PDF file(s) locally — ${state.mergedPages.length} total pages ready.`);
  }
}

// ============================================================================
// 1-Click Demos (Zero fetch — decoded directly from samples_bundle.js)
// ============================================================================

function load20PageMergeDemo() {
  try {
    state.sources = [];
    state.hotspots = [];
    state.selectedHotspotId = null;
    state.simHistory = [];
    state.simClicks = 0;

    appendPdfBytes(SAMPLES.part1.filename, decodeSampleBytes(SAMPLES.part1));
    appendPdfBytes(SAMPLES.part2.filename, decodeSampleBytes(SAMPLES.part2));
    rebuildMergedPages();

    const totalPages = state.mergedPages.length;
    const tabs = generateSidebarTabsPreset({
      totalPages,
      count: 12,
      edge: "right",
      mergedPages: state.mergedPages,
    });
    const calendar = generateCalendarGridPreset({
      totalPages,
      sourcePage: 2,
      startWeekdayOffset: 4,
      daysInMonth: 31,
      firstTargetPage: 3,
    });
    const backStamp = generateBackToIndexPreset({ totalPages, targetPage: 1 });

    state.hotspots = [...tabs, ...calendar, ...backStamp];
    state.currentPage = 1;
    el.cfgTabCount.value = "12";
    el.cfgTabEdge.value = "right";
    el.cfgCalPage.value = "2";
    el.cfgCalOffset.value = "4";
    el.cfgCalTarget.value = "3";

    setMode("simulator");
    refreshAllViews();
    showToast(
      `Merged 2 Canva PDFs (10+10 = 20 pages) & created ${countTotalLinksToWrite()} GoodNotes links! Click any tab on the iPad to test.`,
      4500
    );
  } catch (err) {
    showToast(`Demo load error: ${err.message}`, 5000);
  }
}

function loadBrokenLinkAuditDemo() {
  try {
    state.sources = [];
    state.hotspots = [];
    state.selectedHotspotId = null;
    state.simHistory = [];
    state.simClicks = 0;

    appendPdfBytes(SAMPLES.auditBroken.filename, decodeSampleBytes(SAMPLES.auditBroken));
    el.auditIncludeExisting.checked = true;
    state.currentPage = 1;
    rebuildMergedPages();
    setMode("auditor");
    showToast("Audit complete: detected 3 broken links, 1 tiny (<36pt) target & 1 rotated CropBox page!");
  } catch (err) {
    showToast(`Audit demo error: ${err.message}`, 5000);
  }
}

// ============================================================================
// Canvas PDF Vector/Text Renderer + Hitbox Overlay
// ============================================================================

function pdfToCanvasPoint(px, py, cropBox, rotate, cw, ch) {
  const [cx0, cy0, cx1, cy1] = cropBox;
  const w = Math.max(1e-6, cx1 - cx0);
  const h = Math.max(1e-6, cy1 - cy0);
  let u, v;
  if (rotate === 90) {
    u = (py - cy0) / h;
    v = (px - cx0) / w;
  } else if (rotate === 180) {
    u = (cx1 - px) / w;
    v = (py - cy0) / h;
  } else if (rotate === 270) {
    u = (cy1 - py) / h;
    v = (cx1 - px) / w;
  } else {
    u = (px - cx0) / w;
    v = (cy1 - py) / h;
  }
  return [u * cw, v * ch];
}

function renderCanvas() {
  const hasPages = state.mergedPages.length > 0;
  el.canvasEmptyOverlay.classList.toggle("hidden", hasPages);
  if (!hasPages) {
    ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    el.ipadPageMeta.textContent = "No PDF loaded";
    return;
  }

  const page = state.mergedPages[state.currentPage - 1];
  const baseWidth = 990;
  const aspect = page.visualHeight / Math.max(1, page.visualWidth);
  const canvasW = baseWidth;
  const canvasH = Math.round(baseWidth * aspect);

  if (el.canvas.width !== canvasW || el.canvas.height !== canvasH) {
    el.canvas.width = canvasW;
    el.canvas.height = canvasH;
  }

  const scale = canvasW / page.visualWidth;

  // 1. Clean paper base
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvasW, canvasH);

  // 2. Render actual PDF content stream commands
  if (!page._previewCache) {
    page._previewCache = extractPreviewCommands(page);
  }
  const { commands } = page._previewCache;

  if (commands.length < 3) {
    // Fallback architectural blueprint for image-only external Canva PDFs
    ctx.fillStyle = "#faf8f4";
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.strokeStyle = "#d9d5cb";
    ctx.lineWidth = 1;
    for (let x = 40; x < canvasW; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvasH);
      ctx.stroke();
    }
    for (let y = 40; y < canvasH; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvasW, y);
      ctx.stroke();
    }
    ctx.fillStyle = "#4b5563";
    ctx.font = "600 18px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(`Page ${page.globalPageNumber} · ${page.sourceName}`, 36, 54);
    ctx.font = "13px ui-sans-serif, system-ui, sans-serif";
    ctx.fillStyle = "#6b7280";
    ctx.fillText(
      `Visual Size: ${Math.round(page.visualWidth)} × ${Math.round(page.visualHeight)} pt · Full original PDF graphics preserved losslessly on export.`,
      36,
      78
    );
  } else {
    for (const cmd of commands) {
      if (cmd.type === "path") {
        ctx.beginPath();
        for (const op of cmd.ops) {
          if (op.op === "re") {
            const [x1, y1] = pdfToCanvasPoint(op.x, op.y, page.cropBox, page.rotate, canvasW, canvasH);
            const [x2, y2] = pdfToCanvasPoint(op.x + op.w, op.y + op.h, page.cropBox, page.rotate, canvasW, canvasH);
            ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
          } else if (op.op === "m") {
            const [x, y] = pdfToCanvasPoint(op.x, op.y, page.cropBox, page.rotate, canvasW, canvasH);
            ctx.moveTo(x, y);
          } else if (op.op === "l") {
            const [x, y] = pdfToCanvasPoint(op.x, op.y, page.cropBox, page.rotate, canvasW, canvasH);
            ctx.lineTo(x, y);
          } else if (op.op === "h") {
            ctx.closePath();
          }
        }
        if (cmd.mode === "fill" || cmd.mode === "fillStroke") {
          ctx.fillStyle = cmd.fill;
          ctx.fill();
        }
        if (cmd.mode === "stroke" || cmd.mode === "fillStroke") {
          ctx.strokeStyle = cmd.stroke;
          ctx.lineWidth = Math.max(0.7, (cmd.lineWidth || 1) * scale);
          ctx.stroke();
        }
      } else if (cmd.type === "text") {
        const [tx, ty] = pdfToCanvasPoint(cmd.x, cmd.y, page.cropBox, page.rotate, canvasW, canvasH);
        const pxSize = Math.max(7, cmd.fontSize * scale);
        ctx.save();
        ctx.fillStyle = cmd.fill || "#1f2937";
        ctx.font = `${cmd.bold ? "700" : "400"} ${pxSize.toFixed(1)}px ui-sans-serif, system-ui, sans-serif`;
        ctx.translate(tx, ty);
        if (page.rotate === 90) ctx.rotate(Math.PI / 2);
        else if (page.rotate === 180) ctx.rotate(Math.PI);
        else if (page.rotate === 270) ctx.rotate(-Math.PI / 2);
        ctx.fillText(cmd.text, 0, 0);
        ctx.restore();
      }
    }
  }

  // 3. Draw Existing PDF Links (dashed overlay)
  if (page.existingLinks.length > 0 && (!el.optStripLinks.checked || state.hotspots.length === 0)) {
    for (const link of page.existingLinks) {
      const rx = link.visualRect.x * canvasW;
      const ry = link.visualRect.y * canvasH;
      const rw = Math.max(4, link.visualRect.w * canvasW);
      const rh = Math.max(4, link.visualRect.h * canvasH);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.fillStyle = link.isBroken ? "rgba(220, 38, 38, 0.20)" : "rgba(59, 130, 246, 0.14)";
      ctx.strokeStyle = link.isBroken ? "#dc2626" : "#2563eb";
      ctx.lineWidth = 2;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }

  // 4. Draw Studio Hotspots active on current page
  const activeHotspots = resolveHotspotsForPage(state.hotspots, state.currentPage, state.mergedPages.length, null);
  const isSim = state.mode === "simulator";

  for (const hs of activeHotspots) {
    const rx = hs.x * canvasW;
    const ry = hs.y * canvasH;
    const rw = hs.w * canvasW;
    const rh = hs.h * canvasH;
    const isSelected = !isSim && hs.id === state.selectedHotspotId;

    let fill = "rgba(14, 165, 233, 0.16)";
    let stroke = "rgba(14, 165, 233, 0.85)";
    if (hs.group === "sidebar-tab") {
      fill = isSim ? "rgba(31, 111, 84, 0.10)" : "rgba(31, 111, 84, 0.22)";
      stroke = isSim ? "rgba(31, 111, 84, 0.50)" : "rgba(31, 111, 84, 0.92)";
    } else if (hs.group === "calendar-day") {
      fill = isSim ? "rgba(79, 70, 229, 0.08)" : "rgba(79, 70, 229, 0.16)";
      stroke = isSim ? "rgba(79, 70, 229, 0.45)" : "rgba(79, 70, 229, 0.82)";
    } else if (hs.group === "back-to-index") {
      fill = isSim ? "rgba(217, 119, 6, 0.12)" : "rgba(217, 119, 6, 0.24)";
      stroke = isSim ? "rgba(217, 119, 6, 0.55)" : "rgba(217, 119, 6, 0.92)";
    }

    ctx.save();
    ctx.fillStyle = isSelected ? "rgba(16, 185, 129, 0.34)" : fill;
    ctx.strokeStyle = isSelected ? "#047857" : stroke;
    ctx.lineWidth = isSelected ? 3 : 1.4;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);

    // Compact target badge (visible in editor mode or if box is wide enough)
    if (!isSim && rw >= 38 && rh >= 22) {
      const badge = `→ P.${hs.targetPage}`;
      ctx.font = "700 10.5px ui-monospace, Menlo, monospace";
      const tw = ctx.measureText(badge).width + 8;
      ctx.fillStyle = isSelected ? "#065f46" : "rgba(17, 24, 39, 0.78)";
      ctx.fillRect(rx + rw - tw - 2, ry + rh - 16, tw, 14);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(badge, rx + rw - tw + 2, ry + rh - 5);
    }
    ctx.restore();
  }

  // 5. Draw live box being sketched
  if (state.pointer.active && state.pointer.kind === "draw") {
    const x1 = Math.min(state.pointer.startNormX, state.pointer.currNormX) * canvasW;
    const y1 = Math.min(state.pointer.startNormY, state.pointer.currNormY) * canvasH;
    const w = Math.abs(state.pointer.currNormX - state.pointer.startNormX) * canvasW;
    const h = Math.abs(state.pointer.currNormY - state.pointer.startNormY) * canvasH;
    ctx.save();
    ctx.fillStyle = "rgba(14, 165, 233, 0.26)";
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 3]);
    ctx.fillRect(x1, y1, w, h);
    ctx.strokeRect(x1, y1, w, h);
    ctx.restore();
  }

  // 6. Visual click ripple in simulator
  if (state.flashRect) {
    const f = state.flashRect;
    ctx.save();
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 4;
    ctx.strokeRect(f.x * canvasW, f.y * canvasH, f.w * canvasW, f.h * canvasH);
    ctx.restore();
  }

  // Update metadata labels
  el.ipadPageMeta.textContent = `Page ${state.currentPage} / ${state.mergedPages.length} · ${page.sourceName}`;
  el.pageGeometryMeta.textContent =
    `${Math.round(page.visualWidth)}×${Math.round(page.visualHeight)}pt · /Rotate ${page.rotate}° · CropBox [${page.cropBox.join(", ")}]`;
}

// ============================================================================
// Canvas Pointer Interaction (Editor Draw/Move & Live iPad Simulator Clicks)
// ============================================================================

function getNormalizedCanvasPos(evt) {
  const rect = el.canvas.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (evt.clientX - rect.left) / Math.max(1, rect.width)));
  const y = Math.max(0, Math.min(1, (evt.clientY - rect.top) / Math.max(1, rect.height)));
  return { x, y, clientX: evt.clientX - rect.left, clientY: evt.clientY - rect.top };
}

function hitTestCanvas(nx, ny) {
  if (!state.mergedPages.length) return null;
  const page = state.mergedPages[state.currentPage - 1];
  const active = resolveHotspotsForPage(state.hotspots, state.currentPage, state.mergedPages.length, null);
  for (let i = active.length - 1; i >= 0; i--) {
    const hs = active[i];
    if (nx >= hs.x && nx <= hs.x + hs.w && ny >= hs.y && ny <= hs.y + hs.h) {
      return { kind: "hotspot", item: hs };
    }
  }
  if (!el.optStripLinks.checked || state.hotspots.length === 0) {
    for (let i = page.existingLinks.length - 1; i >= 0; i--) {
      const l = page.existingLinks[i];
      const r = l.visualRect;
      if (nx >= r.x && nx <= r.x + r.w && ny >= r.y && ny <= r.y + r.h) {
        return { kind: "existing", item: l };
      }
    }
  }
  return null;
}

el.canvas.addEventListener("pointermove", (evt) => {
  if (!state.mergedPages.length) return;
  const pos = getNormalizedCanvasPos(evt);

  if (state.pointer.active) {
    if (state.pointer.kind === "draw") {
      state.pointer.currNormX = pos.x;
      state.pointer.currNormY = pos.y;
      renderCanvas();
      return;
    }
    if (state.pointer.kind === "move" && state.selectedHotspotId) {
      const target = state.hotspots.find((h) => h.id === state.selectedHotspotId);
      if (target) {
        target.x = Math.max(0, Math.min(1 - target.w, pos.x - state.pointer.dragOffsetX));
        target.y = Math.max(0, Math.min(1 - target.h, pos.y - state.pointer.dragOffsetY));
        renderCanvas();
      }
      return;
    }
  }

  const hit = hitTestCanvas(pos.x, pos.y);
  if (hit) {
    el.canvas.style.cursor = state.mode === "simulator" ? "pointer" : "grab";
    if (hit.kind === "hotspot") {
      el.canvasTooltip.textContent = `${hit.item.label} → Jump to Page ${hit.item.targetPage}`;
    } else if (hit.item.isBroken) {
      el.canvasTooltip.textContent = `BROKEN LINK: ${hit.item.brokenReason}`;
    } else {
      el.canvasTooltip.textContent = `Existing PDF Link → Page ${(hit.item.targetPageIndex ?? 0) + 1}`;
    }
    el.canvasTooltip.style.left = `${Math.min(el.canvasWrap.clientWidth - 200, pos.clientX + 12)}px`;
    el.canvasTooltip.style.top = `${Math.max(8, pos.clientY - 30)}px`;
    el.canvasTooltip.classList.remove("hidden");
  } else {
    el.canvas.style.cursor = state.drawMode && state.mode === "editor" ? "crosshair" : "default";
    el.canvasTooltip.classList.add("hidden");
  }
});

el.canvas.addEventListener("pointerleave", () => {
  el.canvasTooltip.classList.add("hidden");
});

el.canvas.addEventListener("pointerdown", (evt) => {
  if (!state.mergedPages.length) return;
  const pos = getNormalizedCanvasPos(evt);
  const hit = hitTestCanvas(pos.x, pos.y);

  // Simulator Mode: Click executes live GoodNotes navigation!
  if (state.mode === "simulator") {
    if (!hit) return;
    if (hit.kind === "hotspot") {
      const target = hit.item.targetPage;
      const fromPage = state.currentPage;
      state.simHistory.push(fromPage);
      state.simClicks++;
      state.currentPage = target;
      state.flashRect = { x: hit.item.x, y: hit.item.y, w: hit.item.w, h: hit.item.h };
      setTimeout(() => {
        state.flashRect = null;
        renderCanvas();
      }, 280);
      el.simBreadcrumb.textContent = `Page ${fromPage} → [${hit.item.label}] → Page ${target}`;
      el.simClickCounter.textContent = `${state.simClicks} click${state.simClicks === 1 ? "" : "s"} tested`;
      el.btnSimBack.disabled = state.simHistory.length === 0;
      refreshPageSelect();
      renderCanvas();
    } else if (hit.kind === "existing") {
      if (hit.item.isBroken) {
        showToast(`Broken Link Blocked: ${hit.item.brokenReason}`, 4000);
      } else if (typeof hit.item.targetPageIndex === "number") {
        const target = hit.item.targetPageIndex + 1;
        const fromPage = state.currentPage;
        state.simHistory.push(fromPage);
        state.simClicks++;
        state.currentPage = target;
        el.simBreadcrumb.textContent = `Page ${fromPage} → [Existing Link] → Page ${target}`;
        el.simClickCounter.textContent = `${state.simClicks} click${state.simClicks === 1 ? "" : "s"} tested`;
        el.btnSimBack.disabled = state.simHistory.length === 0;
        refreshPageSelect();
        renderCanvas();
      }
    }
    return;
  }

  // Editor Mode: Select/Move existing hitbox or Draw new box
  if (hit && hit.kind === "hotspot" && !state.drawMode) {
    const actual = state.hotspots.find((h) => h.id === hit.item.id);
    if (actual) {
      state.selectedHotspotId = actual.id;
      state.pointer = {
        active: true,
        kind: "move",
        startNormX: pos.x,
        startNormY: pos.y,
        currNormX: pos.x,
        currNormY: pos.y,
        dragOffsetX: pos.x - actual.x,
        dragOffsetY: pos.y - actual.y,
      };
      el.canvas.setPointerCapture(evt.pointerId);
      refreshInspector();
      renderCanvas();
    }
    return;
  }

  // Start drawing a custom hitbox
  state.pointer = {
    active: true,
    kind: "draw",
    startNormX: pos.x,
    startNormY: pos.y,
    currNormX: pos.x,
    currNormY: pos.y,
    dragOffsetX: 0,
    dragOffsetY: 0,
  };
  el.canvas.setPointerCapture(evt.pointerId);
});

el.canvas.addEventListener("pointerup", (evt) => {
  if (!state.pointer.active) return;
  const kind = state.pointer.kind;
  const { startNormX, startNormY, currNormX, currNormY } = state.pointer;
  state.pointer.active = false;
  state.pointer.kind = null;
  if (el.canvas.hasPointerCapture(evt.pointerId)) {
    el.canvas.releasePointerCapture(evt.pointerId);
  }

  if (kind === "draw") {
    const w = Math.abs(currNormX - startNormX);
    const h = Math.abs(currNormY - startNormY);
    if (w >= 0.015 && h >= 0.015) {
      const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const nextTarget = Math.min(state.mergedPages.length, state.currentPage + 1);
      state.hotspots.push({
        id,
        label: `Custom Link ${state.hotspots.length + 1}`,
        group: "custom",
        scope: "single",
        sourcePage: state.currentPage,
        targetPage: nextTarget,
        outline: false,
        x: Math.min(startNormX, currNormX),
        y: Math.min(startNormY, currNormY),
        w,
        h,
      });
      state.selectedHotspotId = id;
      state.drawMode = false;
      el.btnDrawMode.setAttribute("aria-pressed", "false");
      refreshAllViews();
      showToast(`Created custom hitbox on Page ${state.currentPage} → Page ${nextTarget}`);
    } else {
      state.selectedHotspotId = null;
      refreshInspector();
      renderCanvas();
    }
  } else if (kind === "move") {
    refreshAuditAndStats();
  }
});

// ============================================================================
// UI View Refreshes
// ============================================================================

function refreshFileList() {
  el.badgePageCount.textContent = `${state.mergedPages.length} page${state.mergedPages.length === 1 ? "" : "s"}`;
  if (!state.sources.length) {
    el.fileList.innerHTML =
      '<li class="empty-state">No PDFs loaded yet. Click a 1-Click Demo button above or add your Canva PDFs.</li>';
    return;
  }

  el.fileList.innerHTML = "";
  state.sources.forEach((src, idx) => {
    const li = document.createElement("li");
    li.className = "file-item";

    const meta = document.createElement("div");
    meta.className = "file-item-meta";
    const nameDiv = document.createElement("div");
    nameDiv.className = "file-item-name";
    nameDiv.textContent = `${idx + 1}. ${src.name}`;
    nameDiv.title = src.name;
    const subDiv = document.createElement("div");
    subDiv.className = "file-item-sub";
    subDiv.textContent = `${src.parsed.pages.length} pages · ${formatBytes(src.bytes.length)}`;
    meta.append(nameDiv, subDiv);

    const actions = document.createElement("div");
    actions.className = "file-item-actions";

    const btnUp = document.createElement("button");
    btnUp.type = "button";
    btnUp.className = "icon-btn";
    btnUp.textContent = "↑";
    btnUp.title = "Move earlier in merge order";
    btnUp.disabled = idx === 0;
    btnUp.addEventListener("click", () => {
      [state.sources[idx - 1], state.sources[idx]] = [state.sources[idx], state.sources[idx - 1]];
      rebuildMergedPages();
    });

    const btnDown = document.createElement("button");
    btnDown.type = "button";
    btnDown.className = "icon-btn";
    btnDown.textContent = "↓";
    btnDown.title = "Move later in merge order";
    btnDown.disabled = idx === state.sources.length - 1;
    btnDown.addEventListener("click", () => {
      [state.sources[idx + 1], state.sources[idx]] = [state.sources[idx], state.sources[idx + 1]];
      rebuildMergedPages();
    });

    const btnDel = document.createElement("button");
    btnDel.type = "button";
    btnDel.className = "icon-btn";
    btnDel.textContent = "✕";
    btnDel.title = "Remove PDF";
    btnDel.addEventListener("click", () => {
      state.sources.splice(idx, 1);
      rebuildMergedPages();
    });

    actions.append(btnUp, btnDown, btnDel);
    li.append(meta, actions);
    el.fileList.appendChild(li);
  });
}

function refreshPageSelect() {
  el.selectPage.innerHTML = "";
  const total = state.mergedPages.length;
  if (!total) {
    const opt = document.createElement("option");
    opt.value = "0";
    opt.textContent = "No pages loaded";
    el.selectPage.appendChild(opt);
    el.btnPrevPage.disabled = true;
    el.btnNextPage.disabled = true;
    return;
  }
  for (let i = 1; i <= total; i++) {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = `Page ${i} of ${total}`;
    if (i === state.currentPage) opt.selected = true;
    el.selectPage.appendChild(opt);
  }
  el.btnPrevPage.disabled = state.currentPage <= 1;
  el.btnNextPage.disabled = state.currentPage >= total;
}

function refreshInspector() {
  const hs = state.hotspots.find((h) => h.id === state.selectedHotspotId);
  if (!hs || !state.mergedPages.length) {
    el.inspectorTargetPill.textContent = "None selected";
    el.inspectorEmpty.classList.remove("hidden");
    el.inspectorForm.classList.add("hidden");
    return;
  }

  el.inspectorEmpty.classList.add("hidden");
  el.inspectorForm.classList.remove("hidden");
  el.inspectorTargetPill.textContent = `${hs.group} → P.${hs.targetPage}`;
  el.inpLabel.value = hs.label;
  el.inpTarget.max = String(state.mergedPages.length);
  el.inpTarget.value = String(hs.targetPage);
  el.inpScope.value = hs.scope || "all";

  const page = state.mergedPages[state.currentPage - 1];
  const wPt = hs.w * page.visualWidth;
  const hPt = hs.h * page.visualHeight;
  const ok = wPt >= MIN_TOUCH_TARGET_PT && hPt >= MIN_TOUCH_TARGET_PT;
  el.inpPtReadout.innerHTML = ok
    ? `Size: ${wPt.toFixed(1)} × ${hPt.toFixed(1)} pt · <strong class="ok-text">GoodNotes Touch OK (≥36pt)</strong>`
    : `Size: ${wPt.toFixed(1)} × ${hPt.toFixed(1)} pt · <strong class="warn-text">Below 36pt iPad minimum!</strong>`;
}

function refreshAuditAndStats() {
  const totalPages = state.mergedPages.length;
  const tabs = countSidebarTabs();
  const totalLinks = countTotalLinksToWrite();

  el.badgeHotspotCount.textContent = `${state.hotspots.length} rule${state.hotspots.length === 1 ? "" : "s"}`;
  el.statPages.textContent = String(totalPages);
  el.statTabs.textContent = String(tabs);
  el.statTotalLinks.textContent = totalLinks.toLocaleString("en-US");

  const isPro = Boolean(state.license?.valid);
  el.exportTierPill.textContent = isPro ? state.license.planLabel : "Free Tier";
  el.btnLicenseStatus.textContent = isPro
    ? `${state.license.planLabel} · Active`
    : "Free Plan · Unlock Pro";

  if (!totalPages) {
    state.lastAudit = null;
    el.badgeAuditPill.textContent = "—";
    el.badgeAuditPill.className = "mini-pill";
    return;
  }

  const report = auditDocument(state.mergedPages, state.hotspots, {
    includeExisting: el.auditIncludeExisting.checked,
  });
  state.lastAudit = report;

  el.badgeAuditPill.textContent = `${report.healthScore}`;
  el.badgeAuditPill.className = `mini-pill ${report.brokenLinks.length > 0 ? "is-bad" : "is-good"}`;

  // Update Auditor Panel UI
  el.auditScoreNum.textContent = `${report.healthScore}/100`;
  el.auditScoreNum.className = `audit-score-num ${
    report.healthScore < 70 ? "is-bad" : report.healthScore < 95 ? "is-warn" : ""
  }`;
  el.auditKpiLinks.textContent = String(report.totalLinks);
  el.auditKpiBroken.textContent = String(report.brokenLinks.length);
  el.auditKpiSmall.textContent = String(report.smallTouchTargets.length);
  el.auditKpiGeo.textContent = String(report.geometryNotes.length);

  el.auditIssuesList.innerHTML = "";

  const appendRow = (severity, title, desc, jumpPage) => {
    const row = document.createElement("div");
    row.className = `audit-row ${severity}`;
    const left = document.createElement("div");
    const t = document.createElement("div");
    t.className = "audit-row-title";
    t.textContent = title;
    const d = document.createElement("div");
    d.className = "audit-row-desc";
    d.textContent = desc;
    left.append(t, d);
    row.appendChild(left);

    if (jumpPage) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-outline btn-sm";
      btn.textContent = `Inspect Page ${jumpPage}`;
      btn.addEventListener("click", () => {
        state.currentPage = jumpPage;
        setMode("editor");
        refreshPageSelect();
        renderCanvas();
      });
      row.appendChild(btn);
    }
    el.auditIssuesList.appendChild(row);
  };

  for (const b of report.brokenLinks) {
    appendRow("is-error", `Broken Link on Page ${b.pageNumber} (${b.label})`, b.reason, b.pageNumber);
  }
  for (const s of report.smallTouchTargets) {
    appendRow("is-warn", `Small iPad Touch Target on Page ${s.pageNumber} (${s.label})`, s.reason, s.pageNumber);
  }
  for (const o of report.overlappingLinks) {
    appendRow("is-warn", `Overlapping Hitboxes on Page ${o.pageNumber}`, o.reason, o.pageNumber);
  }
  for (const g of report.geometryNotes) {
    appendRow("is-info", `Auto-Normalized Page ${g.pageNumber} Geometry`, g.message, g.pageNumber);
  }

  if (
    report.brokenLinks.length === 0 &&
    report.smallTouchTargets.length === 0 &&
    report.overlappingLinks.length === 0
  ) {
    appendRow(
      "is-ok",
      "All GoodNotes 6 Integrity Checks Passed!",
      `Audited ${report.totalLinks} link(s) across ${report.totalPages} page(s): 0 broken links, 0 tiny touch targets, 0 overlaps.`,
      null
    );
  }
}

function setMode(nextMode) {
  state.mode = nextMode;
  el.modeTabs.forEach((tab) => {
    const active = tab.dataset.mode === nextMode;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  });

  const isAud = nextMode === "auditor";
  const isSim = nextMode === "simulator";
  el.canvasView.classList.toggle("hidden", isAud);
  el.auditorView.classList.toggle("hidden", !isAud);
  el.simulatorBar.classList.toggle("hidden", !isSim);
  el.ipadShell.classList.toggle("is-simulator", isSim);

  if (isAud) {
    refreshAuditAndStats();
  } else {
    renderCanvas();
  }
}

function refreshAllViews() {
  refreshFileList();
  refreshPageSelect();
  refreshInspector();
  refreshAuditAndStats();
  renderCanvas();
}

// ============================================================================
// Export Actions & Entitlement Enforcement
// ============================================================================

function openProDialog(limitMessage = null) {
  if (limitMessage) {
    el.dialogLimitBanner.textContent = limitMessage;
    el.dialogLimitBanner.classList.remove("hidden");
  } else {
    el.dialogLimitBanner.classList.add("hidden");
  }
  el.checkoutStatusNote.classList.add("hidden");
  el.activeLicenseActions.classList.toggle("hidden", !state.license?.valid);
  if (typeof el.proDialog.showModal === "function") {
    el.proDialog.showModal();
  } else {
    el.proDialog.setAttribute("open", "");
  }
}

function runExport({ freeTestMode = false }) {
  if (!state.mergedPages.length) {
    showToast("Load a PDF or click the 1-Click 20-Page Demo first!");
    return;
  }

  const pageCount = state.mergedPages.length;
  const tabCount = countSidebarTabs();

  if (!freeTestMode) {
    const entitlement = checkExportEntitlement(
      { pageCount, tabCount, feature: "full_export" },
      state.license
    );
    if (!entitlement.allowed) {
      openProDialog(entitlement.reason);
      return;
    }
  }

  try {
    const t0 = performance.now();
    const res = buildMergedLinkedPdf(state.sources, {
      hotspots: state.hotspots,
      stripExistingLinks: el.optStripLinks.checked,
      includeOutlines: el.optOutlines.checked,
      maxPages: freeTestMode ? FREE_LIMITS.maxPages : undefined,
      maxTabs: freeTestMode ? FREE_LIMITS.maxTabs : undefined,
      title: freeTestMode ? "TabLinkPDF 15-Page GoodNotes Test Export" : "TabLinkPDF Full Hyperlinked Planner",
    });
    const elapsedMs = Math.round(performance.now() - t0);
    const filename = freeTestMode
      ? "TabLinkPDF_Free_15p_iPad_Test.pdf"
      : "TabLinkPDF_Full_GoodNotes_Planner.pdf";

    downloadBlob(res.bytes, filename, "application/pdf");

    const summary = `Exported ${res.stats.pageCount} pages · ${res.stats.linkCount} GoodNotes /Dest links · ${res.stats.outlineCount} Bookmarks · ${formatBytes(res.stats.byteLength)} (${elapsedMs} ms)`;
    el.exportFeedback.textContent = summary;
    showToast(summary, 5000);
  } catch (err) {
    el.exportFeedback.textContent = `Export failed: ${err.message}`;
    showToast(`Export failed: ${err.message}`, 5000);
  }
}

// ============================================================================
// Offline WebCrypto Ed25519 License Persistence
// ============================================================================

async function applyLicenseKey(keyStr, silent = false) {
  const res = await verifyLicenseKey(keyStr);
  if (res.valid) {
    state.license = res;
    try {
      localStorage.setItem(STORAGE_LICENSE_KEY, keyStr.trim());
    } catch {
      // ignore storage errors in private mode
    }
    el.licenseFeedback.textContent = `Verified offline via Ed25519! Active: ${res.planLabel} (${res.holder}, valid until ${res.exp}).`;
    el.licenseFeedback.className = "license-feedback is-ok";
    el.activeLicenseActions.classList.remove("hidden");
    el.dialogLimitBanner.classList.add("hidden");
    refreshAuditAndStats();
    if (!silent) showToast(`Unlocked ${res.planLabel}! Unlimited exports enabled.`);
    return true;
  } else {
    if (!silent) {
      el.licenseFeedback.textContent = `Rejected: ${res.reason}`;
      el.licenseFeedback.className = "license-feedback is-err";
    }
    return false;
  }
}

// ============================================================================
// Event Bindings
// ============================================================================

function bindEvents() {
  // Theme toggle
  let savedTheme = null;
  try {
    savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
  } catch {}
  if (savedTheme === "dark" || savedTheme === "light") {
    document.documentElement.dataset.theme = savedTheme;
  }
  el.btnThemeToggle.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme;
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const isDarkNow = cur === "dark" || (!cur && prefersDark);
    const next = isDarkNow ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(STORAGE_THEME_KEY, next);
    } catch {}
  });

  // 1-Click Demos
  el.btnDemoMerge.addEventListener("click", load20PageMergeDemo);
  el.btnEmptyDemoMerge.addEventListener("click", load20PageMergeDemo);
  el.btnDemoAudit.addEventListener("click", loadBrokenLinkAuditDemo);
  el.btnEmptyDemoAudit.addEventListener("click", loadBrokenLinkAuditDemo);

  // File Input & Drag-and-Drop
  el.fileInput.addEventListener("change", (e) => {
    handleUploadedFiles(e.target.files);
    e.target.value = "";
  });
  ["dragenter", "dragover"].forEach((ev) => {
    el.dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      el.dropzone.classList.add("is-dragover");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    el.dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      el.dropzone.classList.remove("is-dragover");
    });
  });
  el.dropzone.addEventListener("drop", (e) => {
    handleUploadedFiles(e.dataTransfer?.files);
  });

  // 1-Click Generators
  el.btnGenTabs.addEventListener("click", () => {
    if (!state.mergedPages.length) {
      showToast("Load a PDF first (or click the 1-Click 20-Page Demo).");
      return;
    }
    const count = Number(el.cfgTabCount.value) || 12;
    const edge = el.cfgTabEdge.value || "right";
    state.hotspots = state.hotspots.filter((h) => h.group !== "sidebar-tab");
    const generated = generateSidebarTabsPreset({
      totalPages: state.mergedPages.length,
      count,
      edge,
      mergedPages: state.mergedPages,
    });
    state.hotspots.push(...generated);
    state.selectedHotspotId = generated[0]?.id || null;
    refreshAllViews();
    showToast(`Created ${generated.length} master ${edge}-edge tabs across all ${state.mergedPages.length} pages!`);
  });

  el.btnGenCalendar.addEventListener("click", () => {
    if (!state.mergedPages.length) {
      showToast("Load a PDF first (or click the 1-Click 20-Page Demo).");
      return;
    }
    const sourcePage = Math.max(1, Math.min(state.mergedPages.length, Number(el.cfgCalPage.value) || 2));
    const offset = Number(el.cfgCalOffset.value) || 0;
    const firstTarget = Math.max(1, Math.min(state.mergedPages.length, Number(el.cfgCalTarget.value) || 3));
    state.hotspots = state.hotspots.filter(
      (h) => !(h.group === "calendar-day" && h.sourcePage === sourcePage)
    );
    const grid = generateCalendarGridPreset({
      totalPages: state.mergedPages.length,
      sourcePage,
      startWeekdayOffset: offset,
      daysInMonth: 31,
      firstTargetPage: firstTarget,
    });
    state.hotspots.push(...grid);
    state.currentPage = sourcePage;
    state.selectedHotspotId = grid[0]?.id || null;
    refreshAllViews();
    showToast(`Mapped ${grid.length} calendar days on Page ${sourcePage} → starting at Page ${firstTarget}!`);
  });

  el.btnGenBack.addEventListener("click", () => {
    if (!state.mergedPages.length) {
      showToast("Load a PDF first (or click the 1-Click 20-Page Demo).");
      return;
    }
    state.hotspots = state.hotspots.filter((h) => h.group !== "back-to-index");
    const stamp = generateBackToIndexPreset({ totalPages: state.mergedPages.length, targetPage: 1 });
    state.hotspots.push(...stamp);
    state.selectedHotspotId = stamp[0]?.id || null;
    refreshAllViews();
    showToast(`Stamped "HOME / INDEX" button across pages 2–${state.mergedPages.length} → Page 1!`);
  });

  el.btnDrawMode.addEventListener("click", () => {
    state.drawMode = !state.drawMode;
    el.btnDrawMode.setAttribute("aria-pressed", String(state.drawMode));
    if (state.drawMode) {
      setMode("editor");
      showToast("Drag anywhere on the PDF canvas to draw a custom clickable hitbox.");
    }
  });

  el.btnClearHotspots.addEventListener("click", () => {
    state.hotspots = [];
    state.selectedHotspotId = null;
    refreshAllViews();
    showToast("Cleared all studio link rules.");
  });

  // Colorway JSON Presets
  el.btnExportPreset.addEventListener("click", () => {
    if (!state.hotspots.length) {
      showToast("Generate or draw at least one tab/hitbox before exporting a preset.");
      return;
    }
    const entitlement = checkExportEntitlement({ feature: "json_preset_export" }, state.license);
    if (!entitlement.allowed) {
      openProDialog(entitlement.reason);
      return;
    }
    const json = exportLayoutPresetJson(state.hotspots, { name: "TabLinkPDF Colorway Preset" }, state.license);
    downloadBlob(new TextEncoder().encode(json), "tablinkpdf-layout-preset.json", "application/json");
    showToast(`Exported ${state.hotspots.length} layout rules to tablinkpdf-layout-preset.json!`);
  });

  el.presetFileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importLayoutPresetJson(text);
      state.hotspots = imported;
      state.selectedHotspotId = imported[0]?.id || null;
      refreshAllViews();
      showToast(`Imported ${imported.length} link rules from "${file.name}"!`);
    } catch (err) {
      showToast(`Preset import error: ${err.message}`, 4500);
    }
    e.target.value = "";
  });

  // Mode Tabs & Page Nav
  el.modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });
  el.btnPrevPage.addEventListener("click", () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      refreshPageSelect();
      refreshInspector();
      renderCanvas();
    }
  });
  el.btnNextPage.addEventListener("click", () => {
    if (state.currentPage < state.mergedPages.length) {
      state.currentPage++;
      refreshPageSelect();
      refreshInspector();
      renderCanvas();
    }
  });
  el.selectPage.addEventListener("change", () => {
    state.currentPage = Math.max(1, Number(el.selectPage.value) || 1);
    refreshPageSelect();
    refreshInspector();
    renderCanvas();
  });

  // Simulator Back Button
  el.btnSimBack.addEventListener("click", () => {
    if (!state.simHistory.length) return;
    const prev = state.simHistory.pop();
    state.currentPage = prev;
    el.btnSimBack.disabled = state.simHistory.length === 0;
    el.simBreadcrumb.textContent = `Back → Page ${prev}`;
    refreshPageSelect();
    renderCanvas();
  });

  // Auditor Controls
  el.auditIncludeExisting.addEventListener("change", refreshAuditAndStats);
  el.btnRunAudit.addEventListener("click", () => {
    refreshAuditAndStats();
    showToast("GoodNotes Broken-Link Audit refreshed.");
  });

  // Inspector Edits
  const syncInspectorToState = () => {
    const hs = state.hotspots.find((h) => h.id === state.selectedHotspotId);
    if (!hs) return;
    hs.label = el.inpLabel.value.trim() || hs.label;
    hs.targetPage = Math.max(1, Math.min(state.mergedPages.length || 1, Number(el.inpTarget.value) || 1));
    hs.scope = el.inpScope.value;
    if (hs.scope === "single") hs.sourcePage = state.currentPage;
    if (hs.scope === "range") hs.pageRange = [2, Math.max(2, state.mergedPages.length)];
    refreshInspector();
    refreshAuditAndStats();
    renderCanvas();
  };
  el.inpLabel.addEventListener("input", syncInspectorToState);
  el.inpTarget.addEventListener("input", syncInspectorToState);
  el.inpScope.addEventListener("change", syncInspectorToState);

  el.btnJumpTarget.addEventListener("click", () => {
    const hs = state.hotspots.find((h) => h.id === state.selectedHotspotId);
    if (hs) {
      state.currentPage = hs.targetPage;
      refreshPageSelect();
      renderCanvas();
    }
  });

  el.btnDeleteHotspot.addEventListener("click", () => {
    if (!state.selectedHotspotId) return;
    state.hotspots = state.hotspots.filter((h) => h.id !== state.selectedHotspotId);
    state.selectedHotspotId = null;
    refreshAllViews();
    showToast("Deleted selected hitbox.");
  });

  // Export Buttons & Options
  el.optStripLinks.addEventListener("change", renderCanvas);
  el.btnExportFreeTest.addEventListener("click", () => runExport({ freeTestMode: true }));
  el.btnExportFull.addEventListener("click", () => runExport({ freeTestMode: false }));

  // Pro Unlock Dialog (with Safari click-outside backdrop fallback!)
  el.btnLicenseStatus.addEventListener("click", () => openProDialog(null));
  el.btnOpenPricing.addEventListener("click", () => openProDialog(null));
  el.btnCloseDialog.addEventListener("click", () => el.proDialog.close());
  el.proDialog.addEventListener("click", (e) => {
    // Safari fallback for <dialog closedby="any">
    if (e.target === el.proDialog) {
      el.proDialog.close();
    }
  });

  el.checkoutButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const isPro = btn.dataset.plan === "shop_pro";
      const plan = isPro ? "Shop Pro ($19/mo)" : "Single-Planner Pass ($15 / 14 days)";
      const targetUrl = isPro ? GUMROAD_PRO_URL : GUMROAD_PASS_URL;
      el.checkoutStatusNote.innerHTML =
        `<strong>${plan} Gumroad Checkout:</strong> <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--c-primary-light, #2563eb);text-decoration:underline;">Click here to complete purchase on Gumroad</a>.<br>After purchase, Gumroad delivers your signed offline Ed25519 license key (<code>TPPRO-...</code> / <code>TPPASS-...</code>) instantly. Paste it below to unlock!`;
      el.checkoutStatusNote.classList.remove("hidden");
      try {
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      } catch (_) {}
    });
  });

  el.licenseForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = await applyLicenseKey(el.inputLicenseKey.value, false);
    if (ok) {
      el.inputLicenseKey.value = "";
    }
  });

  el.btnRemoveLicense.addEventListener("click", () => {
    state.license = null;
    try {
      localStorage.removeItem(STORAGE_LICENSE_KEY);
    } catch {}
    el.licenseFeedback.textContent = "License removed. Returned to Free Tier.";
    el.licenseFeedback.className = "license-feedback";
    el.activeLicenseActions.classList.add("hidden");
    refreshAuditAndStats();
  });
}

// ============================================================================
// Bootstrap
// ============================================================================

async function init() {
  bindEvents();
  try {
    const saved = localStorage.getItem(STORAGE_LICENSE_KEY);
    if (saved) {
      await applyLicenseKey(saved, true);
    }
  } catch {
    // ignore
  }
  const handleHash = () => {
    const hash = window.location.hash.toLowerCase();
    if (hash === "#auditor" || hash === "#audit") {
      setMode("auditor");
    }
  };
  handleHash();
  window.addEventListener("hashchange", handleHash);
  refreshAllViews();
}

init();
