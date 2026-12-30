/**
 * TabLinkPDF Studio — Browser Application Controller
 * Zero network requests, zero external CDNs, 100% local offline execution under connect-src 'none'.
 */

import {
  FREE_LIMITS,
  MONTH_LABELS,
  MONTH_NAMES,
  MIN_TOUCH_TARGET_PT,
  auditDocument,
  composePdfPages,
  pageOrderMap,
  rebaseHotspots,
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
import { previewFor, forgetPreview } from "./pdf-preview.js";
import { demoTestTabs, skippedTargets } from "./export-proof.js";
import { proofDialog } from "./proof-dialog.js";

const STORAGE_LICENSE_KEY = "tablinkpdf_license_key_v1";
const STORAGE_THEME_KEY = "tablinkpdf_theme_v1";
const MAX_HISTORY = 50;

export const GUMROAD_PASS_URL = "https://santorocapital.gumroad.com/l/tablinkpdf-pass";
export const GUMROAD_PRO_URL = "https://santorocapital.gumroad.com/l/tablinkpdf-pro";

// ============================================================================
// Application State
// ============================================================================

const state = {
  demo: null,
  reading: false,
  sources: [], // [{ id, name, bytes, parsed }]
  nextFileNumber: 1,
  mergedPages: [], // flattened parsed pages across sources with globalPageNumber & sourceName
  currentPage: 1, // 1-based
  hotspots: [],
  selectedHotspotId: null,
  hoveredHotspotId: null,
  mode: "editor", // 'editor' | 'simulator' | 'auditor'
  drawMode: false,
  heatmapOn: true,
  license: null, // result of verifyLicenseKey
  simHistory: [],
  simClicks: 0,
  lastAudit: null,
  // Undo / Redo History
  history: {
    undoStack: [],
    redoStack: [],
    inspectorSnapshot: null,
  },
  // Canvas pointer interaction
  pointer: {
    active: false,
    kind: null, // 'draw' | 'move' | 'resize'
    handle: null, // 'nw' | 'ne' | 'sw' | 'se'
    startNormX: 0,
    startNormY: 0,
    currNormX: 0,
    currNormY: 0,
    dragOffsetX: 0,
    dragOffsetY: 0,
    origRect: null,
    preDragSnapshot: null,
    moved: false,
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
  btnToggleHero: document.getElementById("btn-toggle-hero"),
  heroActiveSummaryText: document.getElementById("hero-active-summary-text"),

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
  cfgCalDays: document.getElementById("cfg-cal-days"),
  cfgCalRows: document.getElementById("cfg-cal-rows"),
  btnGenCalendar: document.getElementById("btn-gen-calendar"),

  btnGenBack: document.getElementById("btn-gen-back"),
  btnDrawMode: document.getElementById("btn-draw-mode"),
  btnClearHotspots: document.getElementById("btn-clear-hotspots"),

  btnExportPreset: document.getElementById("btn-export-preset"),
  presetFileInput: document.getElementById("preset-file-input"),

  modeTabs: document.querySelectorAll(".mode-tab"),
  badgeAuditPill: document.getElementById("badge-audit-pill"),
  btnUndo: document.getElementById("btn-undo"),
  btnRedo: document.getElementById("btn-redo"),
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
  btnHeatmapToggle: document.getElementById("btn-heatmap-toggle"),
  ipadTouchBadge: document.getElementById("ipad-touch-badge"),
  canvasWrap: document.getElementById("canvas-wrap"),
  canvas: document.getElementById("pdf-canvas"),
  canvasEmptyOverlay: document.getElementById("canvas-empty-overlay"),
  canvasDragHud: document.getElementById("canvas-drag-hud"),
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

  inspectorDrawer: document.getElementById("inspector-drawer"),
  inspectorTargetPill: document.getElementById("inspector-target-pill"),
  inspectorEmpty: document.getElementById("inspector-empty"),
  inspectorForm: document.getElementById("inspector-form"),
  inpLabel: document.getElementById("inp-label"),
  inpTarget: document.getElementById("inp-target"),
  inpScope: document.getElementById("inp-scope"),
  inpPtReadout: document.getElementById("inp-pt-readout"),
  btnApplyAllPages: document.getElementById("btn-apply-all-pages"),
  btnJumpTarget: document.getElementById("btn-jump-target"),
  btnDeleteHotspot: document.getElementById("btn-delete-hotspot"),

  exportTierPill: document.getElementById("export-tier-pill"),
  statPages: document.getElementById("stat-pages"),
  statTabs: document.getElementById("stat-tabs"),
  statTotalLinks: document.getElementById("stat-total-links"),
  safetyMeterPct: document.getElementById("safety-meter-pct"),
  safetyMeterBar: document.getElementById("safety-meter-bar"),
  safetyMeterFill: document.getElementById("safety-meter-fill"),
  safetyMeterDetail: document.getElementById("safety-meter-detail"),
  optStripLinks: document.getElementById("opt-strip-links"),
  optOutlines: document.getElementById("opt-outlines"),
  btnExportFreeTest: document.getElementById("btn-export-free-test"),
  btnExportFull: document.getElementById("btn-export-full"),
  exportFeedback: document.getElementById("export-feedback"),
  btnOpenPricing: document.getElementById("btn-open-pricing"),

  proDialog: document.getElementById("pro-dialog"),
  btnCloseDialog: document.getElementById("btn-close-dialog"),
  dialogLimitBanner: document.getElementById("dialog-limit-banner"),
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
// Utilities, Toast & Undo/Redo History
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

function cloneHotspots(list) {
  return list.map((h) => ({
    ...h,
    pageRange: Array.isArray(h.pageRange) ? [...h.pageRange] : undefined,
    pageRanges: h.pageRanges?.map(pair => [...pair]),
  }));
}

function createHistorySnapshot(label = "Edit") {
  return {
    label,
    order: state.sources.map(src => src.id),
    hotspots: cloneHotspots(state.hotspots),
    linkEdits: new Map(state.sources.map(src => [src.id, new Map(src.linkEdits)])),
    selectedHotspotId: state.selectedHotspotId,
  };
}

function pushUndoSnapshot(label = "Edit", prebuilt = null) {
  const snap = prebuilt || createHistorySnapshot(label);
  state.history.undoStack.push(snap);
  if (state.history.undoStack.length > MAX_HISTORY) {
    state.history.undoStack.shift();
  }
  state.history.redoStack = [];
  refreshHistoryButtons();
}

function clearHistory() {
  state.history.undoStack = [];
  state.history.redoStack = [];
  state.history.inspectorSnapshot = null;
  refreshHistoryButtons();
}

function refreshHistoryButtons() {
  if (el.btnUndo) {
    const canUndo = state.history.undoStack.length > 0;
    el.btnUndo.disabled = !canUndo;
    const last = state.history.undoStack[state.history.undoStack.length - 1];
    el.btnUndo.title = canUndo ? `Undo: ${last.label} (Cmd/Ctrl+Z)` : "Nothing to undo";
  }
  if (el.btnRedo) {
    const canRedo = state.history.redoStack.length > 0;
    el.btnRedo.disabled = !canRedo;
    const next = state.history.redoStack[state.history.redoStack.length - 1];
    el.btnRedo.title = canRedo ? `Redo: ${next.label} (Cmd/Ctrl+Shift+Z)` : "Nothing to redo";
  }
}

function restoreSnapshot(snapshot) {
  const positions = new Map(snapshot.order.map((id,i) => [id, i]));
  // Added files remain at the end. Removing a PDF discards the history,
  // so undo never needs to hold on to bytes from a deleted file.
  const rank = src => positions.get(src.id) ?? positions.size;
  state.sources.sort((a,b) => rank(a) - rank(b));
  state.hotspots = cloneHotspots(snapshot.hotspots);
  state.selectedHotspotId = snapshot.selectedHotspotId;
  for (const src of state.sources) src.linkEdits = new Map(snapshot.linkEdits.get(src.id));
  state.history.inspectorSnapshot = null;
  el.exportFeedback.textContent = "";
  rebuildMergedPages();
}

function performUndo() {
  if (!state.history.undoStack.length) return;
  const prev = state.history.undoStack.pop();
  state.history.redoStack.push(createHistorySnapshot(prev.label));
  restoreSnapshot(prev);
  showToast(`Undone: ${prev.label}`, 2200);
}

function performRedo() {
  if (!state.history.redoStack.length) return;
  const next = state.history.redoStack.pop();
  state.history.undoStack.push(createHistorySnapshot(next.label));
  restoreSnapshot(next);
  showToast(`Redone: ${next.label}`, 2200);
}

function countSidebarTabs() {
  return state.hotspots.filter((h) => h.group === "sidebar-tab").length;
}

// Month destinations refer to the current combined document. PDF link
// validity alone cannot tell whether a page really contains July.
const monthDialog = document.getElementById("month-dialog");
const monthFields = document.getElementById("month-pages");
const monthError = document.getElementById("month-error");
let pendingMonths = null;
function monthlyRules() {
  const tabs = state.hotspots.filter(h => h.group === "sidebar-tab");
  if (tabs.length !== 12 || !tabs.every((h,i) => h.id === "tab-" + (i + 1))) return [];
  return tabs;
}

function refreshMonthReview() {
  const tabs = monthlyRules();
  document.getElementById("month-review").hidden = !tabs.length;
  const text = document.getElementById("month-review-text");
  text.textContent = "";
  if (!tabs.length) return;
  const missing = tabs.filter(t => t.targetPage == null).length;
  text.textContent = missing ? "Check missing destinations before export." :
    "Check the page numbers and tap areas. " + tabs[6].label + " opens page " + tabs[6].targetPage + ".";
}

function setSidebarTabs(generated) {
  pushUndoSnapshot("Set tab destinations");
  state.hotspots = state.hotspots.filter(h => h.group !== "sidebar-tab");
  state.hotspots.push(...generated);
  state.selectedHotspotId = generated[0]?.id || null;
  refreshAllViews();
  showToast(generated.length + " tabs added. Check the destinations in your planner.");
}

function showMonths(tabs, editing) {
  if (state.reading || tabs.length !== 12 || !state.mergedPages.length) return;
  pendingMonths = { tabs, editing, document: state.mergedPages };
  const n = state.mergedPages.length;
  const empty = tabs.filter(t => t.targetPage == null).length;
  document.getElementById("month-note").textContent = empty ?
    (empty === 1 ? "One month needs a page number." : empty + " months need page numbers.") + " Fill in the blanks and check the suggested pages." :
    "Check all twelve destinations against your planner. You can change any page number.";
  let first = 1;
  document.getElementById("month-sources").textContent = state.sources.map(s => {
    const start = first;
    first += s.parsed.pages.length;
    return "File " + s.fileNumber + " · " + (first === start + 1 ? "page " + start : "pages " + start + "–" + (first - 1));
  }).join("   /   ");
  monthFields.replaceChildren();
  tabs.forEach((tab,i) => {
    const label = document.createElement("label");
    label.className = "field-sm";
    label.textContent = tab.label === MONTH_LABELS[i] ? MONTH_NAMES[i] : tab.label;
    const field = document.createElement("input");
    field.id = "month-page-" + (i+1);
    field.type = "text";
    field.autocomplete = "off";
    field.inputMode = "numeric";
    field.required = true;
    field.placeholder = "Page";
    if (tab.targetPage != null) field.value = String(tab.targetPage);
    field.addEventListener("input", () => {
      field.removeAttribute("aria-invalid");
      monthError.hidden = true;
    });
    label.append(field);
    monthFields.append(label);
  });
  monthError.hidden = true;
  monthDialog.showModal();
  monthDialog.scrollTop = 0;
}

document.getElementById("review-months").addEventListener("click", () => showMonths(monthlyRules(),true));
for (const id of ["cancel-months","close-months"]) {
  document.getElementById(id).addEventListener("click", () => monthDialog.close());
}
monthDialog.addEventListener("close", () => {
  if (!monthDialog.open) {
    pendingMonths = null;
    monthFields.replaceChildren();
  }
});
document.getElementById("month-form").addEventListener("submit", event => {
  event.preventDefault();
  if (!pendingMonths || !monthDialog.open) return;
  const {tabs,editing,document:pages} = pendingMonths;
  if (pages !== state.mergedPages || state.reading) {
    monthDialog.close();
    showToast("The file order changed. Please check the month pages again.");
    return;
  }
  const numbers = [];
  const fields = monthFields.querySelectorAll("input");
  for (const field of fields) {
    const raw = field.value.trim(), p = Number(raw);
    if (!/^[0-9]+$/.test(raw) || !Number.isInteger(p) || p < 1 || p > pages.length) {
      field.setAttribute("aria-invalid","true");
      monthError.textContent = "Enter a page from 1 to " + pages.length + " for " + field.parentElement.textContent + ".";
      monthError.hidden = false;
      field.focus();
      return;
    }
    numbers.push(p);
  }
  monthDialog.close();
  if (!editing) {
    setSidebarTabs(tabs.map((h,i) => ({...h,targetPage:numbers[i]})));
  } else if (tabs.some((h,i) => h.targetPage !== numbers[i])) {
    pushUndoSnapshot("Change month pages");
    tabs.forEach((h,i) => { h.targetPage = numbers[i]; });
    refreshAllViews();
    showToast("Month destinations updated. Try the links in the simulator.");
  }
});


function countTotalLinksToWrite() {
  const totalPages = state.mergedPages.length;
  if (!totalPages) return 0;
  let total = 0;
  for (let p = 1; p <= totalPages; p++) {
    total += resolveHotspotsForPage(state.hotspots, p, totalPages, null).length;
  }
  return total;
}

function drawRoundedRectPath(c, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.arcTo(x + w, y, x + w, y + h, rad);
  c.arcTo(x + w, y + h, x, y + h, rad);
  c.arcTo(x, y + h, x, y, rad);
  c.arcTo(x, y, x + w, y, rad);
  c.closePath();
}

// ============================================================================
// Document Management & Merging State
// ============================================================================

function countLabel(n, noun) {
  return n + " " + noun + (n === 1 ? "" : "s");
}

function syncStudioActiveChrome() {
  const hasDoc = state.mergedPages.length > 0;
  document.body.classList.toggle("studio-active", hasDoc);
  document.body.classList.toggle("has-demo", Boolean(hasDoc && state.demo));
  el.btnGenTabs.disabled = !hasDoc || state.reading;
  refreshMonthReview();
  el.btnExportFull.disabled = !hasDoc;
  const full = checkExportEntitlement({pageCount:state.mergedPages.length,tabCount:countSidebarTabs()},state.license);
  el.btnExportFull.textContent = !hasDoc ? "Export full planner" :
    full.allowed ? (full.tier === "free" ? "Export PDF free" : "Export full planner") :
    (state.demo === "merge" ? "Test a link across files" : "Check full export before paying");
  document.querySelector(".export-price").textContent = hasDoc && full.allowed ?
    (full.tier === "free" ? "This file fits the free limit. No pass needed." : "Your plan covers the full export.") :
    "Test links free. The full planner costs $15 once, including revisions for 14 days from purchase.";
  el.btnExportFreeTest.disabled = !hasDoc;
  document.getElementById("example-note").hidden = !(hasDoc && state.demo);
  if (!hasDoc) {
    document.body.classList.remove("hero-expanded");
  }
  if (el.btnToggleHero) {
    const expanded = document.body.classList.contains("hero-expanded");
    el.btnToggleHero.setAttribute("aria-expanded", String(expanded));
    el.btnToggleHero.textContent = expanded ? "Compact View ↑" : "Overview ↓";
  }
  if (hasDoc && el.heroActiveSummaryText) {
    const totalPages = state.mergedPages.length;
    const totalLinks = countTotalLinksToWrite();
    const smallCount = state.lastAudit?.smallTouchTargets?.length || 0;
    const brokenCount = state.lastAudit?.brokenLinks?.length || 0;
    const overlapCount = state.lastAudit?.overlappingLinks?.length || 0;
    const statusBadge =
      brokenCount > 0
        ? countLabel(brokenCount, "broken link")
        : overlapCount > 0
        ? "overlapping tap areas"
        : smallCount > 0
        ? countLabel(smallCount, "target") + " below 36 pt"
        : `all targets ≥36 pt`;
    el.heroActiveSummaryText.textContent =
      (state.demo ? "Example" : "Your planner") + " · " + countLabel(totalPages, "page") + " · " +
      (state.lastAudit?.totalLinks || totalLinks ? countLabel(state.lastAudit?.totalLinks || totalLinks, "link") + " · " + statusBadge : "No links detected");
  }
}

function rebuildMergedPages({ moveRules = false } = {}) {
  const merged = composePdfPages(state.sources);
  const map = pageOrderMap(state.mergedPages, merged);
  const moved = map.some((page,i) => i > 0 && page !== i);
  if (moveRules) {
    state.hotspots = rebaseHotspots(state.hotspots, map);
    if (!state.hotspots.some(h => h.id === state.selectedHotspotId)) state.selectedHotspotId = null;
  }
  if (moved || merged.length !== state.mergedPages.length) {
    el.exportFeedback.textContent = "";
    state.history.inspectorSnapshot = null;
    state.hoveredHotspotId = null;
  }
  if (moved) {
    state.currentPage = map[state.currentPage] || Math.min(merged.length, state.currentPage);
    state.simHistory = state.simHistory.map(p => map[p]).filter(Number.isInteger);
    for (const field of [el.cfgCalPage,el.cfgCalTarget]) {
      const pos = field.valueAsNumber;
      if (pos > 0 && pos < map.length) field.value = map[pos] ?? "";
    }
    el.simBreadcrumb.textContent = "Choose a link to test its destination";
  }
  // Keep the selected link attached to its source if files change order.
  const selected = state.mergedPages[repair.page.valueAsNumber - 1];
  if (repair.panel.open && selected) {
    const updated = merged.find(p => p.sourceId === selected.sourceId && p.sourcePageIndex === selected.sourcePageIndex);
    if (updated) repair.page.value = String(updated.globalPageNumber);
    else repair.panel.open = false;
  }
  state.mergedPages = merged;
  if (state.currentPage > merged.length) {
    state.currentPage = Math.max(1, merged.length);
  }
  if (merged.length > 0 && state.currentPage < 1) {
    state.currentPage = 1;
  }

  // Retain original destinations for the auditor after a partial removal.
  // Never point every missing date or tab at the last remaining page.
  if (!merged.length) {
    resetProject(null);
    if (location.protocol.startsWith("http")) history.replaceState(null, "", location.pathname);
    setMode("editor");
  }
  state.simHistory = state.simHistory.filter(page => page >= 1 && page <= merged.length);
  el.btnSimBack.disabled = !state.simHistory.length;

  refreshAllViews();
}

function resetProject(demo) {
  forgetPreview();
  state.located = null;
  document.getElementById("located-link").hidden = true;
  state.demo = demo;
  el.optStripLinks.checked = false;
  el.auditIncludeExisting.checked = true;
  repair.panel.open = false;
  repair.page.value = "1";
  repair.link.replaceChildren();
  repair.log.replaceChildren();
  state.sources = [];
  state.nextFileNumber = 1;
  state.mergedPages = [];
  state.currentPage = 1;
  state.hotspots = [];
  state.selectedHotspotId = null;
  state.hoveredHotspotId = null;
  state.simHistory = [];
  state.simClicks = 0;
  el.simBreadcrumb.textContent = "Choose a link to test its destination";
  el.simClickCounter.textContent = "0 taps tested";
  state.lastAudit = null;
  state.drawMode = false;
  state.pointer.active = false;
  state.pointer.preDragSnapshot = null;
  clearHistory();
  el.btnSimBack.disabled = true;
  el.exportFeedback.textContent = "";
  el.auditIssuesList.replaceChildren();
  el.cfgCalDays.value = demo === "merge" ? "3" : "31";
  el.cfgCalRows.value = "5";
}

let sourceSequence = 0;
function readPdfSource(name, bytes) {
  const parsed = parsePdf(bytes, name);
  if (!parsed.pages.length) throw new Error("This PDF has no readable pages.");
  return { id: "pdf-" + (++sourceSequence), name, bytes, parsed, linkEdits:new Map() };
}

function appendPdfBytes(name, bytes) {
  state.sources.push(readPdfSource(name, bytes));
}

async function handleUploadedFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length || state.reading) return;
  state.reading = true;
  el.btnGenTabs.disabled = true;
  const incoming = [];
  let failed = 0;
  try {
    for (const file of files) {
      try {
        incoming.push(readPdfSource(file.name, new Uint8Array(await file.arrayBuffer())));
      } catch {
        failed++;
      }
    }
    if (!incoming.length) {
      showToast("No readable PDF found. Try an unprotected PDF export. Your current pages are unchanged.", 5500);
      return;
    }
    const previousDemo = state.demo;
    if (previousDemo) {
      resetProject(null);
      if (location.protocol.startsWith("http")) history.replaceState(null, "", location.pathname);
    }
    state.sources.push(...incoming);
    rebuildMergedPages();
    if (previousDemo) setMode(previousDemo === "audit" ? "auditor" : "editor");
    if (state.mode === "auditor") document.querySelector(".workspace-toolbar").scrollIntoView({block:"start"});
    const count = state.mergedPages.length;
    showToast((previousDemo ? "Example removed. " : "") + count + (count === 1 ? " page" : " pages") +
      " opened on your device." + (failed ? " Unreadable PDFs skipped: " + failed : ""));
  } finally {
    state.reading = false;
    el.btnGenTabs.disabled = state.mergedPages.length === 0;
  }
}

// ============================================================================
// 1-Click Demos (Zero fetch — decoded directly from samples_bundle.js)
// ============================================================================

function load20PageMergeDemo({ autoDemo = false } = {}) {
  try {
    if (state.reading) return;
    resetProject("merge");
    state.heatmapOn = true;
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
      daysInMonth: 3, // Only January 1–3 have daily sheets in this sample.
      firstTargetPage: 3,
    });
    const backStamp = generateBackToIndexPreset({ totalPages, targetPage: 1 });

    state.hotspots = [...tabs, ...calendar, ...backStamp];
    // Open directly on Page 2 (January 2027 Calendar + 12 Monthly Tabs + Home button!)
    state.currentPage = Math.min(2, totalPages);
    state.selectedHotspotId = tabs[0]?.id || null;

    el.cfgTabCount.value = "12";
    el.cfgTabEdge.value = "right";
    el.cfgCalPage.value = "2";
    el.cfgCalOffset.value = "4";
    el.cfgCalTarget.value = "3";

    syncHeatmapToggleUi();
    el.simBreadcrumb.textContent = "Tap a month, January 1–3, or Home";
    el.simClickCounter.textContent = `${countTotalLinksToWrite()} live links ready`;
    el.btnSimBack.disabled = true;

    setMode("simulator");
    refreshAllViews();

    if (!autoDemo) {
      showToast(
        `Merged 2 Canva PDFs (10+10 = 20 pages) & created ${countTotalLinksToWrite()} GoodNotes links! Click any tab on the iPad to test.`,
        4500
      );
    }
  } catch (err) {
    showToast(`Demo load error: ${err.message}`, 5000);
  }
}

