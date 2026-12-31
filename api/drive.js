const zlib = require("zlib");
const { scoreTextByCriteria, detectBasinName } = require("../scoring.js");

const FOLDER_MIME = "application/vnd.google-apps.folder";
const GDOC_MIME = "application/vnd.google-apps.document";
const GSHEET_MIME = "application/vnd.google-apps.spreadsheet";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PDF_MIME = "application/pdf";
const TEXT_MIME_PREFIXES = ["text/", "application/json", "application/xml", "application/geo+json", "application/vnd.google-earth.kml+xml"];
const TEXT_EXTS = [".txt", ".csv", ".tsv", ".json", ".xml", ".md", ".geojson", ".kml", ".gml", ".gpx", ".prj", ".inp", ".rpt"];

function extractFolderId(input) {
  const s = String(input || "").trim();
  const m = s.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return s;
}

async function driveFetch(url, { apiKey, accessToken }, extraHeaders = {}) {
  const headers = { ...extraHeaders };
  let finalUrl = url;
  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  } else if (apiKey) {
    finalUrl += (finalUrl.includes("?") ? "&" : "?") + "key=" + encodeURIComponent(apiKey);
  }
  const res = await fetch(finalUrl, { headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let msg = `Google Drive API hatası (${res.status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed.error && parsed.error.message) msg += `: ${parsed.error.message}`;
    } catch {}
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return res;
}

async function listDriveChildren(folderId, auth) {
  const q = `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,size,modifiedTime)&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const res = await driveFetch(url, auth);
  const data = await res.json();
  return Array.isArray(data.files) ? data.files : [];
}

async function getFolderMeta(folderId, auth) {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType&supportsAllDrives=true`;
  const res = await driveFetch(url, auth);
  return res.json();
}

function isTextFile(file) {
  const name = (file.name || "").toLowerCase();
  const mime = (file.mimeType || "").toLowerCase();
  if (mime === GDOC_MIME || mime === GSHEET_MIME) return true;
  if (TEXT_MIME_PREFIXES.some(p => mime.startsWith(p))) return true;
  return TEXT_EXTS.some(ext => name.endsWith(ext));
}

function isDocxFile(file) {
  const name = (file.name || "").toLowerCase();
  return file.mimeType === DOCX_MIME || name.endsWith(".docx");
}

function isPdfFile(file) {
  const name = (file.name || "").toLowerCase();
  return file.mimeType === PDF_MIME || name.endsWith(".pdf");
}

function extractDocxText(buffer) {
  let offset = 0;
  const parts = [];
  while (offset + 30 <= buffer.length) {
    const sig = buffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const flags = buffer.readUInt16LE(offset + 6);
    const method = buffer.readUInt16LE(offset + 8);
    let compSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const fileName = buffer.toString("utf8", nameStart, nameStart + nameLen);
    const dataStart = nameStart + nameLen + extraLen;

    if ((flags & 0x08) !== 0 && compSize === 0) break;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buffer.length) break;

    if (fileName.startsWith("word/document") && fileName.endsWith(".xml")) {
      const slice = buffer.subarray(dataStart, dataEnd);
      try {
        const xml = (method === 8 ? zlib.inflateRawSync(slice) : slice).toString("utf8");
        parts.push(xml.replace(/<[^>]+>/g, " "));
      } catch {}
    }
    offset = dataEnd;
  }
  return parts.join("\n").slice(0, 120000);
}

function extractPdfText(buffer) {
  const latin = buffer.toString("latin1");
  const chunks = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  let count = 0;
  while ((match = streamRe.exec(latin)) !== null && count < 55) {
    count++;
    const rawStream = Buffer.from(match[1], "latin1");
    let inflated = null;
    try {
      inflated = zlib.inflateSync(rawStream);
    } catch {
      inflated = rawStream;
    }
    const text = inflated.toString("utf8");
    const tjSingles = text.match(/\(([^()\\]{2,})\)\s*Tj/g);
    if (tjSingles) {
      chunks.push(tjSingles.map(m => m.replace(/^\(|\)\s*Tj$/g, "")).join(" "));
    }
    const tjArrays = text.match(/\[([^\]]{4,})\]\s*TJ/g);
    if (tjArrays) {
      tjArrays.forEach(arr => {
        const inner = arr.match(/\(([^()\\]{1,})\)/g);
        if (inner) chunks.push(inner.map(s => s.slice(1, -1)).join(""));
      });
    }
    if (!tjSingles && !tjArrays) {
      const readable = text.match(/[\p{L}\p{N}\s,.;:()\-/%]{6,}/gu);
      if (readable) chunks.push(readable.slice(0, 120).join(" "));
    }
    if (chunks.join(" ").length > 80000) break;
  }
  return chunks.join("\n").slice(0, 100000);
}

async function fetchDriveFileText(file, auth) {
  const size = Number(file.size || 0);
  if (file.mimeType === GDOC_MIME) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`, auth);
    return (await res.text()).slice(0, 120000);
  }
  if (file.mimeType === GSHEET_MIME) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/csv`, auth);
    return (await res.text()).slice(0, 120000);
  }
  if (isTextFile(file) && size <= 1500000) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`, auth);
    return (await res.text()).slice(0, 120000);
  }
  if (isDocxFile(file) && size <= 4000000) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`, auth);
    const buf = Buffer.from(await res.arrayBuffer());
    return extractDocxText(buf);
  }
  if (isPdfFile(file)) {
    const extraHeaders = size > 3000000 ? { Range: "bytes=0-2097151" } : {};
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`, auth, extraHeaders);
    const buf = Buffer.from(await res.arrayBuffer());
    return extractPdfText(buf);
  }
  return "";
}

