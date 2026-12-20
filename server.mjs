/**
 * ============================================================================
 * VERISAKA — Server HTTP Statis Lokal (Node.js)
 * ============================================================================
 * Peran Modul     : Menyajikan berkas statis folder `web/` untuk pengembangan
 *                   dan verifikasi lokal pada port 3000 (default).
 * Kontrol Keamanan:
 *   1. Hanya mengizinkan metode HTTP GET dan HEAD (405 untuk metode lain).
 *   2. Proteksi path traversal (validasi realpath berada di dalam WEB_ROOT),
 *      pemblokiran null-byte (400), serta pemblokiran berkas tersembunyi/dotfile (403).
 *   3. Mengirimkan header keamanan HTTP (X-Content-Type-Options, Referrer-Policy,
 *      Permissions-Policy, dan Cross-Origin-Opener-Policy).
 * Catatan         : Pada publikasi GitHub Pages, hanya isi folder `web/` yang
 *                   diterbitkan sehingga proteksi browser mengandalkan CSP di web/index.html.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(ROOT_DIR, "web");
const PORT = Number.parseInt(process.env.PORT || "3000", 10) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8"
};

const ENFORCE_FRAME_DENY = process.env.ENFORCE_FRAME_DENY === "1";

const BASE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Cache-Control": "no-cache",
  ...(ENFORCE_FRAME_DENY
    ? {
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "frame-ancestors 'none'"
      }
    : {})
};

/** Mengirim respons teks polos beserta header keamanan dasar (untuk kode status galat HTTP). */
function sendPlainText(res, statusCode, message, extraHeaders = {}) {
  const body = Buffer.from(message, "utf8");
  res.writeHead(statusCode, {
    ...BASE_HEADERS,
    ...extraHeaders,
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": body.length
  });
  res.end(body);
}

/** Memastikan path berkas hasil resolusi tetap berada di dalam direktori `WEB_ROOT` (anti path-traversal). */
function isInsideWebRoot(candidatePath) {
  return (
    candidatePath === WEB_ROOT ||
    candidatePath.startsWith(`${WEB_ROOT}${path.sep}`)
  );
}

/**
 * Memetakan URL permintaan ke berkas statis di `web/` secara aman:
 * menolak null-byte (400), dotfile (403), dan symlink/path di luar `WEB_ROOT` (403).
 */
async function resolveStaticFile(rawUrl) {
  let pathname;
  try {
    const parsedUrl = new URL(rawUrl || "/", "http://localhost");
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    return { status: 400, message: "Bad Request" };
  }

  if (pathname.includes("\0")) {
    return { status: 400, message: "Bad Request" };
  }

  const normalizedPathname = pathname === "/" ? "/index.html" : pathname;
  const segments = normalizedPathname.split("/").filter(Boolean);
  if (segments.some((segment) => segment.startsWith("."))) {
    return { status: 403, message: "Forbidden" };
  }

  const relativePath = normalizedPathname.replace(/^\/+/, "");
  let targetPath = path.resolve(WEB_ROOT, relativePath);

  if (!isInsideWebRoot(targetPath)) {
    return { status: 403, message: "Forbidden" };
  }

  let stats;
  try {
    stats = await fs.promises.stat(targetPath);
  } catch {
    return { status: 404, message: "Not Found" };
  }

  if (stats.isDirectory()) {
    targetPath = path.join(targetPath, "index.html");
    try {
      stats = await fs.promises.stat(targetPath);
    } catch {
      return { status: 404, message: "Not Found" };
    }
  }

  if (!stats.isFile()) {
    return { status: 404, message: "Not Found" };
  }

  let realTargetPath;
  try {
    realTargetPath = await fs.promises.realpath(targetPath);
  } catch {
    return { status: 404, message: "Not Found" };
  }

  if (!isInsideWebRoot(realTargetPath)) {
    return { status: 403, message: "Forbidden" };
  }

  const ext = path.extname(realTargetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  return {
    status: 200,
    filePath: realTargetPath,
    size: stats.size,
    contentType
  };
}

const server = http.createServer(async (req, res) => {
  const method = req.method || "GET";

  if (method !== "GET" && method !== "HEAD") {
    sendPlainText(res, 405, "Method Not Allowed", { Allow: "GET, HEAD" });
    return;
  }

  const result = await resolveStaticFile(req.url);
  if (result.status !== 200) {
    sendPlainText(res, result.status, result.message);
    return;
  }

  res.writeHead(200, {
    ...BASE_HEADERS,
    "Content-Type": result.contentType,
    "Content-Length": result.size
  });

  if (method === "HEAD") {
    res.end();
    return;
  }

  const stream = fs.createReadStream(result.filePath);
  stream.on("error", () => {
    if (!res.headersSent) {
      sendPlainText(res, 500, "Internal Server Error");
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`VERISAKA web server listening on http://${HOST}:${PORT}`);
});

/** Menutup server HTTP secara tertib (graceful shutdown) saat menerima sinyal terminasi OS. */
function shutdown(signal) {
  console.log(`Received ${signal}, shutting down VERISAKA web server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