function loadBrokenLinkAuditDemo() {
  try {
    if (state.reading) return;
    resetProject("audit");
    state.heatmapOn = true;
    appendPdfBytes(SAMPLES.auditBroken.filename, decodeSampleBytes(SAMPLES.auditBroken));
    el.auditIncludeExisting.checked = true;
    state.currentPage = 1;
    rebuildMergedPages();
    setMode("auditor");
    window.scrollTo({top:0, behavior:"instant"});
  } catch (err) {
    showToast(`Audit demo error: ${err.message}`, 5000);
  }
}

function syncHeatmapToggleUi() {
  if (!el.btnHeatmapToggle) return;
  el.btnHeatmapToggle.classList.toggle("is-on", state.heatmapOn);
  el.btnHeatmapToggle.setAttribute("aria-pressed", String(state.heatmapOn));
  el.btnHeatmapToggle.textContent = state.heatmapOn ? "Heatmap: ON" : "Heatmap: OFF";
}

// ============================================================================
// Canvas PDF Vector/Text Renderer + Warm Papeterie Interactive Overlays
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

function getHotspotColors(hs, { isSim, isHeatmap, isSelected, isHovered, isSmall }) {
  if (hs.group === "sidebar-tab") {
    return {
      fill: isSelected
        ? "rgba(200, 109, 81, 0.34)"
        : isHovered
        ? "rgba(200, 109, 81, 0.28)"
        : isHeatmap || !isSim
        ? "rgba(200, 109, 81, 0.18)"
        : "rgba(200, 109, 81, 0.06)",
      stroke: isSmall ? "#C48232" : isSelected ? "#2D241E" : "#C86D51",
      badgeBg: isSelected ? "#2D241E" : "#AE583E",
      glow: "rgba(200, 109, 81, 0.24)",
    };
  }
  if (hs.group === "calendar-day") {
    return {
      fill: isSelected
        ? "rgba(78, 110, 88, 0.30)"
        : isHovered
        ? "rgba(78, 110, 88, 0.24)"
        : isHeatmap || !isSim
        ? "rgba(78, 110, 88, 0.11)"
        : "rgba(78, 110, 88, 0.04)",
      stroke: isSmall ? "#C48232" : isSelected ? "#2C4834" : "rgba(78, 110, 88, 0.78)",
      badgeBg: "#3D5745",
      glow: "rgba(78, 110, 88, 0.20)",
    };
  }
  if (hs.group === "back-to-index") {
    return {
      fill: isSelected
        ? "rgba(196, 146, 62, 0.34)"
        : isHovered
        ? "rgba(196, 146, 62, 0.28)"
        : isHeatmap || !isSim
        ? "rgba(196, 146, 62, 0.20)"
        : "rgba(196, 146, 62, 0.06)",
      stroke: isSmall ? "#C48232" : isSelected ? "#7A5515" : "#C4923E",
      badgeBg: "#7A5515",
      glow: "rgba(196, 146, 62, 0.24)",
    };
  }
  return {
    fill: isSelected
      ? "rgba(110, 95, 85, 0.30)"
      : isHovered
      ? "rgba(110, 95, 85, 0.24)"
      : "rgba(110, 95, 85, 0.16)",
    stroke: isSmall ? "#C48232" : isSelected ? "#2D241E" : "#6E5F55",
    badgeBg: "#2D241E",
    glow: "rgba(110, 95, 85, 0.20)",
  };
}