async function scoreFileGroup(groupName, groupPath, files, auth) {
  const contentCandidates = files
    .filter(f => isTextFile(f) || isDocxFile(f) || isPdfFile(f))
    .sort((a, b) => Number(a.size || 0) - Number(b.size || 0))
    .slice(0, 6);

  const entries = [];
  let analyzedCount = 0;
  for (const f of files.slice(0, 50)) {
    let text = "";
    if (contentCandidates.some(tc => tc.id === f.id)) {
      try {
        text = await fetchDriveFileText(f, auth);
        if (text) analyzedCount++;
      } catch {}
    } else {
      analyzedCount++;
    }
    entries.push({ name: f.name, text });
  }

  const scored = scoreTextByCriteria(entries);
  return {
    name: groupName,
    path: groupPath,
    isFolder: true,
    totalFilesFound: files.length,
    filesAnalyzed: analyzedCount,
    fileList: files.slice(0, 25).map(f => f.name),
    scores: scored.scores,
    matchCounts: scored.matchCounts,
    evidences: scored.evidences
  };
}

async function collectFilesRecursive(folderId, auth, depth = 0, maxDepth = 2) {
  const children = await listDriveChildren(folderId, auth);
  let files = children.filter(f => f.mimeType !== FOLDER_MIME);
  if (depth < maxDepth) {
    const subFolders = children.filter(f => f.mimeType === FOLDER_MIME).slice(0, 12);
    for (const sf of subFolders) {
      const subFiles = await collectFilesRecursive(sf.id, auth, depth + 1, maxDepth);
      files = files.concat(subFiles);
    }
  }
  return files;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Yalnızca POST desteklenir." });
    return;
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = body.action || "analyze";
    const folderId = extractFolderId(body.folderId || "19tlYdxRd11kXmrU1J7GJIqcA4FJwWSH7");
    const mode = body.mode || "basins";
    const apiKey = (body.apiKey || process.env.GOOGLE_DRIVE_API_KEY || "").trim();
    const accessToken = (body.accessToken || process.env.GOOGLE_DRIVE_ACCESS_TOKEN || "").trim();

    if (!apiKey && !accessToken) {
      res.status(400).json({
        error: "Google Drive erişimi için API Anahtarı veya OAuth Token gereklidir. Vercel ortamında GOOGLE_DRIVE_API_KEY tanımlayabilir veya arayüzdeki alana girebilirsiniz."
      });
      return;
    }

    const auth = { apiKey, accessToken };

    if (action === "list") {
      const meta = await getFolderMeta(folderId, auth);
      const children = await listDriveChildren(folderId, auth);
      const folders = children.filter(f => f.mimeType === FOLDER_MIME).map(f => ({ id: f.id, name: f.name }));
      const files = children.filter(f => f.mimeType !== FOLDER_MIME).map(f => ({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        sizeKB: f.size ? Math.round(Number(f.size) / 1024) : 0
      }));
      res.status(200).json({ folderId, folderName: meta.name || folderId, folders, files });
      return;
    }

    const meta = await getFolderMeta(folderId, auth);
    const basins = [];

    if (mode === "basins") {
      const allFiles = await collectFilesRecursive(folderId, auth, 0, 2);
      const grouped = {};
      allFiles.forEach(f => {
        const bName = detectBasinName(f.name);
        if (bName) {
          if (!grouped[bName]) grouped[bName] = [];
          grouped[bName].push(f);
        }
      });
      const basinNames = Object.keys(grouped);
      if (basinNames.length > 0) {
        for (const bName of basinNames) {
          basins.push(await scoreFileGroup(bName, `Google Drive • ${meta.name || "SYGM"} • ${bName}`, grouped[bName], auth));
        }
      } else {
        // Dosya adlarında havza ismi bulunamazsa alt klasörlere göre grupla
        const children = await listDriveChildren(folderId, auth);
        const subFolders = children.filter(f => f.mimeType === FOLDER_MIME).slice(0, 25);
        for (const sf of subFolders) {
          const sfFiles = (await listDriveChildren(sf.id, auth)).filter(f => f.mimeType !== FOLDER_MIME);
          basins.push(await scoreFileGroup(sf.name, `Google Drive • ${sf.id}`, sfFiles, auth));
        }
      }
    } else if (mode === "subfolders") {
      const children = await listDriveChildren(folderId, auth);
      const subFolders = children.filter(f => f.mimeType === FOLDER_MIME).slice(0, 25);
      for (const sf of subFolders) {
        const sfFiles = (await listDriveChildren(sf.id, auth)).filter(f => f.mimeType !== FOLDER_MIME);
        basins.push(await scoreFileGroup(sf.name, `Google Drive • ${sf.id}`, sfFiles, auth));
      }
    } else {
      const files = (await listDriveChildren(folderId, auth)).filter(f => f.mimeType !== FOLDER_MIME);
      basins.push(await scoreFileGroup(meta.name || "SYGM Drive Klasörü", `Google Drive • ${folderId}`, files, auth));
    }

    res.status(200).json({ count: basins.length, basins });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Google Drive analizi başarısız." });
  }
};
