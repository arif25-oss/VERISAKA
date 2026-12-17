/**
 * Utilitas pembuat elemen DOM aman (tanpa innerHTML), ikon SVG presisi,
 * komponen skeleton loading, blok error terisolasi, serta analitik pilar.
 */
import { SECURITY_DOMAINS } from "../data-scoring.js";

export const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Membuat elemen DOM secara deklaratif dan aman.
 * Seluruh teks dimasukkan melalui textNode/textContent agar kebal XSS.
 */
export function el(tag, attrs = null, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined || val === null || val === false) continue;
      if (key === "className") {
        node.className = val;
      } else if (key === "dataset") {
        for (const [dKey, dVal] of Object.entries(val)) {
          node.dataset[dKey] = String(dVal);
        }
      } else if (key === "style" && typeof val === "object") {
        Object.assign(node.style, val);
      } else if (key === "disabled") {
        node.disabled = Boolean(val);
      } else if (key === "value" && (tag === "input" || tag === "textarea" || tag === "select")) {
        node.value = String(val);
      } else {
        node.setAttribute(key, val === true ? "" : String(val));
      }
    }
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    node.appendChild(
      child instanceof Node ? child : document.createTextNode(String(child))
    );
  }
  return node;
}

/** Membuat elemen SVG ikon vektor secara aman melalui createElementNS. */
export function svgIcon(shapes, strokeWidth = "2") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", strokeWidth);
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const item of shapes) {
    const shape = document.createElementNS(SVG_NS, item.tag);
    for (const [k, v] of Object.entries(item.attrs)) {
      shape.setAttribute(k, String(v));
    }
    svg.appendChild(shape);
  }
  return svg;
}

export function checklistIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M9 11l3 3L22 4" } },
    { tag: "path", attrs: { d: "M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" } }
  ]);
}

export function printerIcon() {
  return svgIcon([
    { tag: "polyline", attrs: { points: "6 9 6 2 18 2 18 9" } },
    { tag: "path", attrs: { d: "M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" } },
    { tag: "rect", attrs: { x: "6", y: "14", width: "12", height: "8" } }
  ]);
}

export function historyIcon() {
  return svgIcon([
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "9" } },
    { tag: "polyline", attrs: { points: "12 7 12 12 15.5 14" } }
  ]);
}

export function arrowRightIcon() {
  return svgIcon([
    { tag: "line", attrs: { x1: "5", y1: "12", x2: "19", y2: "12" } },
    { tag: "polyline", attrs: { points: "12 5 19 12 12 19" } }
  ]);
}

export function editIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M12 20h9" } },
    { tag: "path", attrs: { d: "M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" } }
  ]);
}

export function trashIcon() {
  return svgIcon([
    { tag: "polyline", attrs: { points: "3 6 5 6 21 6" } },
    { tag: "path", attrs: { d: "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" } },
    { tag: "path", attrs: { d: "M10 11v6" } },
    { tag: "path", attrs: { d: "M14 11v6" } },
    { tag: "path", attrs: { d: "M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" } }
  ]);
}

export function checkCircleIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M22 11.08V12a10 10 0 1 1-5.93-9.14" } },
    { tag: "polyline", attrs: { points: "22 4 12 14.01 9 11.01" } }
  ]);
}

export function checkIcon() {
  return svgIcon([{ tag: "polyline", attrs: { points: "20 6 9 17 4 12" } }], "2.4");
}

export function closeIcon() {
  return svgIcon(
    [
      { tag: "line", attrs: { x1: "18", y1: "6", x2: "6", y2: "18" } },
      { tag: "line", attrs: { x1: "6", y1: "6", x2: "18", y2: "18" } }
    ],
    "2.2"
  );
}

export function shieldCheckIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" } },
    { tag: "polyline", attrs: { points: "9 12 11 14 15 10" } }
  ]);
}

export function copyIcon() {
  return svgIcon([
    { tag: "rect", attrs: { x: "9", y: "9", width: "13", height: "13", rx: "2", ry: "2" } },
    { tag: "path", attrs: { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" } }
  ]);
}

export function searchIcon() {
  return svgIcon([
    { tag: "circle", attrs: { cx: "11", cy: "11", r: "8" } },
    { tag: "line", attrs: { x1: "21", y1: "21", x2: "16.65", y2: "16.65" } }
  ]);
}

export function filterIcon() {
  return svgIcon([
    { tag: "line", attrs: { x1: "4", y1: "6", x2: "20", y2: "6" } },
    { tag: "line", attrs: { x1: "7", y1: "12", x2: "17", y2: "12" } },
    { tag: "line", attrs: { x1: "10", y1: "18", x2: "14", y2: "18" } }
  ]);
}

export function sunIcon() {
  return svgIcon([
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "4" } },
    { tag: "line", attrs: { x1: "12", y1: "2", x2: "12", y2: "4" } },
    { tag: "line", attrs: { x1: "12", y1: "20", x2: "12", y2: "22" } },
    { tag: "line", attrs: { x1: "4.93", y1: "4.93", x2: "6.34", y2: "6.34" } },
    { tag: "line", attrs: { x1: "17.66", y1: "17.66", x2: "19.07", y2: "19.07" } },
    { tag: "line", attrs: { x1: "2", y1: "12", x2: "4", y2: "12" } },
    { tag: "line", attrs: { x1: "20", y1: "12", x2: "22", y2: "12" } },
    { tag: "line", attrs: { x1: "6.34", y1: "17.66", x2: "4.93", y2: "19.07" } },
    { tag: "line", attrs: { x1: "19.07", y1: "4.93", x2: "17.66", y2: "6.34" } }
  ]);
}