function getHandlePositions(hs, canvasW, canvasH) {
  const rx = hs.x * canvasW;
  const ry = hs.y * canvasH;
  const rw = hs.w * canvasW;
  const rh = hs.h * canvasH;
  return [
    { key: "nw", x: rx, y: ry, cursor: "nwse-resize" },
    { key: "ne", x: rx + rw, y: ry, cursor: "nesw-resize" },
    { key: "sw", x: rx, y: ry + rh, cursor: "nesw-resize" },
    { key: "se", x: rx + rw, y: ry + rh, cursor: "nwse-resize" },
  ];
}

function renderCanvas() {
  const hasPages = state.mergedPages.length > 0;
  el.canvasEmptyOverlay.classList.toggle("hidden", hasPages);
  if (!hasPages) {
    forgetPreview();
    ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    el.ipadPageMeta.textContent = "Ready for PDF";
    return;
  }
  if (state.mode === "auditor") return;

  const page = state.mergedPages[state.currentPage - 1];
  const aspect = page.visualHeight / Math.max(1, page.visualWidth);
  const canvasW = Math.max(1, Math.min(990, Math.floor(8192 / aspect)));
  const canvasH = Math.max(1, Math.min(8192, Math.round(canvasW * aspect)));

  if (el.canvas.width !== canvasW || el.canvas.height !== canvasH) {
    el.canvas.width = canvasW;
    el.canvas.height = canvasH;
  }

  const scale = canvasW / page.visualWidth;

  // 1. Clean warm ivory paper base
  ctx.fillStyle = "#FFFEFC";
  ctx.fillRect(0, 0, canvasW, canvasH);

  // 2. The built-in examples use simple vector commands. For imported pages
  // show the original artwork, including images, underneath our link overlay.
  const raster = state.demo ? null : previewFor(
    state.sources[page.sourceIdx], page.sourcePageIndex, canvasW, canvasH, renderCanvas
  );
  el.canvas.dataset.preview = raster?.state || "sample";
  if ((!raster || raster.state === "simplified") && !page._previewCache) {
    page._previewCache = extractPreviewCommands(page);
  }
  const commands = page._previewCache?.commands || [];

  if (raster?.canvas) {
    ctx.drawImage(raster.canvas, 0, 0);
  } else if (raster?.state === "rendering" || !commands.length) {
    ctx.fillStyle = "#FAF6F0";
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.strokeStyle = "#E8DFD5";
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
    ctx.fillStyle = "#2D241E";
    ctx.font = "600 18px Palatino, Georgia, serif";
    ctx.fillText(`Page ${page.globalPageNumber} · ${page.sourceName}`, 36, 54);
    ctx.font = "13px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillStyle = "#6E5F55";
    ctx.fillText(
      raster?.state === "rendering" ? "Rendering on your device…" : "Artwork unavailable. Check this page in the exported PDF.",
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
        ctx.fillStyle = cmd.fill || "#2D241E";
        ctx.font = `${cmd.bold ? "700" : "400"} ${pxSize.toFixed(1)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.translate(tx, ty);
        if (page.rotate === 90) ctx.rotate(Math.PI / 2);
        else if (page.rotate === 180) ctx.rotate(Math.PI);
        else if (page.rotate === 270) ctx.rotate(-Math.PI / 2);
        ctx.fillText(cmd.text, 0, 0);
        ctx.restore();
      }
    }
  }

  // 3. Draw Existing PDF Links (dashed Warm Papeterie overlay)
  const notice = document.getElementById("located-link");
  if (state.located && (!page.existingLinks.includes(state.located) || el.optStripLinks.checked)) state.located = null;
  notice.hidden = !state.located;
  if (state.located) {
    document.getElementById("located-label").textContent =
      "Page " + state.currentPage + " · Link " + (state.located.originalIndex + 1) + " · " + originalLabel(state.located);
  }
  if (page.existingLinks.length > 0 && (!el.optStripLinks.checked)) {
    for (const link of page.existingLinks) {
      const rx = link.visualRect.x * canvasW;
      const ry = link.visualRect.y * canvasH;
      const rw = Math.max(4, link.visualRect.w * canvasW);
      const rh = Math.max(4, link.visualRect.h * canvasH);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.fillStyle = link.isBroken ? "rgba(189, 75, 75, 0.22)" : "rgba(78, 110, 88, 0.14)";
      ctx.strokeStyle = link.isBroken ? "#BD4B4B" : "#4E6E58";
      ctx.lineWidth = 2;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }

  if (state.located) {
    const r = state.located.visualRect;
    const box = [r.x*canvasW,r.y*canvasH,r.w*canvasW,r.h*canvasH];
    ctx.save();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 12;
    ctx.strokeRect(...box);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#132b56";
    ctx.strokeRect(...box);
    ctx.restore();
  }

  // 4. Draw Studio Hotspots active on current page (Warm Papeterie CI + Live Heatmap)
  const activeHotspots = resolveHotspotsForPage(state.hotspots, state.currentPage, state.mergedPages.length, null);
  const isSim = state.mode === "simulator";
  const isHeatmap = state.heatmapOn;

  let selectedHsOnPage = null;

  for (const hs of activeHotspots) {
    const rx = hs.x * canvasW;
    const ry = hs.y * canvasH;
    const rw = hs.w * canvasW;
    const rh = hs.h * canvasH;
    const wPt = hs.w * page.visualWidth;
    const hPt = hs.h * page.visualHeight;
    const isSmall = wPt < MIN_TOUCH_TARGET_PT || hPt < MIN_TOUCH_TARGET_PT;
    const isSelected = hs.id === state.selectedHotspotId;
    const isHovered = hs.id === state.hoveredHotspotId;
    const isActiveTarget = hs.group === "sidebar-tab" && hs.targetPage === state.currentPage;

    if (isSelected) selectedHsOnPage = hs;

    const palette = getHotspotColors(hs, {
      isSim,
      isHeatmap,
      isSelected: !isSim && isSelected,
      isHovered,
      isSmall,
    });

    ctx.save();
    if (isHeatmap && (hs.group === "sidebar-tab" || hs.group === "back-to-index" || isHovered || isActiveTarget)) {
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = isHovered || isActiveTarget ? 12 : 6;
    }

    drawRoundedRectPath(ctx, rx, ry, rw, rh, 5);
    ctx.fillStyle = isActiveTarget && isSim && isHeatmap ? "rgba(200, 109, 81, 0.30)" : palette.fill;
    ctx.fill();

    ctx.shadowBlur = 0;
    if (isSmall) ctx.setLineDash([4, 3]);
    ctx.strokeStyle = isActiveTarget && isSim ? "#AE583E" : palette.stroke;
    ctx.lineWidth = (!isSim && isSelected) || isHovered || isActiveTarget ? 2.4 : isHeatmap ? 1.6 : 1.1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Touch-safe indicator dot on sidebar tabs & home button when heatmap or editor is active
    if ((isHeatmap || !isSim) && (hs.group === "sidebar-tab" || hs.group === "back-to-index") && rw >= 34 && rh >= 24) {
      ctx.beginPath();
      ctx.arc(rx + rw - 7, ry + 7, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isSmall ? "#C48232" : "#3E7355";
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Crisp destination pill badge (shown in Editor mode AND in Simulator mode when Heatmap is ON!)
    const showBadge = (!isSim || isHeatmap || isHovered) && rw >= 44 && rh >= 24;
    if (showBadge) {
      // Keep calendar badges ultra-subtle so day numbers stay crisp
      const isCal = hs.group === "calendar-day";
      if (!isCal || !isSim || isHovered || hs.label === "Day 1" || hs.label === "Day 15") {
        const badge = hs.targetPage == null ? "Set target" : `→ P.${hs.targetPage}`;
        ctx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        const tw = ctx.measureText(badge).width + 8;
        const bh = 14;
        const bx = rx + rw - tw - 3;
        const by = ry + rh - bh - 3;

        drawRoundedRectPath(ctx, bx, by, tw, bh, 4);
        ctx.fillStyle = isSmall ? "#C48232" : palette.badgeBg;
        ctx.globalAlpha = isCal && isSim && !isHovered ? 0.82 : 0.94;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(badge, bx + 4, by + 10.2);
      }
    }

    ctx.restore();
  }

  // 5. Direct Corner Resize Handles for Selected Link (Editor mode)
  if (!isSim && selectedHsOnPage) {
    const handles = getHandlePositions(selectedHsOnPage, canvasW, canvasH);
    ctx.save();
    for (const h of handles) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "#C86D51";
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Draw live box being sketched
  if (state.pointer.active && state.pointer.kind === "draw") {
    const x1 = Math.min(state.pointer.startNormX, state.pointer.currNormX) * canvasW;
    const y1 = Math.min(state.pointer.startNormY, state.pointer.currNormY) * canvasH;
    const w = Math.abs(state.pointer.currNormX - state.pointer.startNormX) * canvasW;
    const h = Math.abs(state.pointer.currNormY - state.pointer.startNormY) * canvasH;
    ctx.save();
    ctx.fillStyle = "rgba(200, 109, 81, 0.24)";
    ctx.strokeStyle = "#C86D51";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 3]);
    ctx.fillRect(x1, y1, w, h);
    ctx.strokeRect(x1, y1, w, h);
    ctx.restore();
  }

  // 7. Visual click ripple in simulator
  if (state.flashRect) {
    const f = state.flashRect;
    ctx.save();
    drawRoundedRectPath(ctx, f.x * canvasW - 3, f.y * canvasH - 3, f.w * canvasW + 6, f.h * canvasH + 6, 7);
    ctx.strokeStyle = "#C86D51";
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
  }

  // Update metadata labels
  el.ipadPageMeta.textContent = (raster?.state === "simplified" ? "Simplified preview · " : "") +
    `Page ${state.currentPage}/${state.mergedPages.length} · ${page.sourceName}`;
  el.pageGeometryMeta.textContent =
    `${Math.round(page.visualWidth)}×${Math.round(page.visualHeight)}pt · Rotation ${page.rotate}°`;
}

// ============================================================================
// Canvas Pointer Interaction (Draw, Move, Corner Resize & Live iPad Simulator)
// ============================================================================

function getNormalizedCanvasPos(evt) {
  const rect = el.canvas.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (evt.clientX - rect.left) / Math.max(1, rect.width)));
  const y = Math.max(0, Math.min(1, (evt.clientY - rect.top) / Math.max(1, rect.height)));
  return { x, y, clientX: evt.clientX - rect.left, clientY: evt.clientY - rect.top, rect };
}

function hitTestResizeHandle(pos) {
  if (state.mode !== "editor" || !state.selectedHotspotId || state.drawMode || !state.mergedPages.length) {
    return null;
  }
  const active = resolveHotspotsForPage(state.hotspots, state.currentPage, state.mergedPages.length, null);
  const selected = active.find((h) => h.id === state.selectedHotspotId);
  if (!selected) return null;

  const scaleX = el.canvas.width / Math.max(1, pos.rect.width);
  const scaleY = el.canvas.height / Math.max(1, pos.rect.height);
  const cx = pos.clientX * scaleX;
  const cy = pos.clientY * scaleY;
  const handles = getHandlePositions(selected, el.canvas.width, el.canvas.height);
  const hitRadius = 11 * Math.max(1, scaleX);

  for (const h of handles) {
    const dist = Math.hypot(cx - h.x, cy - h.y);
    if (dist <= hitRadius) {
      return { handle: h.key, cursor: h.cursor, hotspot: selected };
    }
  }
  return null;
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
  if (!el.optStripLinks.checked) {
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

function updateDragHud(hsOrRect, pos) {
  if (!el.canvasDragHud || !state.mergedPages.length) return;
  const page = state.mergedPages[state.currentPage - 1];
  const wPt = hsOrRect.w * page.visualWidth;
  const hPt = hsOrRect.h * page.visualHeight;
  const ok = wPt >= MIN_TOUCH_TARGET_PT && hPt >= MIN_TOUCH_TARGET_PT;
  el.canvasDragHud.textContent = ok
    ? `${wPt.toFixed(0)} × ${hPt.toFixed(0)} pt · ✓ ≥36 pt`
    : `${wPt.toFixed(0)} × ${hPt.toFixed(0)} pt · ⚠ <36pt (Enlarge)`;
  el.canvasDragHud.style.left = `${Math.max(8, Math.min(el.canvasWrap.clientWidth - 220, pos.clientX + 14))}px`;
  el.canvasDragHud.style.top = `${Math.max(8, pos.clientY - 34)}px`;
  el.canvasDragHud.classList.remove("hidden");
}

function hideDragHud() {
  if (el.canvasDragHud) el.canvasDragHud.classList.add("hidden");
}

el.canvas.addEventListener("pointermove", (evt) => {
  if (!state.mergedPages.length) return;
  const pos = getNormalizedCanvasPos(evt);

  if (state.pointer.active) {
    if (state.pointer.kind === "draw") {
      state.pointer.currNormX = pos.x;
      state.pointer.currNormY = pos.y;
      const w = Math.abs(pos.x - state.pointer.startNormX);
      const h = Math.abs(pos.y - state.pointer.startNormY);
      updateDragHud({ w, h }, pos);
      renderCanvas();
      return;
    }
    if (state.pointer.kind === "move" && state.selectedHotspotId) {
      const target = state.hotspots.find((h) => h.id === state.selectedHotspotId);
      if (target) {
        const nextX = Math.max(0, Math.min(1 - target.w, pos.x - state.pointer.dragOffsetX));
        const nextY = Math.max(0, Math.min(1 - target.h, pos.y - state.pointer.dragOffsetY));
        if (Math.abs(nextX - target.x) > 0.0005 || Math.abs(nextY - target.y) > 0.0005) {
          state.pointer.moved = true;
        }
        target.x = nextX;
        target.y = nextY;
        el.canvas.style.cursor = "grabbing";
        updateDragHud(target, pos);
        renderCanvas();
      }
      return;
    }
    if (state.pointer.kind === "resize" && state.selectedHotspotId) {
      const target = state.hotspots.find((h) => h.id === state.selectedHotspotId);
      const orig = state.pointer.origRect;
      if (target && orig) {
        const minSize = 0.018;
        let x1 = orig.x;
        let y1 = orig.y;
        let x2 = orig.x + orig.w;
        let y2 = orig.y + orig.h;
        const handle = state.pointer.handle;

        if (handle.includes("w")) x1 = Math.max(0, Math.min(x2 - minSize, pos.x));
        if (handle.includes("e")) x2 = Math.min(1, Math.max(x1 + minSize, pos.x));
        if (handle.includes("n")) y1 = Math.max(0, Math.min(y2 - minSize, pos.y));
        if (handle.includes("s")) y2 = Math.min(1, Math.max(y1 + minSize, pos.y));

        target.x = x1;
        target.y = y1;
        target.w = x2 - x1;
        target.h = y2 - y1;
        state.pointer.moved = true;
        updateDragHud(target, pos);
        refreshInspector();
        renderCanvas();
      }
      return;
    }
  }

  // Hover handle test first in editor mode
  const handleHit = hitTestResizeHandle(pos);
  if (handleHit) {
    el.canvas.style.cursor = handleHit.cursor;
    el.canvasTooltip.textContent = `Drag corner to resize "${handleHit.hotspot.label}"`;
    el.canvasTooltip.style.left = `${Math.max(8, Math.min(el.canvasWrap.clientWidth - 210, pos.clientX + 12))}px`;
    el.canvasTooltip.style.top = `${Math.max(8, pos.clientY - 30)}px`;
    el.canvasTooltip.classList.remove("hidden");
    return;
  }

  const hit = hitTestCanvas(pos.x, pos.y);
  const nextHoverId = hit && hit.kind === "hotspot" ? hit.item.id : null;
  if (nextHoverId !== state.hoveredHotspotId) {
    state.hoveredHotspotId = nextHoverId;
    renderCanvas();
  }

  if (hit) {
    el.canvas.style.cursor = state.mode === "simulator" || hit.kind === "existing" ? "pointer" : "grab";
    if (hit.kind === "hotspot") {
      const page = state.mergedPages[state.currentPage - 1];
      const wPt = (hit.item.w * page.visualWidth).toFixed(0);
      const hPt = (hit.item.h * page.visualHeight).toFixed(0);
      const safe = Number(wPt) >= MIN_TOUCH_TARGET_PT && Number(hPt) >= MIN_TOUCH_TARGET_PT;
      const destination = hit.item.targetPage == null ? "Set a target" : "Page " + hit.item.targetPage;
      el.canvasTooltip.textContent = `${hit.item.label} → ${destination} · ${wPt}×${hPt}pt ${safe ? "✓ ≥36pt" : "⚠ <36pt"}`;
    } else if (hit.item.isBroken) {
      el.canvasTooltip.textContent = "Link " + (hit.item.originalIndex + 1) + " · " + hit.item.brokenReason;
    } else {
      el.canvasTooltip.textContent = "Link " + (hit.item.originalIndex + 1) + " · " + originalLabel(hit.item) +
        (state.mode === "editor" ? " · Click to edit" : "");
    }
    el.canvasTooltip.style.left = `${Math.max(8, Math.min(el.canvasWrap.clientWidth - 235, pos.clientX + 12))}px`;
    el.canvasTooltip.style.top = `${Math.max(8, pos.clientY - 30)}px`;
    el.canvasTooltip.classList.remove("hidden");
  } else {
    el.canvas.style.cursor = state.drawMode && state.mode === "editor" ? "crosshair" : "default";
    el.canvasTooltip.classList.add("hidden");
  }
});

el.canvas.addEventListener("pointerleave", () => {
  el.canvasTooltip.classList.add("hidden");
  if (state.hoveredHotspotId !== null) {
    state.hoveredHotspotId = null;
    renderCanvas();
  }
});

el.canvas.addEventListener("pointerdown", (evt) => {
  if (!state.mergedPages.length || evt.button !== 0 || !evt.isPrimary) return;
  el.canvasTooltip.classList.add("hidden");
  const pos = getNormalizedCanvasPos(evt);

  // Editor Mode: Check corner resize handles first
  const handleHit = hitTestResizeHandle(pos);
  if (handleHit) {
    const actual = state.hotspots.find((h) => h.id === handleHit.hotspot.id);
    if (actual) {
      state.pointer = {
        active: true,
        kind: "resize",
        handle: handleHit.handle,
        startNormX: pos.x,
        startNormY: pos.y,
        currNormX: pos.x,
        currNormY: pos.y,
        dragOffsetX: 0,
        dragOffsetY: 0,
        origRect: { x: actual.x, y: actual.y, w: actual.w, h: actual.h },
        preDragSnapshot: createHistorySnapshot(`Resize ${actual.label}`),
        moved: false,
      };
      el.canvas.setPointerCapture(evt.pointerId);
      el.canvasTooltip.classList.add("hidden");
      updateDragHud(actual, pos);
      return;
    }
  }

  const hit = hitTestCanvas(pos.x, pos.y);

  // Simulator Mode: Click executes live GoodNotes navigation!
  if (state.mode === "simulator") {
    if (!hit) return;
    if (hit.kind === "hotspot") {
      const target = hit.item.targetPage;
      if (!canVisitPage(target)) return;
      const fromPage = state.currentPage;
      state.simHistory.push(fromPage);
      state.simClicks++;
      state.currentPage = target;
      state.selectedHotspotId = hit.item.id;
      state.flashRect = { x: hit.item.x, y: hit.item.y, w: hit.item.w, h: hit.item.h };
      setTimeout(() => {
        state.flashRect = null;
        renderCanvas();
      }, 300);
      el.simBreadcrumb.textContent = `Page ${fromPage} → [${hit.item.label}] → Page ${target}`;
      el.simClickCounter.textContent = `${state.simClicks} tap${state.simClicks === 1 ? "" : "s"} tested`;
      el.btnSimBack.disabled = state.simHistory.length === 0;
      refreshPageSelect();
      refreshInspector();
      renderCanvas();
    } else if (hit.kind === "existing") {
      if (hit.item.isBroken) {
        showToast(`Broken Link Blocked: ${hit.item.brokenReason}`, 4000);
      } else if (typeof hit.item.targetPageIndex === "number") {
        const target = hit.item.targetPageIndex + 1;
        if (!canVisitPage(target)) return;
        const fromPage = state.currentPage;
        state.simHistory.push(fromPage);
        state.simClicks++;
        state.currentPage = target;
        el.simBreadcrumb.textContent = `Page ${fromPage} → [Existing Link] → Page ${target}`;
        el.simClickCounter.textContent = `${state.simClicks} tap${state.simClicks === 1 ? "" : "s"} tested`;
        el.btnSimBack.disabled = state.simHistory.length === 0;
        refreshPageSelect();
        renderCanvas();
      }
    }
    return;
  }

  // Editor Mode: Select/Move existing link or Draw new box
  if (hit?.kind === "existing" && !state.drawMode) {
    evt.preventDefault();
    openOriginal(hit.item.originalIndex);
    return;
  }
  if (hit && hit.kind === "hotspot" && !state.drawMode) {
    const actual = state.hotspots.find((h) => h.id === hit.item.id);
    if (actual) {
      state.selectedHotspotId = actual.id;
      state.pointer = {
        active: true,
        kind: "move",
        handle: null,
        startNormX: pos.x,
        startNormY: pos.y,
        currNormX: pos.x,
        currNormY: pos.y,
        dragOffsetX: pos.x - actual.x,
        dragOffsetY: pos.y - actual.y,
        origRect: { x: actual.x, y: actual.y, w: actual.w, h: actual.h },
        preDragSnapshot: createHistorySnapshot(`Move ${actual.label}`),
        moved: false,
      };
      el.canvas.setPointerCapture(evt.pointerId);
      el.canvasTooltip.classList.add("hidden");
      if (el.inspectorDrawer) el.inspectorDrawer.open = true;
      refreshInspector();
      renderCanvas();
    }
    return;
  }

  // Start drawing a custom link box
  state.pointer = {
    active: true,
    kind: "draw",
    handle: null,
    startNormX: pos.x,
    startNormY: pos.y,
    currNormX: pos.x,
    currNormY: pos.y,
    dragOffsetX: 0,
    dragOffsetY: 0,
    origRect: null,
    preDragSnapshot: createHistorySnapshot("Draw Custom Link"),
    moved: false,
  };
  el.canvas.setPointerCapture(evt.pointerId);
});

el.canvas.addEventListener("pointerup", (evt) => {
  if (!state.pointer.active) return;
  const { kind, startNormX, startNormY, currNormX, currNormY, preDragSnapshot, moved } = state.pointer;
  state.pointer.active = false;
  state.pointer.kind = null;
  state.pointer.handle = null;
  state.pointer.origRect = null;
  state.pointer.preDragSnapshot = null;
  state.pointer.moved = false;
  hideDragHud();
  if (el.canvas.hasPointerCapture(evt.pointerId)) {
    el.canvas.releasePointerCapture(evt.pointerId);
  }

  if (kind === "draw") {
    const w = Math.abs(currNormX - startNormX);
    const h = Math.abs(currNormY - startNormY);
    if (w >= 0.015 && h >= 0.015) {
      if (preDragSnapshot) pushUndoSnapshot("Draw Custom Link", preDragSnapshot);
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
      if (el.inspectorDrawer) el.inspectorDrawer.open = true;
      refreshAllViews();
      showToast(`Created custom tap area on Page ${state.currentPage} → Page ${nextTarget}`);
    } else {
      state.selectedHotspotId = null;
      refreshInspector();
      renderCanvas();
    }
  } else if (kind === "move" || kind === "resize") {
    if (moved && preDragSnapshot) {
      pushUndoSnapshot(preDragSnapshot.label, preDragSnapshot);
    }
    refreshInspector();
    refreshAuditAndStats();
    renderCanvas();
  }
});

// ============================================================================
// UI View Refreshes & Visual Tap-Target Safety Meter
// ============================================================================

function refreshFileList() {
  el.badgePageCount.textContent = `${state.mergedPages.length} page${state.mergedPages.length === 1 ? "" : "s"}`;
  const hint = document.getElementById("add-files-hint");
  hint.textContent = state.sources.length > 1 ? "Select a file to preview it. Use the arrows to change the order."
    : location.hash === "#auditor" || location.hash === "#audit"
      ? "Choose a PDF to check page destinations, small targets and overlaps on this device."
      : "Choose one file or merge multiple exports in order.";
  if (!state.sources.length) {
    el.fileList.innerHTML = '<li class="empty-state">No PDFs added yet.</li>';
    return;
  }

  el.fileList.innerHTML = "";
  let nextPage = 1;
  state.sources.forEach((src, idx) => {
    const li = document.createElement("li");
    li.className = "file-item";
    // Keep an upload number for duplicate filenames. The separate page
    // interval reflects the current order of the exported document.
    src.fileNumber ??= state.nextFileNumber++;
    const first = nextPage;
    nextPage += src.parsed.pages.length;
    const last = nextPage - 1;
    const range = first === last ? "Page " + first : "Pages " + first + "–" + last;
    const file = "File " + src.fileNumber;
    const meta = document.createElement("button");
    meta.type = "button";
    meta.className = "file-item-meta";
    meta.setAttribute("aria-label", "Show " + file + " · " + src.name + " · " + range);
    meta.addEventListener("click", () => {
      state.currentPage = first;
      state.selectedHotspotId = null;
      state.located = null;
      setMode("editor");
      refreshPageSelect();
      refreshInspector();
      document.querySelector(".workspace-toolbar").scrollIntoView({block:"start"});
    });
    const nameDiv = document.createElement("span");
    nameDiv.className = "file-item-name";
    nameDiv.textContent = file + " · " + src.name;
    nameDiv.title = src.name;
    const subDiv = document.createElement("span");
    subDiv.className = "file-item-sub";
    subDiv.textContent = range + " · " + formatBytes(src.bytes.length);
    meta.append(nameDiv, subDiv);

    const actions = document.createElement("div");
    actions.className = "file-item-actions";

    const move = next => {
      pushUndoSnapshot("Move PDF");
      [state.sources[next], state.sources[idx]] = [state.sources[idx], state.sources[next]];
      rebuildMergedPages({moveRules:true});
      showToast("PDF moved. Your links follow their pages. Undo to move it back.");
    };
    const btnUp = document.createElement("button");
    btnUp.type = "button";
    btnUp.className = "icon-btn";
    btnUp.textContent = "↑";
    btnUp.title = "Move earlier in merge order";
    btnUp.disabled = idx === 0;
    btnUp.addEventListener("click", () => move(idx - 1));

    const btnDown = document.createElement("button");
    btnDown.type = "button";
    btnDown.className = "icon-btn";
    btnDown.textContent = "↓";
    btnDown.title = "Move later in merge order";
    btnDown.disabled = idx === state.sources.length - 1;
    btnDown.addEventListener("click", () => move(idx + 1));

    const btnDel = document.createElement("button");
    btnDel.type = "button";
    btnDel.className = "icon-btn";
    btnDel.textContent = "✕";
    btnDel.title = "Remove PDF";
    btnDel.addEventListener("click", () => {
      forgetPreview();
      state.sources.splice(idx, 1);
      clearHistory();
      rebuildMergedPages({moveRules:true});
      if (state.hotspots.some(h => h.targetPage == null)) {
        showToast("A destination was removed. Use Link Audit to choose a new page before exporting.", 6000);
      }
      if (!state.sources.length) setMode("editor");
    });

    for (const btn of [btnUp, btnDown, btnDel]) btn.setAttribute("aria-label",btn.title + " · " + file);
    actions.append(btnUp, btnDown, btnDel);
    li.append(meta, actions);
    el.fileList.appendChild(li);
  });
}

function refreshPageSelect() {
  el.selectPage.innerHTML = "";
  const file = state.mergedPages[state.currentPage - 1]?.sourceIdx;
  el.fileList.querySelectorAll(".file-item-meta").forEach((item,idx) => {
    item.setAttribute("aria-current",String(idx === file));
  });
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

function showScope(hs) {
  const field = el.inpScope;
  field.querySelector('option[value="mapped"]')?.remove();
  let custom = "";
  if (hs.scope === "single" && hs.sourcePage !== state.currentPage) {
    custom = "Page " + hs.sourcePage;
  } else if (hs.scope === "range" && (hs.pageRanges || hs.pageRange?.[0] !== 2 ||
             hs.pageRange?.[1] !== state.mergedPages.length)) {
    const ranges = hs.pageRanges || [hs.pageRange];
    custom = "Pages " + ranges.map(([a,b]) => a === b ? String(a) : a + "–" + b).join(", ");
  }
  if (custom) {
    const option = new Option(custom.length > 23 ? "Selected pages" : custom, "mapped");
    option.disabled = true;
    field.add(option);
  }
  field.value = custom ? "mapped" : hs.scope || "all";
  field.title = custom;
}

function refreshInspector() {
  const hs = state.hotspots.find((h) => h.id === state.selectedHotspotId);
  if (!hs || !state.mergedPages.length) {
    el.inspectorTargetPill.textContent = "Click a tab to edit";
    el.inspectorTargetPill.classList.remove("is-selected");
    el.inspectorEmpty.classList.remove("hidden");
    el.inspectorForm.classList.add("hidden");
    if (!state.mergedPages.length && el.inspectorDrawer) {
      el.inspectorDrawer.open = false;
    }
    return;
  }

  el.inspectorEmpty.classList.add("hidden");
  el.inspectorForm.classList.remove("hidden");
  el.inspectorTargetPill.textContent = hs.label + (hs.targetPage == null ? " · Set target" : " → P." + hs.targetPage);
  el.inspectorTargetPill.classList.add("is-selected");
  if (el.inpLabel !== document.activeElement) el.inpLabel.value = hs.label;
  el.inpTarget.max = String(state.mergedPages.length);
  if (el.inpTarget !== document.activeElement) el.inpTarget.value = hs.targetPage ?? "";
  el.inpTarget.placeholder = hs.targetPage == null ? "Choose" : "";
  showScope(hs);
  const missing = !Number.isInteger(hs.targetPage) || hs.targetPage < 1 || hs.targetPage > state.mergedPages.length;
  el.inpTarget.setAttribute("aria-invalid",String(missing));
  el.btnJumpTarget.disabled = missing;

  const page = state.mergedPages[state.currentPage - 1];
  const wPt = hs.w * page.visualWidth;
  const hPt = hs.h * page.visualHeight;
  const ok = wPt >= MIN_TOUCH_TARGET_PT && hPt >= MIN_TOUCH_TARGET_PT;
  el.inpPtReadout.innerHTML = missing
    ? '<strong class="warn-text">Choose a target page from 1 to ' + state.mergedPages.length + '.</strong>'
    : ok
    ? `Size: ${wPt.toFixed(1)} × ${hPt.toFixed(1)} pt · <strong class="ok-text">Meets the 36 pt guideline</strong>`
    : `Size: ${wPt.toFixed(1)} × ${hPt.toFixed(1)} pt · <strong class="warn-text">Below 36pt iPad minimum!</strong>`;

  if (el.btnApplyAllPages) {
    const totalPages = state.mergedPages.length;
    el.btnApplyAllPages.textContent =
      hs.scope === "all"
        ? "Applies to all " + countLabel(totalPages, "page")
        : "Apply to all " + countLabel(totalPages, "page");
    el.btnApplyAllPages.disabled = hs.scope === "all";
  }
}

function updateSafetyMeter(report) {
  if (!el.safetyMeterPct || !el.safetyMeterFill || !el.safetyMeterDetail) return;

  if (!report || report.totalLinks === 0) {
    el.safetyMeterPct.textContent = "—";
    el.safetyMeterPct.className = "safety-meter-pct";
    el.safetyMeterFill.style.width = "0%";
    el.safetyMeterFill.className = "safety-meter-fill";
    el.safetyMeterBar?.setAttribute("aria-valuenow", "0");
    el.safetyMeterDetail.textContent = "Load a planner to audit Apple Pencil & finger tap zones.";
    if (el.ipadTouchBadge) {
      el.ipadTouchBadge.textContent = "36 pt guideline";
      el.ipadTouchBadge.classList.remove("is-warn");
    }
    return;
  }

  const total = report.totalLinks;
  const small = report.smallTouchTargets.length;
  const safe = Math.max(0, total - small);
  const pct = Math.round((safe / total) * 100);

  el.safetyMeterPct.textContent = `${pct}% ≥36 pt`;
  el.safetyMeterFill.style.width = `${pct}%`;
  el.safetyMeterBar?.setAttribute("aria-valuenow", String(pct));

  const levelClass = pct === 100 ? "" : pct >= 80 ? "is-warn" : "is-bad";
  el.safetyMeterPct.className = `safety-meter-pct ${levelClass}`.trim();
  el.safetyMeterFill.className = `safety-meter-fill ${levelClass}`.trim();

  if (small === 0) {
    el.safetyMeterDetail.textContent = total === 1 ? "This link meets the 36 pt guideline." : `${safe.toLocaleString("en-US")} / ${total.toLocaleString("en-US")} links meet our 36 pt size guideline.`;
  } else {
    el.safetyMeterDetail.textContent = countLabel(small, "target") + " below 36 pt. Check the tap area on your device.";
  }

  if (el.ipadTouchBadge) {
    if (small === 0) {
      el.ipadTouchBadge.textContent = `✓ ≥ 36 pt (${safe})`;
      el.ipadTouchBadge.classList.remove("is-warn");
    } else {
      el.ipadTouchBadge.textContent = `⚠ ${small} Target${small === 1 ? "" : "s"} < 36pt`;
      el.ipadTouchBadge.classList.add("is-warn");
    }
  }
}

// Link edits are scoped to this project. The parser's original annotation is
// the key, so identical file names and reordered sources cannot collide.
const repair = {
  panel: document.getElementById("link-editor"),
  count: document.getElementById("edit-count"),
  page: document.getElementById("edit-page"),
  link: document.getElementById("edit-link"),
  dest: document.getElementById("edit-destination"),
  status: document.getElementById("edit-status"),
  scope: document.getElementById("audit-scope"),
  log: document.getElementById("edit-log"),
  apply: document.getElementById("edit-apply"),
  remove: document.getElementById("edit-remove"),
  restore: document.getElementById("edit-restore"),
};

function updateFeedback(text = "", issue = false) {
  repair.status.textContent = text;
  repair.status.classList.toggle("issue", issue);
}

// An original annotation keeps its number even when a sibling is removed.
// This lets the user locate the exact rectangle in an overlapping pair.
function inspectOriginal(number, index, mode = "editor") {
  const page = state.mergedPages[number - 1];
  const link = page?.originalLinks[index];
  if (!link || link.removed || el.optStripLinks.checked) return;
  state.currentPage = number;
  state.selectedHotspotId = null;
  state.located = link;
  refreshPageSelect();
  refreshInspector();
  setMode(mode);
  document.getElementById("located-link").scrollIntoView({block:"start"});
  document.getElementById("located-edit").focus({preventScroll:true});
}

function openOriginal(index) {
  el.auditIncludeExisting.checked = true;
  setMode("auditor");
  editOriginal(state.currentPage, index);
}

const tutorial = document.getElementById("repair-tutorial");
const tutorialAction = document.getElementById("tutorial-action");
const tutorialText = document.getElementById("tutorial-text");
function repairLesson(visible) {
  tutorial.hidden = state.demo !== "audit" || !visible;
  if (tutorial.hidden) return;
  const example = state.mergedPages[0]?.originalLinks[1];
  if (!example) {tutorial.hidden = true;return;}
  const ready = example.targetPageIndex === 3 && !example.removed;
  tutorialAction.textContent = ready ? "Test Notes" : "Try link 2";
  tutorialText.textContent = ready
    ? "Notes now points to page 4. Tap the outlined box in the preview to check it."
    : "The Notes button on page 1 should open page 4. Choose link 2, enter 4 and select Set destination.";
}
tutorialAction.addEventListener("click", () => {
  const link = state.mergedPages[0]?.originalLinks[1];
  if (link?.targetPageIndex === 3 && !link.removed) inspectOriginal(1,1,"simulator");
  else {
    editOriginal(1,1);
    repair.dest.focus({preventScroll:true});
  }
});
document.getElementById("located-edit").addEventListener("click", () => {
  if (state.located) openOriginal(state.located.originalIndex);
});
document.getElementById("edit-locate").addEventListener("click", () => {
  inspectOriginal(repair.page.valueAsNumber, repair.link.selectedIndex);
});


function originalLabel(link) {
  if (link.removed) return "Removed";
  if (link.isBroken) return "Missing destination";
  if (Number.isInteger(link.targetPageIndex)) return "Page " + (link.targetPageIndex + 1);
  return link.kind === "uri" ? "External link" : "Reader action";
}

function chooseOriginal() {
  const page = state.mergedPages[repair.page.valueAsNumber - 1];
  const link = page?.originalLinks[repair.link.selectedIndex];
  repair.dest.value = link && !link.removed && Number.isInteger(link.targetPageIndex) ? String(link.targetPageIndex + 1) : "";
  repair.dest.removeAttribute("aria-invalid");
  repair.apply.disabled = repair.dest.disabled = !link;
  document.getElementById("edit-locate").disabled = !link || link.removed;
  repair.remove.disabled = !link || link.removed;
  repair.restore.disabled = !link || !(link.removed || link.retargeted);
  if (!page) updateFeedback("Choose a page from 1 to " + state.mergedPages.length + ".", true);
  else if (!link) updateFeedback("This page has no original links. Choose another page.");
  else if (link.removed) updateFeedback("This link will be left out. Set a destination to add it back or restore the original.");
  else if (link.isBroken) updateFeedback("Choose a new destination or remove this link from the copy.", true);
  else if (link.kind !== "internal") updateFeedback("Setting a page will replace the original " + originalLabel(link).toLowerCase() + ".");
  else updateFeedback();
}

function listOriginals(index = 0) {
  const page = state.mergedPages[repair.page.valueAsNumber - 1];
  const links = page?.originalLinks || [];
  repair.page.setAttribute("aria-invalid", String(!page));
  repair.link.replaceChildren();
  for (const link of links) {
    const option = new Option((link.originalIndex + 1) + " · " + originalLabel(link), String(link.originalIndex));
    repair.link.appendChild(option);
  }
  repair.link.disabled = !links.length;
  if (links.length) repair.link.selectedIndex = links[index] ? index : 0;
  chooseOriginal();
}

function editOriginal(pageNumber, index) {
  repair.panel.open = true;
  repair.page.value = String(pageNumber);
  listOriginals(index);
  repair.panel.scrollIntoView({block:"nearest"});
  repair.link.focus({preventScroll:true});
}

function renderRepairs() {
  const hasLinks = state.mergedPages.some(page => page.originalLinks.length);
  const strip = el.optStripLinks.checked;
  const show = hasLinks && !strip && el.auditIncludeExisting.checked;
  repairLesson(show);
  repair.panel.classList.toggle("hidden", !show);
  repair.scope.classList.toggle("hidden", !hasLinks || show);
  repair.scope.textContent = strip
    ? "Export is set to remove all original links, including repairs. Turn that option off to keep or edit them."
    : "Only new studio links are checked. Enable original links above to see and edit them.";
  el.auditIncludeExisting.disabled = strip;
  if (!show) return;
  const total = String(state.mergedPages.length);
  repair.page.max = repair.dest.max = total;
  if (!repair.panel.open || !state.mergedPages[repair.page.valueAsNumber - 1]) {
    const current = state.mergedPages[state.currentPage - 1];
    repair.page.value = String(current?.originalLinks.length ? state.currentPage :
      state.mergedPages.find(p => p.originalLinks.length).globalPageNumber);
  }
  listOriginals(repair.link.selectedIndex);
  repair.log.replaceChildren();
  let changes = 0;
  for (const page of state.mergedPages) {
    for (const link of page.originalLinks) {
      if (!link.removed && !link.retargeted) continue;
      changes++;
      const row = document.createElement("button");
      row.type = "button";
      row.className = "btn btn-outline btn-sm";
      row.textContent = `Page ${page.globalPageNumber} · link ${link.originalIndex + 1} → ${originalLabel(link)}`;
      row.addEventListener("click", () => editOriginal(page.globalPageNumber, link.originalIndex));
      repair.log.appendChild(row);
    }
  }
  repair.count.textContent = changes ? " · " + changes + (changes === 1 ? " edit" : " edits") : "";
}

function changeOriginal(action) {
  const page = state.mergedPages[repair.page.valueAsNumber - 1];
  const index = repair.link.selectedIndex;
  const link = page?.originalLinks[index];
  if (!link || el.optStripLinks.checked || !el.auditIncludeExisting.checked) return;
  const src = state.sources[page.sourceIdx];
  const raw = src.parsed.pages[page.sourcePageIndex].existingLinks[index];
  const next = state.mergedPages[repair.dest.valueAsNumber - 1];
  if (action === "apply" && (!next || !repair.dest.validity.valid)) {
    repair.dest.setAttribute("aria-invalid","true");
    repair.dest.focus();
    updateFeedback("Enter a page number from 1 to " + state.mergedPages.length + ".", true);
    return;
  }
  pushUndoSnapshot(action === "remove" ? "Remove original link" : action === "restore" ? "Restore original link" : "Change link destination");
  if (action === "restore") src.linkEdits.delete(raw);
  else if (action === "remove") src.linkEdits.set(raw, null);
  else src.linkEdits.set(raw, {sourceId:state.sources[next.sourceIdx].id, pageIndex:next.sourcePageIndex});
  el.exportFeedback.textContent = "";
  rebuildMergedPages();
  const result = action === "remove" ? "removed from the copy" : action === "restore" ? "restored" :
    "now goes to page " + next.globalPageNumber;
  updateFeedback("Link " + (index + 1) + " on page " + page.globalPageNumber + " " + result + ".");
}

repair.link.addEventListener("change", chooseOriginal);
repair.page.addEventListener("input", () => listOriginals());
repair.dest.addEventListener("input", () => {
  repair.dest.removeAttribute("aria-invalid");
  updateFeedback();
});
repair.dest.addEventListener("keydown", event => {
  if (event.key === "Enter") { event.preventDefault(); changeOriginal("apply"); }
});
for (const name of ["apply","remove","restore"]) {
  repair[name].addEventListener("click",() => changeOriginal(name));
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

  renderRepairs();
  if (!totalPages) {
    state.lastAudit = null;
    el.auditScoreNum.textContent = "–";
    el.auditScoreNum.className = "audit-score-num";
    for (const kpi of [el.auditKpiLinks, el.auditKpiBroken, el.auditKpiSmall, el.auditKpiGeo]) kpi.textContent = "0";
    el.auditIssuesList.textContent = "Open a PDF or try the broken-link example to check the destinations.";
    el.badgeAuditPill.textContent = "";
    el.badgeAuditPill.className = "mini-pill hidden";
    updateSafetyMeter(null);
    syncStudioActiveChrome();
    return;
  }

  const report = auditDocument(state.mergedPages, state.hotspots, {
    includeExisting: el.auditIncludeExisting.checked && !el.optStripLinks.checked,
  });
  state.lastAudit = report;

  updateSafetyMeter(report);
  syncStudioActiveChrome();

  el.badgeAuditPill.textContent = report.totalLinks ? `${report.healthScore}` : "–";
  el.badgeAuditPill.className = `mini-pill ${report.brokenLinks.length > 0 ? "is-bad" : !report.totalLinks ? "" : report.passed ? "is-good" : "is-warn"}`;

  // Update Auditor Panel UI
  el.auditScoreNum.textContent = report.totalLinks ? `${report.healthScore}/100` : "–";
  el.auditScoreNum.className = `audit-score-num ${
    report.healthScore < 70 ? "is-bad" : !report.passed ? "is-warn" : ""
  }`;
  el.auditKpiLinks.textContent = String(report.totalLinks);
  el.auditKpiBroken.textContent = String(report.brokenLinks.length);
  el.auditKpiSmall.textContent = String(report.smallTouchTargets.length);
  el.auditKpiGeo.textContent = String(report.geometryNotes.length);

  el.auditIssuesList.innerHTML = "";

  const appendRow = (severity, title, desc, jumpPage, indices = [], hotspotId = null) => {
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
      const controls = document.createElement("div");
      controls.className = "audit-row-actions";
      if (hotspotId != null) {
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn btn-secondary btn-sm";
        edit.textContent = "Set target";
        edit.setAttribute("aria-label", "Set target for " + title);
        edit.addEventListener("click", () => {
          state.currentPage = jumpPage;
          state.selectedHotspotId = hotspotId;
          el.inspectorDrawer.open = true;
          setMode("editor");
          refreshPageSelect();
          refreshInspector();
          el.inpTarget.focus({preventScroll:true});
          el.inspectorDrawer.scrollIntoView({block:"center",behavior:"instant"});
        });
        controls.appendChild(edit);
      }
      for (const idx of indices.filter(Number.isInteger)) {
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn btn-secondary btn-sm";
        edit.textContent = "Edit link " + (idx + 1);
        edit.setAttribute("aria-label", edit.textContent + " on page " + jumpPage);
        edit.addEventListener("click", () => editOriginal(jumpPage, idx));
        controls.appendChild(edit);
      }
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
      controls.appendChild(btn);
      row.appendChild(controls);
    }
    el.auditIssuesList.appendChild(row);
  };

  // A single missing master target can affect hundreds of pages. Count
  // every instance, but offer one repair button for the shared rule.
  const counts = new Map();
  for (const b of report.brokenLinks) {
    if (b.hotspotId != null) counts.set(b.hotspotId,(counts.get(b.hotspotId) || 0) + 1);
  }
  for (const b of report.brokenLinks) {
    if (b.hotspotId != null && !counts.has(b.hotspotId)) continue;
    const count = counts.get(b.hotspotId);
    counts.delete(b.hotspotId);
    const title = count > 1 ? b.label + " · " + count + " pages" : `Broken Link on Page ${b.pageNumber} (${b.label})`;
    appendRow("is-error", title, b.reason, b.pageNumber, [b.originalIndex], b.hotspotId);
  }
  for (const s of report.smallTouchTargets) {
    appendRow("is-warn", `Small iPad Touch Target on Page ${s.pageNumber} (${s.label})`, s.reason, s.pageNumber, [s.originalIndex]);
  }
  for (const o of report.overlappingLinks) {
    appendRow("is-warn", `Overlapping Tap Areas on Page ${o.pageNumber}`, o.reason, o.pageNumber, o.originalIndices);
  }
  if (report.overlapLimitReached) appendRow("is-info", "Showing the first 150 overlaps", "Review these pairs and check again for additional overlaps.");
  for (const g of report.geometryNotes) {
    appendRow("is-info", `Page ${g.pageNumber} orientation`, g.message, g.pageNumber);
  }

  if (
    report.brokenLinks.length === 0 &&
    report.smallTouchTargets.length === 0 &&
    report.overlappingLinks.length === 0
  ) {
    appendRow(
      "is-ok",
      report.totalLinks ? "No issues found in the links checked" : "No links found",
      report.totalLinks ? `Checked ${countLabel(report.totalLinks,"link")} across ${countLabel(report.totalPages,"page")}. Test a few destinations in your reader too.`
        : "Check that the original file includes links or add new ones in the editor.",
      null
    );
  }
}

function canVisitPage(page) {
  if (Number.isInteger(page) && page >= 1 && page <= state.mergedPages.length) return true;
  showToast("This destination is missing. Restore the page or edit the link first.");
  return false;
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
  refreshHistoryButtons();
  renderCanvas();
}

// ============================================================================
// Export Actions & Entitlement Enforcement
// ============================================================================

let proof;
function openProDialog(limitMessage = null, check = false) {
  if (check) {
    proof.open(state.sources, {
      hotspots:state.hotspots, stripExistingLinks:el.optStripLinks.checked,
      includeOutlines:el.optOutlines.checked
    },state.currentPage, state.demo === "merge");
  } else {
    proof.reset();
  }
  if (limitMessage) {
    el.dialogLimitBanner.textContent = limitMessage;
    el.dialogLimitBanner.classList.remove("hidden");
  } else {
    el.dialogLimitBanner.classList.add("hidden");
  }
  el.activeLicenseActions.classList.toggle("hidden", !state.license?.valid);
  if (typeof el.proDialog.showModal === "function") {
    el.proDialog.showModal();
  } else {
    el.proDialog.setAttribute("open", "");
  }
  el.proDialog.scrollTop = 0;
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
      openProDialog(null,true);
      return;
    }
  }

  try {
    const res = buildMergedLinkedPdf(state.sources, {
      hotspots: freeTestMode && state.demo === "merge" ? demoTestTabs(state.hotspots) : state.hotspots,
      stripExistingLinks: el.optStripLinks.checked,
      includeOutlines: el.optOutlines.checked,
      maxPages: freeTestMode ? FREE_LIMITS.maxPages : undefined,
      maxTabs: freeTestMode ? FREE_LIMITS.maxTabs : undefined,
      title: freeTestMode ? "TabLinkPDF 15-Page GoodNotes Test Export" : "TabLinkPDF Full Hyperlinked Planner",
    });
    const filename = freeTestMode
      ? "TabLinkPDF_Free_15p_iPad_Test.pdf"
      : "TabLinkPDF_Full_GoodNotes_Planner.pdf";

    downloadBlob(res.bytes, filename, "application/pdf");

    const outside = freeTestMode ? skippedTargets(state.mergedPages,el.optStripLinks.checked) : 0;
    const skipped = res.stats.omittedExistingLinks - outside;
    const summary = `Exported ${countLabel(res.stats.pageCount,"page")} · ${countLabel(res.stats.linkCount,"link")} (${res.stats.keptExistingLinks} original) · ${countLabel(res.stats.outlineCount,"bookmark")} · ${formatBytes(res.stats.byteLength)}` +
      (res.stats.retargetedLinks ? ` · Updated ${countLabel(res.stats.retargetedLinks,"destination")}.` : "") +
      (res.stats.strippedExistingLinks ? ` · Removed ${countLabel(res.stats.strippedExistingLinks,"original link")} by request.` : "") +
      (outside ? ` · ${countLabel(outside,"original link")} left out because the destination is beyond page 15.` : "") +
      (skipped > 0 ? ` · Skipped ${countLabel(skipped,"original link")} with a missing page, broken target or unsupported action.` : "");
    el.exportFeedback.dataset.result = "ok";
    el.exportFeedback.textContent = summary;
    showToast("PDF ready. Test the links in your reader." + (res.stats.omittedExistingLinks ? " Some original links were skipped. See the export details." : ""), 3300);
  } catch (err) {
    el.exportFeedback.dataset.result = "error";
    el.exportFeedback.textContent = `Export failed: ${err.message}`;
    showToast(`Export failed: ${err.message}`, 5000);
  }
}

// ============================================================================
// Offline WebCrypto Ed25519 License Persistence
// ============================================================================

let licenseRevision = 0;
async function applyLicenseKey(keyStr, silent = false) {
  const request = ++licenseRevision;
  const res = await verifyLicenseKey(keyStr);
  if (request !== licenseRevision) return false;
  if (res.valid) {
    state.license = res;
    try {
      if (!silent) localStorage.setItem(STORAGE_LICENSE_KEY, keyStr.trim());
    } catch {
      // ignore storage errors in private mode
    }
    const expires = res.validUntil ? new Date(res.validUntil).toLocaleString() : res.exp;
    el.licenseFeedback.textContent = res.planLabel + " is active on this device until " + expires + ".";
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
  for (const id of ["choose-empty-pdf","start-own-planner"]) {
    document.getElementById(id).addEventListener("click", () => el.fileInput.click());
  }
  // Theme toggle: Light-First Atelier Palette by default
  let savedTheme = null;
  try {
    savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
  } catch {}
  document.documentElement.dataset.theme = savedTheme === "dark" ? "dark" : "light";
  el.btnThemeToggle.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme;
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(STORAGE_THEME_KEY, next);
    } catch {}
  });

  // Compact Hero Overview Toggle
  if (el.btnToggleHero) {
    el.btnToggleHero.addEventListener("click", () => {
      document.body.classList.toggle("hero-expanded");
      syncStudioActiveChrome();
    });
  }

  // Heatmap Toggle
  if (el.btnHeatmapToggle) {
    el.btnHeatmapToggle.addEventListener("click", () => {
      state.heatmapOn = !state.heatmapOn;
      syncHeatmapToggleUi();
      renderCanvas();
    });
  }

  // Undo / Redo Toolbar Buttons + Keyboard Shortcuts (Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Ctrl+Y)
  if (el.btnUndo) el.btnUndo.addEventListener("click", performUndo);
  if (el.btnRedo) el.btnRedo.addEventListener("click", performRedo);

  document.addEventListener("keydown", (e) => {
    if (el.proDialog?.open || monthDialog.open) return;
    const tag = (e.target?.tagName || "").toUpperCase();
    const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable;
    if (inInput) return;

    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) performRedo();
      else performUndo();
    } else if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      performRedo();
    } else if ((e.key === "Delete" || e.key === "Backspace") && state.mode === "editor" && state.selectedHotspotId) {
      e.preventDefault();
      pushUndoSnapshot("Delete Selected Link");
      state.hotspots = state.hotspots.filter((h) => h.id !== state.selectedHotspotId);
      state.selectedHotspotId = null;
      refreshAllViews();
      showToast("Deleted selected tap area (Cmd/Ctrl+Z to undo).");
    }
  });

  // 1-Click Demos
  for (const link of [el.btnDemoMerge, el.btnDemoAudit, el.btnEmptyDemoMerge, el.btnEmptyDemoAudit]) {
    link.addEventListener("click", event => {
      if (state.reading) {
        event.preventDefault();
        return;
      }
      if (state.sources.length && !state.demo) {
        // A demo must never discard unsaved changes in this tab.
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        return;
      }
      link.removeAttribute("target");
      if (navigator.onLine && location.protocol.startsWith("http")) return;
      event.preventDefault();
      if (link.search === "?demo=audit") loadBrokenLinkAuditDemo();
      else load20PageMergeDemo({ autoDemo: false });
    });
  }

  // File Input & Drag-and-Drop
  el.fileInput.addEventListener("change", (e) => {
    handleUploadedFiles(e.target.files);
    e.target.value = "";
  });
  for (const zone of [el.dropzone, el.canvasEmptyOverlay]) {
    for (const type of ["dragenter", "dragover", "dragleave", "drop"]) {
      zone.addEventListener(type, event => {
        event.preventDefault();
        zone.classList.toggle("is-dragover", type === "dragenter" || type === "dragover");
        if (type === "drop") handleUploadedFiles(event.dataTransfer?.files);
      });
    }
  }

  // 1-Click Generators
  el.btnGenTabs.addEventListener("click", () => {
    if (!state.mergedPages.length) {
      showToast("Load a PDF first (or click the 1-Click 20-Page Demo).");
      return;
    }
    const count = Number(el.cfgTabCount.value) || 12;
    const edge = el.cfgTabEdge.value || "right";
    if (state.reading) return;
    const generated = generateSidebarTabsPreset({
      totalPages: state.mergedPages.length,
      count,
      edge,
      mergedPages: state.mergedPages,
    });
    if (count === 12 && generated.some(t => t.targetPage == null)) {
      showMonths(generated,false);
      return;
    }
    setSidebarTabs(generated);
  });

  el.btnGenCalendar.addEventListener("click", () => {
    if (!state.mergedPages.length) {
      showToast("Load a PDF first (or click the 1-Click 20-Page Demo).");
      return;
    }
    const sourcePage = Math.max(1, Math.min(state.mergedPages.length, Number(el.cfgCalPage.value) || 2));
    const offset = Number(el.cfgCalOffset.value) || 0;
    const firstTarget = Number(el.cfgCalTarget.value);
    const days = Number(el.cfgCalDays.value);
    const rows = Number(el.cfgCalRows.value);
    if (!Number.isInteger(firstTarget) || firstTarget < 1 || !Number.isInteger(days) || days < 1 || days > 31 ||
        !Number.isInteger(Number(el.cfgCalPage.value)) || Number(el.cfgCalPage.value) !== sourcePage) {
      showToast("Enter an existing calendar page, a first daily page and 1 to 31 days.");
      return;
    }
    if (days + offset > rows * 7) {
      showToast("These dates need another row. Choose a six-row calendar or fewer days.");
      return;
    }
    if (firstTarget + days - 1 > state.mergedPages.length) {
      showToast("This range needs page " + (firstTarget + days - 1) + ". Add pages or reduce the number of days.");
      return;
    }
    pushUndoSnapshot(`Auto-Map Calendar Page ${sourcePage}`);
    state.hotspots = state.hotspots.filter(
      (h) => !(h.group === "calendar-day" && h.sourcePage === sourcePage)
    );
    const grid = generateCalendarGridPreset({
      totalPages: state.mergedPages.length,
      sourcePage,
      startWeekdayOffset: offset,
      daysInMonth: days, rows,
      firstTargetPage: firstTarget,
    });
    // A previous month's page number can now belong to another PDF.
    // Keep the earlier grid's rule IDs unique when that position is reused.
    const used = new Set(state.hotspots.map(h => h.id));
    for (const h of grid) {
      const original = h.id;
      for (let i = 2; used.has(h.id); i++) h.id = original + "-" + i;
      used.add(h.id);
    }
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
    pushUndoSnapshot("Stamp Home Button");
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
      showToast("Drag anywhere on the PDF canvas to draw a custom clickable tap area.");
    }
  });

  el.btnClearHotspots.addEventListener("click", () => {
    if (!state.hotspots.length) return;
    pushUndoSnapshot("Clear All Links");
    state.hotspots = [];
    state.selectedHotspotId = null;
    refreshAllViews();
    showToast("Cleared all studio link rules (Cmd/Ctrl+Z to undo).");
  });

  // Colorway JSON Presets
  el.btnExportPreset.addEventListener("click", () => {
    if (!state.hotspots.length) {
      showToast("Generate or draw at least one tab or link before saving a layout template.");
      return;
    }
    const entitlement = checkExportEntitlement({ feature: "json_preset_export" }, state.license);
    if (!entitlement.allowed) {
      openProDialog(entitlement.reason);
      return;
    }
    if (state.lastAudit?.brokenLinks.some(b => b.hotspotId != null)) {
      showToast("Choose a destination for each rule in Link Audit before saving.", 4500);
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
      pushUndoSnapshot(`Import ${file.name}`);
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
    refreshInspector();
    renderCanvas();
  });

  // Auditor Controls
  el.auditIncludeExisting.addEventListener("change", refreshAuditAndStats);
  el.btnRunAudit.addEventListener("click", () => {
    refreshAuditAndStats();
    showToast("GoodNotes Broken-Link Audit refreshed.");
  });

  // Inspector Edits (with clean Undo snapshot batching)
  const captureInspectorFocus = () => {
    if (!state.history.inspectorSnapshot) {
      state.history.inspectorSnapshot = createHistorySnapshot("Edit Tab Inspector");
    }
  };
  const commitInspectorSnapshotIfPending = () => {
    if (state.history.inspectorSnapshot) {
      pushUndoSnapshot("Edit Tab Properties", state.history.inspectorSnapshot);
      state.history.inspectorSnapshot = null;
    }
  };

  const syncInspectorToState = (event) => {
    const hs = state.hotspots.find((h) => h.id === state.selectedHotspotId);
    if (!hs) return;
    commitInspectorSnapshotIfPending();
    if (event.currentTarget === el.inpLabel) hs.label = el.inpLabel.value.trim() || hs.label;
    if (event.currentTarget === el.inpTarget) {
      hs.targetPage = Number.isFinite(el.inpTarget.valueAsNumber) ? el.inpTarget.valueAsNumber : null;
    }
    if (event.currentTarget === el.inpScope) {
      hs.scope = el.inpScope.value;
      delete hs.pageRanges;
      delete hs.pageRange;
      if (hs.scope === "single") hs.sourcePage = state.currentPage;
      if (hs.scope === "range") hs.pageRange = [2, Math.max(2, state.mergedPages.length)];
    }
    el.exportFeedback.textContent = "";
    refreshInspector();
    refreshAuditAndStats();
    renderCanvas();
  };

  [el.inpLabel, el.inpTarget, el.inpScope].forEach((field) => {
    field.addEventListener("focus", captureInspectorFocus);
    field.addEventListener("blur", () => {
      state.history.inspectorSnapshot = null;
    });
  });
  el.inpLabel.addEventListener("input", syncInspectorToState);
  el.inpTarget.addEventListener("input", syncInspectorToState);
  el.inpScope.addEventListener("change", syncInspectorToState);

  // 1-Click "Apply Selected Tab to All Pages"
  if (el.btnApplyAllPages) {
    el.btnApplyAllPages.addEventListener("click", () => {
      const hs = state.hotspots.find((h) => h.id === state.selectedHotspotId);
      if (!hs || !state.mergedPages.length) return;
      const totalPages = state.mergedPages.length;
      if (hs.scope === "all") {
        showToast(`"${hs.label}" is already synced across all ${totalPages} pages!`, 2600);
        return;
      }
      pushUndoSnapshot(`Apply "${hs.label}" to All Pages`);
      hs.scope = "all";
      hs.outline = true;
      delete hs.pageRange;
      delete hs.pageRanges;
      refreshAllViews();
      showToast(`Applied "${hs.label}" across all ${totalPages} pages (${countTotalLinksToWrite()} total links)!`, 3200);
    });
  }

  el.btnJumpTarget.addEventListener("click", () => {
    const hs = state.hotspots.find((h) => h.id === state.selectedHotspotId);
    if (hs) {
      if (!canVisitPage(hs.targetPage)) return;
      state.currentPage = hs.targetPage;
      refreshPageSelect();
      refreshInspector();
      renderCanvas();
    }
  });

  el.btnDeleteHotspot.addEventListener("click", () => {
    if (!state.selectedHotspotId) return;
    pushUndoSnapshot("Delete Selected Link");
    state.hotspots = state.hotspots.filter((h) => h.id !== state.selectedHotspotId);
    state.selectedHotspotId = null;
    refreshAllViews();
    showToast("Deleted selected tap area (Cmd/Ctrl+Z to undo).");
  });

  // Export Buttons & Options
  el.optStripLinks.addEventListener("change", () => { refreshAuditAndStats(); renderCanvas(); });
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

  for (const button of el.checkoutButtons) {
    const direct = button.dataset.plan === "shop_pro" ? GUMROAD_PRO_URL : GUMROAD_PASS_URL;
    button.href = location.hostname === "tablinkpdf.com" ? new URL(direct).pathname.replace("/l/", "/go/") : direct;
  }

  proof = proofDialog(el.proDialog,downloadBlob,() => el.fileInput.click(),() => {
    setMode("editor");
    el.canvas.scrollIntoView({block:"center"});
  });

  // Preserve the unsaved planner if activation happens in a different
  // same-origin tab. Verify the signed key locally in this tab as well.
  window.addEventListener("storage",async event => {
    if (event.key !== STORAGE_LICENSE_KEY && event.key !== null) return;
    let saved;
    try {
      if (event.storageArea !== localStorage) return;
      saved = localStorage.getItem(STORAGE_LICENSE_KEY);
    } catch { return; }
    if (!saved) {
      licenseRevision++;
      state.license = null;
      el.activeLicenseActions.classList.add("hidden");
      el.licenseFeedback.textContent = "";
      refreshAuditAndStats();
      return;
    }
    if (await applyLicenseKey(saved,true)) {
      if (el.proDialog.open) el.proDialog.close();
      showToast("Pass activated in another tab. You can export this PDF now.", 5400);
    }
  });

  el.licenseForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = await applyLicenseKey(el.inputLicenseKey.value, false);
    if (ok) {
      el.inputLicenseKey.value = "";
    }
  });

  el.btnRemoveLicense.addEventListener("click", () => {
    licenseRevision++;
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

  const params = new URLSearchParams(window.location.search);
  const demoParam = params.get("demo");

  // The standalone editor omits this branch and the two public classroom files.
  WEB_LESSON: if (!demoParam && params.get("lesson") === "july" && !state.sources.length &&
      !state.reading && !/^#(?:files|audit|auditor)$/i.test(location.hash)) {
    const note = document.getElementById("lesson-status");
    const opening = sourceSequence;
    const interrupted = () => state.reading || sourceSequence !== opening || state.sources.length ||
      el.proDialog.open || /^#(?:files|audit|auditor)$/i.test(location.hash);
    note.hidden = false;
    note.textContent = "Opening the two practice PDFs and checking their links…";
    try {
      const {inputs} = await import("./lesson-inputs.js");
      // An import can take a moment. Never replace a project or interrupt
      // a file selection, another demo or a dialog opened in the meantime.
      if (interrupted()) {
        note.hidden = true;
      } else {
        const sources = inputs.map(item => ({
          ...readPdfSource(item.filename, decodeSampleBytes(item)), workshop:true
        }));
        const pages = composePdfPages(sources);
        const tabs = generateSidebarTabsPreset({totalPages:pages.length, count:12, edge:"right", mergedPages:pages});
        if (pages.length !== 385 || tabs[0]?.targetPage !== 3 || tabs[6]?.targetPage !== 190) {
          throw Error("Unexpected practice files");
        }
        resetProject("merge");
        state.sources = sources;
        state.mergedPages = pages;
        state.hotspots = tabs;
        state.currentPage = 3;
        state.selectedHotspotId = tabs[6].id;
        el.cfgCalDays.value = "31";
        el.cfgTabCount.value = "12";
        el.cfgTabEdge.value = "right";
        el.simBreadcrumb.textContent = "Tap JUL in January, then JAN in July";
        el.simClickCounter.textContent = "0 taps tested";
        syncHeatmapToggleUi();
        setMode("simulator");
        refreshAllViews();
        note.hidden = true;
        openProDialog(null,true);
      }
    } catch {
      if (state.reading || state.sources.length || el.proDialog.open || /^#(?:files|audit|auditor)$/i.test(location.hash)) {
        note.hidden = true;
      } else {
        note.textContent = "The practice files couldn’t load. ";
        const link = document.createElement("a");
        link.href = document.getElementById("lesson-help").href + "#workshop";
        link.textContent = "Open the exercise and download the PDFs individually.";
        note.append(link);
      }
    }
  }

  const handleHash = () => {
    const hash = window.location.hash.toLowerCase();
    if (hash === "#auditor" || hash === "#audit") {
      setMode("auditor");
      document.getElementById("add-files-title").textContent = "Check your PDF links";
      document.getElementById("add-files-hint").textContent = "Choose a PDF to check page destinations, small targets and overlaps on this device.";
    }
    if (hash === "#auditor" || hash === "#audit" || hash === "#files") {
      document.getElementById("auditor").scrollIntoView({block:"start"});
    }
  };

  if (demoParam === "1") {
    load20PageMergeDemo({ autoDemo: true });
    if (location.hash === "#link-test" && state.demo === "merge") openProDialog(null,true);
  } else if (demoParam === "audit") {
    loadBrokenLinkAuditDemo();
  } else {
    handleHash();
    refreshAllViews();
  }

  window.addEventListener("hashchange", handleHash);
}

init();
