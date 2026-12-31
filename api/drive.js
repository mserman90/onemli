const { scoreTextByCriteria } = require("../scoring.js");

const FOLDER_MIME = "application/vnd.google-apps.folder";
const GDOC_MIME = "application/vnd.google-apps.document";
const GSHEET_MIME = "application/vnd.google-apps.spreadsheet";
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

async function driveFetch(url, { apiKey, accessToken }) {
  const headers = {};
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

function isReadableTextFile(file) {
  const name = (file.name || "").toLowerCase();
  const mime = (file.mimeType || "").toLowerCase();
  if (mime === GDOC_MIME || mime === GSHEET_MIME) return true;
  if (TEXT_MIME_PREFIXES.some(p => mime.startsWith(p))) return true;
  return TEXT_EXTS.some(ext => name.endsWith(ext));
}

async function fetchDriveFileText(file, auth) {
  const size = Number(file.size || 0);
  if (size > 1500000) return "";
  if (file.mimeType === GDOC_MIME) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`, auth);
    return (await res.text()).slice(0, 120000);
  }
  if (file.mimeType === GSHEET_MIME) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/csv`, auth);
    return (await res.text()).slice(0, 120000);
  }
  if (isReadableTextFile(file)) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`, auth);
    return (await res.text()).slice(0, 120000);
  }
  return "";
}

async function analyzeDriveFolder(folderId, displayName, auth) {
  const children = await listDriveChildren(folderId, auth);
  const files = children.filter(f => f.mimeType !== FOLDER_MIME);
  const textCandidates = files.filter(isReadableTextFile).slice(0, 15);

  const entries = [];
  let analyzedCount = 0;
  for (const f of files.slice(0, 50)) {
    let text = "";
    if (textCandidates.some(tc => tc.id === f.id)) {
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
    name: displayName || folderId,
    path: `Google Drive • ${folderId}`,
    isFolder: true,
    totalFilesFound: files.length,
    filesAnalyzed: analyzedCount,
    fileList: files.slice(0, 25).map(f => f.name),
    scores: scored.scores,
    matchCounts: scored.matchCounts,
    evidences: scored.evidences
  };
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
    const mode = body.mode || "subfolders";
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
    if (mode === "subfolders") {
      const children = await listDriveChildren(folderId, auth);
      const subFolders = children.filter(f => f.mimeType === FOLDER_MIME).slice(0, 25);
      for (const sf of subFolders) {
        basins.push(await analyzeDriveFolder(sf.id, sf.name, auth));
      }
    } else {
      basins.push(await analyzeDriveFolder(folderId, meta.name || "SYGM Drive Klasörü", auth));
    }

    res.status(200).json({ count: basins.length, basins });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Google Drive analizi başarısız." });
  }
};