export function moonIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" } }
  ]);
}

export function monitorIcon() {
  return svgIcon([
    { tag: "rect", attrs: { x: "2", y: "3", width: "20", height: "14", rx: "2", ry: "2" } },
    { tag: "line", attrs: { x1: "8", y1: "21", x2: "16", y2: "21" } },
    { tag: "line", attrs: { x1: "12", y1: "17", x2: "12", y2: "21" } }
  ]);
}

export function eyeIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" } },
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "3" } }
  ]);
}

export function eyeOffIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-10-8-10-8a18.45 18.45 0 0 1 5.06-5.94" } },
    { tag: "path", attrs: { d: "M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" } },
    { tag: "path", attrs: { d: "M14.12 14.12a3 3 0 1 1-4.24-4.24" } },
    { tag: "line", attrs: { x1: "1", y1: "1", x2: "23", y2: "23" } }
  ]);
}

/** Merender blok error terisolasi dengan tombol "Muat Ulang Bagian Ini". */
export function renderSectionError(message, retryAction) {
  return el(
    "div",
    { className: "card card-compact section-error-card", role: "alert" },
    el(
      "div",
      null,
      el("strong", { className: "tone-rose" }, "Gagal memuat bagian ini"),
      el("div", { className: "history-meta" }, String(message || "Terjadi kendala koneksi."))
    ),
    el(
      "button",
      {
        type: "button",
        className: "btn btn-outline btn-sm",
        dataset: { action: retryAction }
      },
      "Muat Ulang Bagian Ini"
    )
  );
}

/** Merender skeleton baris untuk mencegah layout shift saat data Firestore dimuat. */
export function renderSkeletonRows(count = 3, ariaLabel = "Memuat data...") {
  return el(
    "div",
    { className: "skeleton-stack", role: "status", "aria-label": ariaLabel },
    Array.from({ length: count }, () =>
      el(
        "div",
        { className: "skeleton-row", "aria-hidden": "true" },
        el(
          "div",
          { className: "skeleton-lines" },
          el("div", { className: "skeleton-bar skeleton-bar-lg" }),
          el("div", { className: "skeleton-bar skeleton-bar-md" })
        ),
        el("div", { className: "skeleton-bar skeleton-bar-pill" })
      )
    )
  );
}

/** Mengidentifikasi pilar terlemah (Saka Terlemah) dan pilar terkuat dari peta skor domain. */
export function analyzePillars(skorDomain) {
  if (!skorDomain || typeof skorDomain !== "object") return null;
  const ordered = SECURITY_DOMAINS.map((d) => [d.nama, skorDomain[d.nama]]).filter(
    ([, v]) => v !== undefined && v !== null
  );
  for (const [k, v] of Object.entries(skorDomain)) {
    if (!ordered.some(([name]) => name.toLowerCase() === k.toLowerCase())) {
      ordered.push([k, v]);
    }
  }
  if (ordered.length === 0) return null;
  let weakest = { name: ordered[0][0], score: Number(ordered[0][1] || 0) };
  let strongest = { name: ordered[0][0], score: Number(ordered[0][1] || 0) };
  for (const [name, raw] of ordered) {
    const score = Number(raw || 0);
    if (score < weakest.score) weakest = { name, score };
    if (score > strongest.score) strongest = { name, score };
  }
  return { weakest, strongest };
}

/** Menghitung distribusi kepatuhan butir jawaban (Terpenuhi >= 70, Sebagian 40..69, Belum < 40). */
export function summarizeCompliance(assessment) {
  let fulfilled = 0;
  let partial = 0;
  let unfulfilled = 0;
  for (const ans of assessment?.answers ?? []) {
    const score = Number(ans.skor ?? 0);
    if (score >= 70) fulfilled++;
    else if (score >= 40) partial++;
    else unfulfilled++;
  }
  return { fulfilled, partial, unfulfilled };
}
