// Zero-dependency pure-JS multi-sheet Excel (.xlsx OOXML), CSV/TSV & JSON Backup import/export engine
// Full Arabic UTF-8 RTL support for Teachers, Halaqahs (Circles), Students, Recitations, Attendance, and Archive.

export const STAGES = [
  { id: 'primary', num: 1, ar: 'ابتدائي', en: 'Primary' },
  { id: 'intermediate', num: 2, ar: 'متوسط', en: 'Intermediate' },
  { id: 'secondary_uni', num: 3, ar: 'ثانوي+جامعة', en: 'High School + University' },
];

export function normalizeStage(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (!v) return 'primary';
  if (v === '1' || v.includes('ابتدائي') || v.includes('primary') || v.includes('elem')) return 'primary';
  if (v === '2' || v.includes('متوسط') || v.includes('inter') || v.includes('middle')) return 'intermediate';
  if (v === '3' || v.includes('ثانوي') || v.includes('جامع') || v.includes('second') || v.includes('high') || v.includes('uni')) {
    return 'secondary_uni';
  }
  return 'primary';
}

export function getStageLabel(stageId, lang = 'ar') {
  const s = STAGES.find((x) => x.id === stageId) || STAGES[0];
  return lang === 'ar' ? `${s.num}. ${s.ar}` : `${s.num}. ${s.en}`;
}

export function normalizeAttendanceStatus(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'present' || v.includes('حاضر')) return 'present';
  if (v === 'late' || v.includes('متأخر')) return 'late';
  if (v === 'excused' || v.includes('عذر')) return 'excused';
  if (v === 'absent' || v.includes('غائب') || v.includes('غياب')) return 'absent';
  return 'present';
}

export function normalizeSessionType(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'murajaah_far' || v.includes('بعيد') || v.includes('far')) return 'murajaah_far';
  if (v === 'murajaah_near' || v.includes('قريب') || v.includes('near') || v.includes('مراجع')) return 'murajaah_near';
  return 'hifz';
}

// ---------------- CRC32 & ZIP (Store Method 0) ----------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = typeof entry.content === 'string' ? enc.encode(entry.content) : entry.content;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);

    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) { out.set(p, pos); pos += p.length; }
  for (const p of centralParts) { out.set(p, pos); pos += p.length; }
  out.set(eocd, pos);
  return out;
}

// ---------------- XLSX WRITER ----------------

function xmlEsc(v) {
  return String(v ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetters(idx) {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildWorksheetXml(rows, isRtl = false) {
  const sheetView = `<sheetViews><sheetView workbookViewId="0"${isRtl ? ' rightToLeft="1"' : ''}/></sheetViews>`;
  const maxCols = rows.reduce((m, r) => Math.max(m, (r || []).length), 0);
  let colsXml = '';
  if (maxCols > 0) {
    const colDefs = [];
    for (let c = 0; c < maxCols; c++) {
      let w = 12;
      for (const r of rows) {
        const len = String(r?.[c] ?? '').length;
        if (len + 4 > w) w = Math.min(42, len + 4);
      }
      colDefs.push(`<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`);
    }
    colsXml = `<cols>${colDefs.join('')}</cols>`;
  }

  const rowsXml = rows
    .map((row, rIdx) => {
      const cells = (row || [])
        .map((val, cIdx) => {
          const ref = `${colIndexToLetters(cIdx)}${rIdx + 1}`;
          const style = rIdx === 0 ? ' s="1"' : '';
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"${style}><v>${val}</v></c>`;
          }
          const str = String(val ?? '');
          const preserve = /^\s|\s$/.test(str) ? ' xml:space="preserve"' : '';
          return `<c r="${ref}" t="inlineStr"${style}><is><t${preserve}>${xmlEsc(str)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cells}</row>`;
    })
    .join('');

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    sheetView +
    colsXml +
    `<sheetData>${rowsXml}</sheetData>` +
    `</worksheet>`
  );
}

/**
 * Generates a genuine multi-sheet OOXML .xlsx file as Uint8Array.
 * @param {Array<{name: string, rows: Array<Array<string|number>>, rtl?: boolean}>} sheets
 */
export function buildWorkbookXlsx(sheets) {
  const usedNames = new Set();
  const safeSheets = sheets.map((s, i) => {
    let base = String(s.name || `Sheet${i + 1}`).replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 28) || `Sheet${i + 1}`;
    let name = base;
    let n = 2;
    while (usedNames.has(name.toLowerCase())) {
      name = `${base.slice(0, 26)} ${n++}`;
    }
    usedNames.add(name.toLowerCase());
    return { name, rows: s.rows || [[]], rtl: Boolean(s.rtl) };
  });

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    safeSheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    `</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbook =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>` +
    safeSheets
      .map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('') +
    `</sheets></workbook>`;

  const wbRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    safeSheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const styles =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>` +
    `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F6E56"/><bgColor indexed="64"/></patternFill></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>` +
    `</styleSheet>`;

  const entries = [
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'xl/workbook.xml', content: workbook },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRels },
    { name: 'xl/styles.xml', content: styles },
    ...safeSheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(s.rows, s.rtl),
    })),
  ];

  return buildZip(entries);
}

export function rowsToTsv(rows) {
  return (rows || [])
    .map((r) => (r || []).map((v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t'))
    .join('\n');
}

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    bin += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return btoa(bin);
}

// ---------------- XLSX & CSV READER (ALL SHEETS) ----------------

async function inflateRaw(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable for deflated XLSX');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(compressedBytes);
  writer.close();
  const reader = ds.readable.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const ch of chunks) { out.set(ch, pos); pos += ch.length; }
  return out;
}

async function readZipEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder('utf-8');

  let eocdPos = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) throw new Error('Invalid ZIP/XLSX file');

  const entryCount = view.getUint16(eocdPos + 10, true);
  let cdPos = view.getUint32(eocdPos + 16, true);
  const files = {};

  for (let idx = 0; idx < entryCount; idx++) {
    if (view.getUint32(cdPos, true) !== 0x02014b50) break;
    const method = view.getUint16(cdPos + 10, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localOffset = view.getUint32(cdPos + 42, true);
    const name = dec.decode(bytes.subarray(cdPos + 46, cdPos + 46 + nameLen));
    cdPos += 46 + nameLen + extraLen + commentLen;

    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    if (name.endsWith('.xml') || name.endsWith('.rels')) {
      const plain = method === 0 ? rawSlice : method === 8 ? await inflateRaw(rawSlice) : null;
      if (plain) files[name] = dec.decode(plain);
    }
  }
  return files;
}

function xmlUnesc(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function colLettersToIndex(letters) {
  let n = 0;
  for (let i = 0; i < letters.length; i++) {
    n = n * 26 + (letters.charCodeAt(i) - 64);
  }
  return n - 1;
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const res = [];
  const siMatches = xml.match(/<si[\s\S]*?<\/si>/g) || [];
  for (const si of siMatches) {
    const tParts = [];
    const re = /<t[^>]*>([\s\S]*?)<\/t>/g;
    let m;
    while ((m = re.exec(si)) !== null) tParts.push(xmlUnesc(m[1]));
    res.push(tParts.join(''));
  }
  return res;
}

function parseSheetXml(xml, sharedStrings) {
  const rows = [];
  const rowRegex = /<row[^>]*>([\s\S]*?)<\/row>/g;
  let rMatch;
  while ((rMatch = rowRegex.exec(xml)) !== null) {
    const rowContent = rMatch[1];
    const rowArr = [];
    const cellRegex = /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cMatch;
    while ((cMatch = cellRegex.exec(rowContent)) !== null) {
      const attrs = cMatch[1];
      const inner = cMatch[2] || '';
      const refM = attrs.match(/r="([A-Z]+)\d+"/);
      const colIdx = refM ? colLettersToIndex(refM[1]) : rowArr.length;
      const typeM = attrs.match(/t="([^"]+)"/);
      const cellType = typeM ? typeM[1] : '';

      let value = '';
      if (cellType === 's') {
        const vM = inner.match(/<v>([\s\S]*?)<\/v>/);
        const sIdx = vM ? Number(vM[1]) : -1;
        value = sharedStrings[sIdx] ?? '';
      } else if (cellType === 'inlineStr') {
        const tParts = [];
        const tRe = /<t[^>]*>([\s\S]*?)<\/t>/g;
        let tm;
        while ((tm = tRe.exec(inner)) !== null) tParts.push(xmlUnesc(tm[1]));
        value = tParts.join('');
      } else {
        const vM = inner.match(/<v>([\s\S]*?)<\/v>/);
        value = vM ? xmlUnesc(vM[1]) : '';
      }
      rowArr[colIdx] = value;
    }
    if (rowArr.some((v) => String(v ?? '').trim() !== '')) {
      rows.push(rowArr.map((v) => (v === undefined ? '' : String(v))));
    }
  }
  return rows;
}

/**
 * Parses ALL worksheets from an .xlsx workbook, preserving sheet names.
 * @returns {Promise<Array<{name: string, rows: Array<Array<string>>}>>}
 */
export async function parseXlsxWorkbook(arrayBuffer) {
  const files = await readZipEntries(arrayBuffer);
  const shared = parseSharedStrings(files['xl/sharedStrings.xml']);

  // Build rId -> target path map from xl/_rels/workbook.xml.rels
  const relMap = {};
  const relXml = files['xl/_rels/workbook.xml.rels'] || '';
  const relRe = /<Relationship\s+([^>]+)\/>/g;
  let rm;
  while ((rm = relRe.exec(relXml)) !== null) {
    const idM = rm[1].match(/Id="([^"]+)"/);
    const tgtM = rm[1].match(/Target="([^"]+)"/);
    if (idM && tgtM) {
      const target = tgtM[1].replace(/^\/+/, '');
      relMap[idM[1]] = target.startsWith('xl/') ? target : `xl/${target}`;
    }
  }

  // Extract ordered sheets from xl/workbook.xml
  const sheets = [];
  const wbXml = files['xl/workbook.xml'] || '';
  const sheetRe = /<sheet\s+([^>]+)\/>/g;
  let sm;
  while ((sm = sheetRe.exec(wbXml)) !== null) {
    const nameM = sm[1].match(/name="([^"]+)"/);
    const rIdM = sm[1].match(/r:id="([^"]+)"/);
    const name = nameM ? xmlUnesc(nameM[1]) : `Sheet${sheets.length + 1}`;
    const path = rIdM ? relMap[rIdM[1]] : null;
    if (path && files[path]) {
      sheets.push({ name, rows: parseSheetXml(files[path], shared) });
    }
  }

  // Fallback if workbook.xml didn't yield sheets
  if (sheets.length === 0) {
    const keys = Object.keys(files)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    for (const k of keys) {
      sheets.push({ name: k, rows: parseSheetXml(files[k], shared) });
    }
  }

  if (sheets.length === 0) throw new Error('No worksheet found in XLSX');
  return sheets;
}

export async function parseXlsxRows(arrayBuffer) {
  const sheets = await parseXlsxWorkbook(arrayBuffer);
  return sheets[0].rows;
}

export function parseCsvRows(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const delim = firstLine.includes('\t') ? '\t' : firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

export async function parseSpreadsheetFile(fileName, arrayBuffer) {
  const lower = String(fileName || '').toLowerCase();
  const bytes = new Uint8Array(arrayBuffer);
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (lower.endsWith('.xlsx') || isZip) {
    return parseXlsxRows(arrayBuffer);
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  return parseCsvRows(text);
}

/**
 * Parses an uploaded .xlsx, .docx, .doc, .csv, .tsv, or .json file into normalized workbook structure or JSON backup.
 */
export async function parseImportFile(fileName, arrayBuffer) {
  const lower = String(fileName || '').toLowerCase();
  const bytes = new Uint8Array(arrayBuffer);
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    if (lower.endsWith('.docx')) {
      const sheets = await parseWordDocxTables(arrayBuffer);
      return { kind: 'workbook', sheets };
    }
    const entries = await readZipEntries(arrayBuffer);
    if (entries['word/document.xml']) {
      const sheets = await parseWordDocxTables(arrayBuffer);
      return { kind: 'workbook', sheets };
    }
    const sheets = await parseXlsxWorkbook(arrayBuffer);
    return { kind: 'workbook', sheets };
  }
  const text = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '').trim();
  if (lower.endsWith('.json') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        return { kind: 'json', data: parsed };
      }
    } catch {
      // fall through to Word/CSV
    }
  }
  if (lower.endsWith('.doc') || lower.endsWith('.htm') || lower.endsWith('.html') || /<table\b/i.test(text)) {
    const htmlSheets = parseHtmlDocTables(text);
    if (htmlSheets.length > 0) {
      return { kind: 'workbook', sheets: htmlSheets };
    }
  }
  const rows = parseCsvRows(text);
  return { kind: 'workbook', sheets: [{ name: fileName || 'Sheet1', rows }] };
}

// ---------------- DOMAIN IMPORT / EXPORT ----------------

function findColIndex(headers, aliases) {
  const norm = headers.map((h) => String(h || '').trim().toLowerCase());
  for (const a of aliases) {
    const idx = norm.findIndex((h) => h === a || h.includes(a));
    if (idx >= 0) return idx;
  }
  return -1;
}

function detectSheetKind(sheetName, headers) {
  const sn = String(sheetName || '').trim().toLowerCase();
  const joined = (headers || []).map((h) => String(h || '').trim().toLowerCase()).join(' | ');

  if (sn.includes('معلم') || sn.includes('teacher')) return 'teachers';
  if (sn.includes('حلق') || sn.includes('circle') || sn.includes('halaq')) return 'circles';
  if (sn.includes('تسميع') || sn.includes('recit') || sn.includes('session')) return 'sessions';
  if (sn.includes('حضور') || sn.includes('attend')) return 'attendance';
  if (sn.includes('أرشيف') || sn.includes('ارشيف') || sn.includes('archive')) return 'archive';
  if (sn.includes('طالب') || sn.includes('طلاب') || sn.includes('student')) return 'students';

  // Header-based fallback detection for single-sheet CSV / TSV / pasted tables
  if ((joined.includes('إجازة') || joined.includes('تخصص') || joined.includes('specialty') || joined.includes('اسم المعلم')) && !joined.includes('المرحلة')) return 'teachers';
  if ((joined.includes('اسم الحلقة') || joined.includes('circle (ar)') || joined.includes('الحلقة (عربي)')) && (joined.includes('المعلم') || joined.includes('teacher') || joined.includes('ابتدائي'))) return 'circles';
  if (joined.includes('السورة') || joined.includes('surah') || joined.includes('فتح (0.85)') || joined.includes('memory gap')) return 'sessions';
  if ((joined.includes('الحالة') || joined.includes('status')) && (joined.includes('التاريخ') || joined.includes('date')) && !joined.includes('السورة')) return 'attendance';
  if (joined.includes('تاريخ الأرشفة') || joined.includes('archived date')) return 'archive';
  return 'students';
}

export function importTeachersFromRows(state, rows) {
  if (!Array.isArray(rows) || rows.length < 2) return { added: 0, updated: 0 };
  const h = rows[0];
  const iId = findColIndex(h, ['المعرف', 'id']);
  const iAr = findColIndex(h, ['الاسم بالعربية', 'اسم المعلم', 'teacher (ar)', 'name ar', 'arabic name', 'المعلم']);
  const iEn = findColIndex(h, ['الاسم بالإنجليزية', 'teacher (en)', 'name en', 'english name']);
  const iSpec = findColIndex(h, ['الإجازة', 'التخصص', 'specialty', 'ijazah']);
  const iUser = findColIndex(h, ['اسم المستخدم', 'username', 'login']);
  const iPass = findColIndex(h, ['كلمة المرور', 'password', 'pass']);

  state.teachers = state.teachers || [];
  let added = 0;
  let updated = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const idVal = iId >= 0 ? String(r[iId] || '').trim() : '';
    const nameAr = String((iAr >= 0 ? r[iAr] : r[0]) || '').trim();
    const nameEn = String((iEn >= 0 ? r[iEn] : r[1]) || nameAr).trim();
    if (!nameAr && !nameEn) continue;
    const specialty = iSpec >= 0 ? String(r[iSpec] || '').trim() : '';
    const username = iUser >= 0 ? String(r[iUser] || '').trim() : '';
    const password = iPass >= 0 ? String(r[iPass] || '').trim() : '';

    const ex = state.teachers.find(
      (t) =>
        (idVal && t.id === idVal) ||
        (username && String(t.username || '').toLowerCase() === username.toLowerCase()) ||
        (nameAr && t.nameAr === nameAr) ||
        (nameEn && t.nameEn.toLowerCase() === nameEn.toLowerCase())
    );
    if (ex) {
      ex.nameAr = nameAr || ex.nameAr;
      ex.nameEn = nameEn || ex.nameEn;
      if (specialty) ex.specialty = specialty;
      if (username) ex.username = username;
      if (password) ex.password = password;
      // Sync names on assigned circles
      for (const c of state.circles || []) {
        if (c.teacherId === ex.id) {
          c.teacherAr = ex.nameAr;
          c.teacherEn = ex.nameEn;
        }
      }
      updated++;
    } else {
      state.teachers.push({
        id: idVal || `t_imp_${Date.now()}_${i}`,
        nameAr: nameAr || nameEn,
        nameEn: nameEn || nameAr,
        specialty,
        username: username || `teacher_${state.teachers.length + 1}`,
        password: password || '123',
      });
      added++;
    }
  }
  return { added, updated };
}

export function importCirclesFromRows(state, rows) {
  if (!Array.isArray(rows) || rows.length < 2) return { added: 0, updated: 0 };
  const h = rows[0];
  const iId = findColIndex(h, ['المعرف', 'id']);
  const iAr = findColIndex(h, ['اسم الحلقة بالعربية', 'الحلقة (عربي)', 'اسم الحلقة', 'circle (ar)', 'halaqah (ar)', 'الحلقة', 'circle']);
  const iEn = findColIndex(h, ['اسم الحلقة بالإنجليزية', 'الحلقة (إنجليزي)', 'circle (en)', 'halaqah (en)']);
  const iTeacher = findColIndex(h, ['اسم المعلم', 'المعلم المسؤول', 'المعلم', 'teacher']);

  state.circles = state.circles || [];
  state.teachers = state.teachers || [];
  let added = 0;
  let updated = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const idVal = iId >= 0 ? String(r[iId] || '').trim() : '';
    const nameAr = String((iAr >= 0 ? r[iAr] : r[0]) || '').trim();
    const nameEn = String((iEn >= 0 ? r[iEn] : r[1]) || nameAr).trim();
    if (!nameAr && !nameEn) continue;
    const rawTeacher = iTeacher >= 0 ? String(r[iTeacher] || '').trim() : '';

    let teacher = null;
    if (rawTeacher && rawTeacher !== 'غير معيّن' && rawTeacher.toLowerCase() !== 'unassigned' && rawTeacher !== '—') {
      teacher = state.teachers.find(
        (t) =>
          t.id === rawTeacher ||
          t.nameAr === rawTeacher ||
          t.nameEn.toLowerCase() === rawTeacher.toLowerCase() ||
          String(t.username || '').toLowerCase() === rawTeacher.toLowerCase()
      );
      if (!teacher) {
        teacher = {
          id: `t_auto_${Date.now()}_${i}`,
          nameAr: rawTeacher,
          nameEn: rawTeacher,
          specialty: '',
          username: `teacher_${state.teachers.length + 1}`,
          password: '123',
        };
        state.teachers.push(teacher);
      }
    }

    const ex = state.circles.find(
      (c) =>
        (idVal && c.id === idVal) ||
        (nameAr && c.nameAr === nameAr) ||
        (nameEn && c.nameEn.toLowerCase() === nameEn.toLowerCase())
    );
    if (ex) {
      ex.nameAr = nameAr || ex.nameAr;
      ex.nameEn = nameEn || ex.nameEn;
      if (teacher) {
        ex.teacherId = teacher.id;
        ex.teacherAr = teacher.nameAr;
        ex.teacherEn = teacher.nameEn;
      }
      updated++;
    } else {
      state.circles.push({
        id: idVal || `c_imp_${Date.now()}_${i}`,
        nameAr: nameAr || nameEn,
        nameEn: nameEn || nameAr,
        teacherId: teacher ? teacher.id : '',
        teacherAr: teacher ? teacher.nameAr : '',
        teacherEn: teacher ? teacher.nameEn : '',
      });
      added++;
    }
  }
  return { added, updated };
}

/**
 * Imports students (and creates any new circles automatically) from parsed Excel/CSV rows.
 */
export function importStudentsFromRows(state, rows, { defaultCircleId = '', restrictToCircleIds = null } = {}) {
  if (!Array.isArray(rows) || rows.length < 2) {
    return { added: 0, updated: 0, circlesCreated: 0 };
  }
  const headers = rows[0];
  const idxId = findColIndex(headers, ['المعرف', 'id']);
  const idxNameAr = findColIndex(headers, ['الاسم بالعربية', 'اسم الطالب', 'student (ar)', 'name ar', 'arabic name', 'الطالب']);
  const idxNameEn = findColIndex(headers, ['الاسم بالإنجليزية', 'student (en)', 'name en', 'english name']);
  const idxCircleAr = findColIndex(headers, ['الحلقة', 'اسم الحلقة', 'circle (ar)', 'circle', 'halaqah']);
  const idxCircleEn = findColIndex(headers, ['circle (en)', 'الحلقة بالإنجليزية']);
  const idxStage = findColIndex(headers, ['المرحلة', 'stage', 'level', 'الفئة']);
  const idxUser = findColIndex(headers, ['اسم المستخدم', 'username', 'login']);
  const idxPass = findColIndex(headers, ['كلمة المرور', 'password', 'pass']);
  const idxCurrentJuz = findColIndex(headers, ['الجزء الحالي', 'active juz', 'current juz', 'الجزء']);
  const idxBasePages = findColIndex(headers, ['صفحات الجزء', 'base pages']);
  const idxCompletedJuz = findColIndex(headers, ['الأجزاء المكتملة', 'completed juz']);
  const idxLastPage = findColIndex(headers, ['آخر صفحة', 'last page']);
  const idxParentWa = findColIndex(headers, ['واتساب ولي الأمر', 'parent whatsapp', 'واتساب', 'whatsapp']);
  const idxParentEmail = findColIndex(headers, ['بريد ولي الأمر', 'parent email', 'البريد', 'email']);

  const allowedSet = restrictToCircleIds ? new Set(restrictToCircleIds) : null;
  let added = 0;
  let updated = 0;
  let circlesCreated = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const idVal = idxId >= 0 ? String(r[idxId] || '').trim() : '';
    const nameAr = String((idxNameAr >= 0 ? r[idxNameAr] : r[0]) || '').trim();
    const nameEn = String((idxNameEn >= 0 ? r[idxNameEn] : r[1]) || nameAr).trim();
    if (!nameAr && !nameEn) continue;

    const rawCircle = String((idxCircleAr >= 0 ? r[idxCircleAr] : '') || '').trim();
    const rawCircleEn = String((idxCircleEn >= 0 ? r[idxCircleEn] : rawCircle) || '').trim();
    let circle = state.circles.find(
      (c) =>
        (rawCircle && (c.id === rawCircle || c.nameAr === rawCircle || c.nameEn.toLowerCase() === rawCircle.toLowerCase())) ||
        (rawCircleEn && c.nameEn.toLowerCase() === rawCircleEn.toLowerCase())
    );
    if (!circle && rawCircle && !allowedSet) {
      circle = {
        id: `c_imp_${Date.now()}_${circlesCreated}`,
        nameAr: rawCircle,
        nameEn: rawCircleEn || rawCircle,
        teacherId: '',
        teacherAr: '',
        teacherEn: '',
      };
      state.circles.push(circle);
      circlesCreated++;
    }
    let circleId = circle ? circle.id : (defaultCircleId || state.circles[0]?.id || '');
    if (allowedSet && !allowedSet.has(circleId)) {
      circleId = defaultCircleId && allowedSet.has(defaultCircleId) ? defaultCircleId : ([...allowedSet][0] || circleId);
    }

    const stage = normalizeStage(idxStage >= 0 ? r[idxStage] : 'primary');
    const username = idxUser >= 0 ? String(r[idxUser] || '').trim() : '';
    const password = idxPass >= 0 ? String(r[idxPass] || '').trim() : '';
    const currentJuzRaw = Number(idxCurrentJuz >= 0 ? r[idxCurrentJuz] : 30);
    const currentJuz = currentJuzRaw >= 1 && currentJuzRaw <= 30 ? Math.round(currentJuzRaw) : 30;
    const basePagesRaw = Number(idxBasePages >= 0 ? r[idxBasePages] : 0);
    const currentJuzBasePages = Number.isFinite(basePagesRaw) && basePagesRaw >= 0 ? basePagesRaw : 0;
    const lastPageRaw = Number(idxLastPage >= 0 ? r[idxLastPage] : 0);
    const lastRecitationPage = lastPageRaw >= 1 && lastPageRaw <= 604 ? Math.round(lastPageRaw) : 0;
    const parentWhatsapp = idxParentWa >= 0 ? String(r[idxParentWa] || '').trim() : '';
    const parentEmail = idxParentEmail >= 0 ? String(r[idxParentEmail] || '').trim() : '';
    const completedJuz =
      idxCompletedJuz >= 0 && r[idxCompletedJuz]
        ? String(r[idxCompletedJuz])
            .split(/[,،\s]+/)
            .map((x) => Number(x))
            .filter((n) => n >= 1 && n <= 30)
        : [];

    const existing = state.students.find(
      (s) =>
        (idVal && s.id === idVal) ||
        s.nameAr === nameAr ||
        (nameEn && s.nameEn.toLowerCase() === nameEn.toLowerCase())
    );
    if (existing) {
      if (allowedSet && !allowedSet.has(existing.circleId)) continue;
      existing.nameAr = nameAr || existing.nameAr;
      existing.nameEn = nameEn || existing.nameEn;
      if (circleId && (!allowedSet || allowedSet.has(circleId))) existing.circleId = circleId;
      existing.stage = stage;
      if (username) existing.username = username;
      if (password) existing.password = password;
      existing.currentJuz = currentJuz;
      if (idxBasePages >= 0) existing.currentJuzBasePages = currentJuzBasePages;
      if (lastRecitationPage > 0) existing.lastRecitationPage = lastRecitationPage;
      if (parentWhatsapp) existing.parentWhatsapp = parentWhatsapp;
      if (parentEmail) existing.parentEmail = parentEmail;
      if (completedJuz.length > 0) existing.completedJuz = Array.from(new Set(completedJuz));
      updated++;
    } else {
      state.students.push({
        id: idVal || `st_imp_${Date.now()}_${i}`,
        nameAr: nameAr || nameEn,
        nameEn: nameEn || nameAr,
        circleId,
        stage,
        username: username || `st${(Date.now() % 10000)}${i}`,
        password: password || '123',
        parentWhatsapp,
        parentEmail,
        lastRecitationPage,
        completedJuz: Array.from(new Set(completedJuz)),
        currentJuz,
        currentJuzBasePages,
      });
      added++;
    }
  }

  return { added, updated, circlesCreated };
}

export function importSessionsFromRows(state, rows) {
  if (!Array.isArray(rows) || rows.length < 2) return { added: 0 };
  const h = rows[0];
  const iDate = findColIndex(h, ['التاريخ', 'date']);
  const iStudent = findColIndex(h, ['الطالب', 'student']);
  const iType = findColIndex(h, ['نوع التسميع', 'type']);
  const iSurahNum = findColIndex(h, ['رقم السورة', 'surah #', 'surah num']);
  const iSurah = findColIndex(h, ['السورة', 'surah']);
  const iStart = findColIndex(h, ['من صفحة', 'start page']);
  const iEnd = findColIndex(h, ['إلى صفحة', 'end page']);
  const iPages = findColIndex(h, ['الصفحات', 'pages']);
  const iJuz = findColIndex(h, ['الجزء', 'juz']);
  const iGap = findColIndex(h, ['فتح', 'نسيان', 'memory gap']);
  const iLink = findColIndex(h, ['ربط', 'linkage']);
  const iTaj = findColIndex(h, ['تجويد', 'tajweed']);
  const iSelf = findColIndex(h, ['تصحيح ذاتي', 'self']);
  const iNotes = findColIndex(h, ['ملاحظات', 'notes']);

  state.sessions = state.sessions || [];
  let added = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const date = String((iDate >= 0 ? r[iDate] : '') || '').trim();
    const rawStudent = String((iStudent >= 0 ? r[iStudent] : '') || '').trim();
    if (!date || !rawStudent) continue;
    const st = state.students.find(
      (s) => s.id === rawStudent || s.nameAr === rawStudent || s.nameEn.toLowerCase() === rawStudent.toLowerCase()
    );
    if (!st) continue;

    let surahNum = Number(iSurahNum >= 0 ? r[iSurahNum] : 0);
    if (!surahNum && iSurah >= 0) {
      const m = String(r[iSurah] || '').match(/^(\d+)/);
      if (m) surahNum = Number(m[1]);
    }
    if (!surahNum || surahNum < 1 || surahNum > 114) surahNum = 1;

    const startPage = Math.max(1, Math.min(604, Number(iStart >= 0 ? r[iStart] : 1) || 1));
    const endPage = Math.max(startPage, Math.min(604, Number(iEnd >= 0 ? r[iEnd] : startPage) || startPage));
    const pagesRecited = Math.max(0.25, Number(iPages >= 0 ? r[iPages] : endPage - startPage + 1) || 1);
    const juz = Math.max(1, Math.min(30, Number(iJuz >= 0 ? r[iJuz] : st.currentJuz || 30) || 30));
    const type = normalizeSessionType(iType >= 0 ? r[iType] : 'hifz');
    const mistakes = {
      memoryGap: Math.max(0, Number(iGap >= 0 ? r[iGap] : 0) || 0),
      linkage: Math.max(0, Number(iLink >= 0 ? r[iLink] : 0) || 0),
      tajweed: Math.max(0, Number(iTaj >= 0 ? r[iTaj] : 0) || 0),
      selfCorrection: Math.max(0, Number(iSelf >= 0 ? r[iSelf] : 0) || 0),
    };
    const notes = iNotes >= 0 ? String(r[iNotes] || '').trim() : '';

    const dup = state.sessions.some(
      (s) =>
        s.studentId === st.id &&
        s.date === date &&
        s.surahNum === surahNum &&
        s.startPage === startPage &&
        s.endPage === endPage
    );
    if (dup) continue;

    state.sessions.unshift({
      id: `sess_imp_${Date.now()}_${i}`,
      studentId: st.id,
      date,
      type,
      surahNum,
      startPage,
      endPage,
      pagesRecited,
      juz,
      mistakes,
      notes,
      syncStatus: 'synced',
    });
    added++;
  }
  return { added };
}

export function importAttendanceFromRows(state, rows) {
  if (!Array.isArray(rows) || rows.length < 2) return { added: 0, updated: 0 };
  const h = rows[0];
  const iDate = findColIndex(h, ['التاريخ', 'date']);
  const iStudent = findColIndex(h, ['الطالب', 'student']);
  const iStatus = findColIndex(h, ['الحالة', 'status']);

  state.attendance = state.attendance || [];
  let added = 0;
  let updated = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const date = String((iDate >= 0 ? r[iDate] : '') || '').trim();
    const rawStudent = String((iStudent >= 0 ? r[iStudent] : '') || '').trim();
    if (!date || !rawStudent) continue;
    const st = state.students.find(
      (s) => s.id === rawStudent || s.nameAr === rawStudent || s.nameEn.toLowerCase() === rawStudent.toLowerCase()
    );
    if (!st) continue;
    const status = normalizeAttendanceStatus(iStatus >= 0 ? r[iStatus] : 'present');
    const ex = state.attendance.find((a) => a.studentId === st.id && a.date === date);
    if (ex) {
      ex.status = status;
      updated++;
    } else {
      state.attendance.unshift({
        id: `att_imp_${Date.now()}_${i}`,
        studentId: st.id,
        date,
        status,
        syncStatus: 'synced',
      });
      added++;
    }
  }
  return { added, updated };
}

/**
 * Imports a full multi-sheet workbook (Teachers -> Circles -> Students -> Sessions -> Attendance)
 * OR a complete JSON backup into `state`.
 */
export function importWorkbookToState(
  state,
  parsed,
  { replaceAll = false, defaultCircleId = '', restrictToCircleIds = null, studentsOnly = false } = {}
) {
  const stats = {
    teachersAdded: 0,
    teachersUpdated: 0,
    circlesAdded: 0,
    circlesUpdated: 0,
    studentsAdded: 0,
    studentsUpdated: 0,
    sessionsAdded: 0,
    attendanceAdded: 0,
    archiveAdded: 0,
  };

  if (parsed?.kind === 'json' && parsed.data) {
    const d = parsed.data;
    if (d.supervisor && d.supervisor.username) state.supervisor = { ...state.supervisor, ...d.supervisor };

    if (replaceAll) {
      if (Array.isArray(d.supervisors)) state.supervisors = d.supervisors.map((s) => ({ ...s, regions: [...(s.regions || [])] }));
      if (Array.isArray(d.teachers)) {
        state.teachers = d.teachers.map((t) => ({ ...t }));
        stats.teachersUpdated = state.teachers.length;
      }
      if (Array.isArray(d.circles)) {
        state.circles = d.circles.map((c) => ({ ...c, teacherIds: [...(c.teacherIds || [])], subgroupTeachers: c.subgroupTeachers ? { ...c.subgroupTeachers } : undefined }));
        stats.circlesUpdated = state.circles.length;
      }
      if (Array.isArray(d.students)) {
        state.students = d.students.map((s) => ({ ...s, completedJuz: [...(s.completedJuz || [])], mushafMistakes: s.mushafMistakes ? JSON.parse(JSON.stringify(s.mushafMistakes)) : {} }));
        stats.studentsUpdated = state.students.length;
      }
      if (Array.isArray(d.sessions)) {
        state.sessions = d.sessions.map((sess) => ({ ...sess, mistakes: { ...(sess.mistakes || {}) }, markedAyahs: { ...(sess.markedAyahs || {}) }, ayahErrors: Array.isArray(sess.ayahErrors) ? sess.ayahErrors.map((e) => ({ ...e })) : [] }));
        stats.sessionsAdded = state.sessions.length;
      }
      if (Array.isArray(d.exams)) state.exams = d.exams.map((e) => ({ ...e }));
      if (Array.isArray(d.requests)) state.requests = d.requests.map((r) => ({ ...r }));
      if (Array.isArray(d.reportLogs)) state.reportLogs = d.reportLogs.map((l) => ({ ...l }));
      if (Array.isArray(d.attendance)) {
        state.attendance = d.attendance.map((a) => ({ ...a }));
        stats.attendanceAdded = state.attendance.length;
      }
      if (Array.isArray(d.archivedStudents)) {
        state.archivedStudents = d.archivedStudents.map((a) => JSON.parse(JSON.stringify(a)));
        stats.archiveAdded = state.archivedStudents.length;
      }
      if (d.backupSettings && typeof d.backupSettings === 'object') {
        state.backupSettings = { ...(state.backupSettings || {}), ...d.backupSettings };
      }
      if (Array.isArray(d.backupLogs)) state.backupLogs = d.backupLogs.map((b) => ({ ...b }));
      if (d.updatedAt) state.updatedAt = d.updatedAt;
      if (d.revision) state.revision = Number(d.revision) || state.revision;
      return stats;
    }

    if (Array.isArray(d.supervisors)) {
      state.supervisors = state.supervisors || [];
      for (const sup of d.supervisors) {
        const ex = state.supervisors.find((x) => x.id === sup.id || (sup.username && x.username?.toLowerCase() === sup.username.toLowerCase()));
        if (ex) Object.assign(ex, sup);
        else state.supervisors.push({ ...sup });
      }
    }
    if (Array.isArray(d.teachers)) {
      for (const tr of d.teachers) {
        const ex = state.teachers.find((x) => x.id === tr.id || (tr.username && x.username === tr.username));
        if (ex) { Object.assign(ex, tr); stats.teachersUpdated++; }
        else { state.teachers.push({ ...tr }); stats.teachersAdded++; }
      }
    }
    if (Array.isArray(d.circles)) {
      for (const c of d.circles) {
        const ex = state.circles.find((x) => x.id === c.id || x.nameAr === c.nameAr);
        if (ex) { Object.assign(ex, c); stats.circlesUpdated++; }
        else { state.circles.push({ ...c }); stats.circlesAdded++; }
      }
    }
    if (Array.isArray(d.students)) {
      for (const s of d.students) {
        const ex = state.students.find((x) => x.id === s.id || x.nameAr === s.nameAr);
        if (ex) { Object.assign(ex, s); stats.studentsUpdated++; }
        else { state.students.push({ ...s }); stats.studentsAdded++; }
      }
    }
    if (Array.isArray(d.sessions)) {
      for (const sess of d.sessions) {
        if (!state.sessions.some((x) => x.id === sess.id)) {
          state.sessions.push({ ...sess });
          stats.sessionsAdded++;
        }
      }
    }
    if (Array.isArray(d.exams)) {
      state.exams = state.exams || [];
      for (const ex of d.exams) {
        if (!state.exams.some((x) => x.id === ex.id)) state.exams.push({ ...ex });
      }
    }
    if (Array.isArray(d.requests)) {
      state.requests = state.requests || [];
      for (const req of d.requests) {
        if (!state.requests.some((x) => x.id === req.id)) state.requests.push({ ...req });
      }
    }
    if (Array.isArray(d.attendance)) {
      for (const att of d.attendance) {
        if (!state.attendance.some((x) => x.studentId === att.studentId && x.date === att.date)) {
          state.attendance.push({ ...att });
          stats.attendanceAdded++;
        }
      }
    }
    if (Array.isArray(d.archivedStudents)) {
      state.archivedStudents = state.archivedStudents || [];
      for (const arch of d.archivedStudents) {
        if (!state.archivedStudents.some((x) => x.archiveId === arch.archiveId)) {
          state.archivedStudents.push({ ...arch });
          stats.archiveAdded++;
        }
      }
    }
    if (d.backupSettings && typeof d.backupSettings === 'object') {
      state.backupSettings = { ...(state.backupSettings || {}), ...d.backupSettings };
    }
    return stats;
  }

  const sheets = parsed?.sheets || [];
  const buckets = { teachers: [], circles: [], students: [], sessions: [], attendance: [], archive: [] };
  for (const sh of sheets) {
    if (!sh.rows || sh.rows.length < 2) continue;
    const kind = detectSheetKind(sh.name, sh.rows[0]);
    buckets[kind].push(sh.rows);
  }

  // Import in dependency order: Teachers -> Circles -> Students -> Sessions -> Attendance
  if (!studentsOnly) {
    for (const rows of buckets.teachers) {
      const r = importTeachersFromRows(state, rows);
      stats.teachersAdded += r.added;
      stats.teachersUpdated += r.updated;
    }
    for (const rows of buckets.circles) {
      const r = importCirclesFromRows(state, rows);
      stats.circlesAdded += r.added;
      stats.circlesUpdated += r.updated;
    }
  }
  for (const rows of buckets.students) {
    const r = importStudentsFromRows(state, rows, { defaultCircleId, restrictToCircleIds });
    stats.studentsAdded += r.added;
    stats.studentsUpdated += r.updated;
    stats.circlesAdded += r.circlesCreated;
  }
  for (const rows of buckets.sessions) {
    const r = importSessionsFromRows(state, rows);
    stats.sessionsAdded += r.added;
  }
  for (const rows of buckets.attendance) {
    const r = importAttendanceFromRows(state, rows);
    stats.attendanceAdded += r.added;
  }

  return stats;
}

/**
 * Builds a ready-to-fill 3-sheet Excel template (Teachers, Halaqahs/Circles, Students).
 */
export function buildTemplateSheets(lang = 'ar') {
  const isAr = lang === 'ar';
  const teachersRows = isAr
    ? [
        ['الاسم بالعربية', 'الاسم بالإنجليزية', 'الإجازة / التخصص', 'اسم المستخدم', 'كلمة المرور'],
        ['الشيخ سلمان العجمي', 'Sheikh Salman Al-Ajmi', 'إجازة برواية حفص', 'salman', '123'],
        ['الأستاذة نورة الدوسري', 'Ustadha Noura Al-Dosari', 'إجازة في التجويد', 'noura', '123'],
      ]
    : [
        ['Teacher (AR)', 'Teacher (EN)', 'Specialty / Ijazah', 'Username', 'Password'],
        ['الشيخ سلمان العجمي', 'Sheikh Salman Al-Ajmi', 'Hafs Ijazah', 'salman', '123'],
        ['الأستاذة نورة الدوسري', 'Ustadha Noura Al-Dosari', 'Tajweed Ijazah', 'noura', '123'],
      ];

  const circlesRows = isAr
    ? [
        ['اسم الحلقة بالعربية', 'اسم الحلقة بالإنجليزية', 'المعلم المسؤول'],
        ['حلقة عمر بن الخطاب', 'Umar ibn Al-Khattab Circle', 'الشيخ سلمان العجمي'],
        ['حلقة عائشة أم المؤمنين', 'Aishah Circle', 'الأستاذة نورة الدوسري'],
      ]
    : [
        ['Circle (AR)', 'Circle (EN)', 'Assigned Teacher'],
        ['حلقة عمر بن الخطاب', 'Umar ibn Al-Khattab Circle', 'Sheikh Salman Al-Ajmi'],
        ['حلقة عائشة أم المؤمنين', 'Aishah Circle', 'Ustadha Noura Al-Dosari'],
      ];

  const studentsRows = isAr
    ? [
        ['الاسم بالعربية', 'الاسم بالإنجليزية', 'الحلقة', 'المرحلة', 'اسم المستخدم', 'كلمة المرور', 'الجزء الحالي', 'الأجزاء المكتملة'],
        ['خالد فهد السبيعي', 'Khalid Fahad Al-Subaie', 'حلقة عمر بن الخطاب', '1. ابتدائي', 'khalid', '123', 30, ''],
        ['أنس ناصر الدوسري', 'Anas Nasser Al-Dosari', 'حلقة عمر بن الخطاب', '2. متوسط', 'anas', '123', 28, '30, 29'],
        ['معاذ علي المالكي', 'Muadh Ali Al-Malki', 'حلقة عائشة أم المؤمنين', '3. ثانوي+جامعة', 'muadh', '123', 25, '30, 29, 28, 27, 26'],
      ]
    : [
        ['Student (AR)', 'Student (EN)', 'Circle', 'Stage', 'Username', 'Password', 'Current Juz', 'Completed Juz'],
        ['خالد فهد السبيعي', 'Khalid Fahad Al-Subaie', 'Umar ibn Al-Khattab Circle', '1. Primary', 'khalid', '123', 30, ''],
        ['أنس ناصر الدوسري', 'Anas Nasser Al-Dosari', 'Umar ibn Al-Khattab Circle', '2. Intermediate', 'anas', '123', 28, '30, 29'],
        ['معاذ علي المالكي', 'Muadh Ali Al-Malki', 'Aishah Circle', '3. High School + University', 'muadh', '123', 25, '30, 29, 28, 27, 26'],
      ];

  return [
    { name: isAr ? 'المعلمون' : 'Teachers', rows: teachersRows, rtl: isAr },
    { name: isAr ? 'الحلقات' : 'Circles', rows: circlesRows, rtl: isAr },
    { name: isAr ? 'الطلاب' : 'Students', rows: studentsRows, rtl: isAr },
  ];
}

export function buildTemplateWorkbookXlsx(lang = 'ar') {
  return buildWorkbookXlsx(buildTemplateSheets(lang));
}

/**
 * Builds all 6 data sheets (Teachers, Circles, Students, Recitations, Attendance, Archive).
 */
export function buildFullSheets(state, summary, getCircle, getTeacherName, getSurahName, lang = 'ar') {
  const isAr = lang === 'ar';

  const teachersRows = [
    isAr
      ? ['المعرف', 'الاسم بالعربية', 'الاسم بالإنجليزية', 'الإجازة / التخصص', 'اسم المستخدم', 'كلمة المرور']
      : ['ID', 'Teacher (AR)', 'Teacher (EN)', 'Specialty / Ijazah', 'Username', 'Password'],
  ];
  for (const tr of state.teachers || []) {
    teachersRows.push([tr.id, tr.nameAr, tr.nameEn, tr.specialty || '', tr.username || '', tr.password || '']);
  }

  const circlesRows = [
    isAr
      ? ['المعرف', 'اسم الحلقة بالعربية', 'اسم الحلقة بالإنجليزية', 'المعلم المسؤول', '1. ابتدائي', '2. متوسط', '3. ثانوي+جامعة', 'الإجمالي']
      : ['ID', 'Circle (AR)', 'Circle (EN)', 'Assigned Teacher', '1. Primary', '2. Intermediate', '3. High School + Uni', 'Total'],
  ];
  for (const c of state.circles || []) {
    const sts = (state.students || []).filter((s) => s.circleId === c.id);
    circlesRows.push([
      c.id,
      c.nameAr,
      c.nameEn,
      getTeacherName(c),
      sts.filter((s) => (s.stage || 'primary') === 'primary').length,
      sts.filter((s) => s.stage === 'intermediate').length,
      sts.filter((s) => s.stage === 'secondary_uni').length,
      sts.length,
    ]);
  }

  const studentsRows = [
    isAr
      ? ['المعرف', 'الاسم بالعربية', 'الاسم بالإنجليزية', 'الحلقة', 'المرحلة', 'اسم المستخدم', 'كلمة المرور', 'الجزء الحالي', 'صفحات الجزء', 'الأجزاء المكتملة', 'آخر صفحة مسمّعة', 'درجة الإتقان %', 'كثافة الأخطاء', 'الوتيرة الأسبوعية', 'توقع ختم الجزء', 'الحضور %', 'النقاط']
      : ['ID', 'Student (AR)', 'Student (EN)', 'Circle', 'Stage', 'Username', 'Password', 'Current Juz', 'Base Pages', 'Completed Juz', 'Last Page', 'Mastery %', 'Error Density', 'Weekly Pace', 'Est. Completion', 'Attendance %', 'Points'],
  ];
  for (const { student, analytics } of summary.perStudent) {
    const c = getCircle(student.circleId);
    studentsRows.push([
      student.id,
      student.nameAr,
      student.nameEn,
      isAr ? c.nameAr : c.nameEn,
      getStageLabel(student.stage, lang),
      student.username || '',
      student.password || '',
      analytics.activeJuz.num,
      student.currentJuzBasePages || 0,
      (student.completedJuz || []).join(', '),
      student.lastRecitationPage || '',
      analytics.overallMasteryScore,
      analytics.overallErrorDensity,
      analytics.weeklyPace,
      analytics.estimatedCompletionDate || analytics.completionStatus,
      analytics.attendanceRate,
      analytics.points,
    ]);
  }

  const typeLabel = (tp) =>
    isAr
      ? tp === 'murajaah_far' ? 'مراجعة بعيدة' : tp === 'murajaah_near' ? 'مراجعة قريبة' : 'حفظ جديد'
      : tp === 'murajaah_far' ? 'Far Review' : tp === 'murajaah_near' ? 'Near Review' : 'New Hifz';

  const sessionsRows = [
    isAr
      ? ['التاريخ', 'الطالب', 'نوع التسميع', 'رقم السورة', 'السورة', 'من صفحة', 'إلى صفحة', 'الصفحات', 'الجزء', 'فتح (0.85)', 'ربط (0.50)', 'تجويد (0.25)', 'تصحيح ذاتي (0.05)', 'مواضع الآيات', 'ملاحظات']
      : ['Date', 'Student', 'Type', 'Surah #', 'Surah', 'Start Page', 'End Page', 'Pages', 'Juz', 'Memory Gap', 'Linkage', 'Tajweed', 'Self-Correction', 'Marked Ayahs', 'Notes'],
  ];
  for (const s of state.sessions || []) {
    const st = (state.students || []).find((x) => x.id === s.studentId);
    const markedSummary = Object.entries(s.markedAyahs || {}).map(([k, v]) => `${k}:${v}`).join(', ');
    sessionsRows.push([
      s.date,
      st ? (isAr ? st.nameAr : st.nameEn) : s.studentId,
      typeLabel(s.type),
      s.surahNum,
      getSurahName(s.surahNum),
      s.startPage,
      s.endPage,
      s.pagesRecited,
      s.juz || 30,
      s.mistakes?.memoryGap || 0,
      s.mistakes?.linkage || 0,
      s.mistakes?.tajweed || 0,
      s.mistakes?.selfCorrection || 0,
      markedSummary,
      s.notes || '',
    ]);
  }

  const attLabel = (st) =>
    isAr
      ? st === 'present' ? 'حاضر' : st === 'late' ? 'متأخر' : st === 'excused' ? 'بعذر' : 'غائب'
      : st;

  const attendanceRows = [
    isAr ? ['التاريخ', 'الطالب', 'الحالة'] : ['Date', 'Student', 'Status'],
  ];
  for (const a of state.attendance || []) {
    const st = (state.students || []).find((x) => x.id === a.studentId);
    attendanceRows.push([a.date, st ? (isAr ? st.nameAr : st.nameEn) : a.studentId, attLabel(a.status)]);
  }

  const archiveRows = [
    isAr
      ? ['الاسم بالعربية', 'الاسم بالإنجليزية', 'الحلقة السابقة', 'المرحلة', 'تاريخ الأرشفة', 'السبب', 'عدد الجلسات المحفوظة', 'الإتقان %', 'الأجزاء المكتملة', 'النقاط']
      : ['Student (AR)', 'Student (EN)', 'Previous Circle', 'Stage', 'Archived Date', 'Reason', 'Saved Sessions', 'Mastery %', 'Completed Juz', 'Points'],
  ];
  for (const arch of state.archivedStudents || []) {
    archiveRows.push([
      arch.student.nameAr,
      arch.student.nameEn,
      isAr ? arch.circleNameAr : arch.circleNameEn,
      getStageLabel(arch.student.stage, lang),
      (arch.archivedAt || '').slice(0, 10),
      arch.reason || '',
      (arch.sessions || []).length,
      arch.summary?.overallMasteryScore ?? 0,
      (arch.student.completedJuz || []).join(', '),
      arch.summary?.points ?? 0,
    ]);
  }

  return [
    { name: isAr ? 'المعلمون' : 'Teachers', rows: teachersRows, rtl: isAr },
    { name: isAr ? 'الحلقات' : 'Circles', rows: circlesRows, rtl: isAr },
    { name: isAr ? 'الطلاب' : 'Students', rows: studentsRows, rtl: isAr },
    { name: isAr ? 'سجل التسميع' : 'Recitations', rows: sessionsRows, rtl: isAr },
    { name: isAr ? 'الحضور' : 'Attendance', rows: attendanceRows, rtl: isAr },
    { name: isAr ? 'الأرشيف' : 'Archive', rows: archiveRows, rtl: isAr },
  ];
}

export function buildFullWorkbookXlsx(state, summary, getCircle, getTeacherName, getSurahName, lang = 'ar') {
  return buildWorkbookXlsx(buildFullSheets(state, summary, getCircle, getTeacherName, getSurahName, lang));
}

// ---------------- MICROSOFT WORD (.DOCX) EXPORT & IMPORT ----------------

/**
 * Generates a genuine OOXML Microsoft Word (.docx) document as Uint8Array with RTL Arabic table support.
 * Compatible with Microsoft Word, Google Docs, Apple Pages, LibreOffice, and re-importable back into Itqan.
 */
export function buildWordDocx({ title = '', subtitle = '', tables = [], rtl = true } = {}) {
  const safeTables = Array.isArray(tables) ? tables : [];
  const bidiPPr = rtl ? '<w:bidi/><w:jc w:val="right"/>' : '<w:jc w:val="left"/>';
  const rPrFont = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>';
  const rtlRun = rtl ? '<w:rtl/>' : '';

  const buildPara = (text, { bold = false, size = 22, color = '1F2937', spaceAfter = 120 } = {}) =>
    `<w:p><w:pPr>${bidiPPr}<w:spacing w:after="${spaceAfter}"/></w:pPr>` +
    `<w:r><w:rPr>${rPrFont}${rtlRun}${bold ? '<w:b/><w:bCs/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>` +
    `<w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r></w:p>`;

  const buildTableXml = (tbl) => {
    const rows = tbl.rows || [];
    if (rows.length === 0) return '';
    const headingXml = tbl.heading ? buildPara(tbl.heading, { bold: true, size: 26, color: '0F6E56', spaceAfter: 100 }) : '';
    const trXml = rows
      .map((row, rIdx) => {
        const isHeader = rIdx === 0;
        const fill = isHeader ? '0F6E56' : rIdx % 2 === 1 ? 'FFFFFF' : 'F4F8F6';
        const txtColor = isHeader ? 'FFFFFF' : '1F2937';
        const cells = (row || [])
          .map((cellVal) => {
            const cellText = String(cellVal ?? '');
            return (
              `<w:tc><w:tcPr>` +
              `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` +
              `<w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar>` +
              `</w:tcPr>` +
              `<w:p><w:pPr>${bidiPPr}<w:spacing w:after="0"/></w:pPr>` +
              `<w:r><w:rPr>${rPrFont}${rtlRun}${isHeader ? '<w:b/><w:bCs/>' : ''}<w:color w:val="${txtColor}"/><w:sz w:val="${isHeader ? 20 : 19}"/><w:szCs w:val="${isHeader ? 20 : 19}"/></w:rPr>` +
              `<w:t xml:space="preserve">${xmlEsc(cellText)}</w:t></w:r></w:p></w:tc>`
            );
          })
          .join('');
        return `<w:tr>${isHeader ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells}</w:tr>`;
      })
      .join('');

    return (
      headingXml +
      `<w:tbl><w:tblPr>` +
      `<w:tblW w:w="0" w:type="auto"/>` +
      `${rtl ? '<w:bidiVisual/>' : ''}` +
      `<w:tblBorders>` +
      `<w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>` +
      `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>` +
      `<w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>` +
      `<w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>` +
      `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>` +
      `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>` +
      `</w:tblBorders>` +
      `</w:tblPr>${trXml}</w:tbl>` +
      `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr></w:p>`
    );
  };

  const bodyParts = [];
  if (title) bodyParts.push(buildPara(title, { bold: true, size: 32, color: '0F6E56', spaceAfter: 80 }));
  if (subtitle) bodyParts.push(buildPara(subtitle, { bold: false, size: 20, color: '475569', spaceAfter: 180 }));
  for (const tbl of safeTables) bodyParts.push(buildTableXml(tbl));

  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${bodyParts.join('')}` +
    `<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>` +
    `</w:body></w:document>`;

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;

  const docRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;

  return buildZip([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'word/_rels/document.xml.rels', content: docRels },
    { name: 'word/document.xml', content: documentXml },
  ]);
}

/**
 * Extracts all tables from a Microsoft Word (.docx) OOXML archive into workbook-style sheets.
 */
export async function parseWordDocxTables(arrayBuffer) {
  const files = await readZipEntries(arrayBuffer);
  const docXml = files['word/document.xml'];
  if (!docXml) return [];

  const sheets = [];
  const tblRegex = /<w:tbl\b[\s\S]*?<\/w:tbl>/g;
  let tblMatch;
  let idx = 1;
  while ((tblMatch = tblRegex.exec(docXml)) !== null) {
    const tblXml = tblMatch[0];
    const rows = [];
    const trRegex = /<w:tr\b[\s\S]*?<\/w:tr>/g;
    let trMatch;
    while ((trMatch = trRegex.exec(tblXml)) !== null) {
      const trXml = trMatch[0];
      const row = [];
      const tcRegex = /<w:tc\b[\s\S]*?<\/w:tc>/g;
      let tcMatch;
      while ((tcMatch = tcRegex.exec(trXml)) !== null) {
        const tcXml = tcMatch[0];
        const paraTexts = [];
        const pRegex = /<w:p\b[\s\S]*?<\/w:p>/g;
        let pMatch;
        while ((pMatch = pRegex.exec(tcXml)) !== null) {
          const runs = [];
          const tRegex = /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g;
          let tMatch;
          while ((tMatch = tRegex.exec(pMatch[0])) !== null) {
            runs.push(xmlUnesc(tMatch[1]));
          }
          const line = runs.join('').trim();
          if (line) paraTexts.push(line);
        }
        row.push(paraTexts.join(' ').trim());
      }
      if (row.some((c) => c !== '')) rows.push(row);
    }
    if (rows.length >= 2) {
      sheets.push({ name: `WordTable${idx++}`, rows });
    }
  }
  return sheets;
}

/**
 * Parses HTML-based Word (.doc / .html) tables into workbook-style sheets.
 */
export function parseHtmlDocTables(htmlText) {
  const clean = String(htmlText || '');
  const sheets = [];
  const tblRegex = /<table\b[\s\S]*?<\/table>/gi;
  let tblMatch;
  let idx = 1;
  while ((tblMatch = tblRegex.exec(clean)) !== null) {
    const rows = [];
    const trRegex = /<tr\b[\s\S]*?<\/tr>/gi;
    let trMatch;
    while ((trMatch = trRegex.exec(tblMatch[0])) !== null) {
      const row = [];
      const cellRegex = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi;
      let cellMatch;
      while ((cellMatch = cellRegex.exec(trMatch[0])) !== null) {
        const plain = xmlUnesc(cellMatch[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim());
        row.push(plain);
      }
      if (row.some((c) => c !== '')) rows.push(row);
    }
    if (rows.length >= 2) {
      sheets.push({ name: `WordTable${idx++}`, rows });
    }
  }
  return sheets;
}

/**
 * Builds Teacher-scoped student sheets (Students, Recitations, Attendance) for Excel or Word export.
 */
export function buildTeacherStudentSheets(students, sessions, attendance, calcStudentAnalytics, getCircle, getSurahName, lang = 'ar') {
  const isAr = lang === 'ar';
  const studentList = Array.isArray(students) ? students : [];
  const studentIds = new Set(studentList.map((s) => s.id));

  const studentsRows = [
    isAr
      ? ['الاسم بالعربية', 'الاسم بالإنجليزية', 'الحلقة', 'المرحلة', 'الجزء الحالي', 'آخر صفحة', 'الإتقان %', 'الحضور %', 'اسم المستخدم', 'كلمة المرور', 'واتساب ولي الأمر', 'بريد ولي الأمر']
      : ['Student (AR)', 'Student (EN)', 'Circle', 'Stage', 'Active Juz', 'Last Page', 'Mastery %', 'Attendance %', 'Username', 'Password', 'Parent WhatsApp', 'Parent Email'],
  ];
  for (const st of studentList) {
    const an = calcStudentAnalytics(st, sessions, attendance);
    const c = getCircle(st.circleId);
    studentsRows.push([
      st.nameAr,
      st.nameEn,
      isAr ? c.nameAr : c.nameEn,
      getStageLabel(st.stage, lang),
      an.activeJuz.num,
      st.lastRecitationPage || '',
      an.overallMasteryScore,
      an.attendanceRate,
      st.username || '',
      st.password || '',
      st.parentWhatsapp || st.whatsapp || '',
      st.parentEmail || st.email || '',
    ]);
  }

  const typeLabel = (tp) =>
    isAr
      ? tp === 'murajaah_far' ? 'مراجعة بعيدة' : tp === 'murajaah_near' ? 'مراجعة قريبة' : 'حفظ جديد'
      : tp === 'murajaah_far' ? 'Far Review' : tp === 'murajaah_near' ? 'Near Review' : 'New Hifz';

  const sessionsRows = [
    isAr
      ? ['التاريخ', 'الطالب', 'نوع التسميع', 'رقم السورة', 'السورة', 'من صفحة', 'إلى صفحة', 'الصفحات', 'الجزء', 'فتح (0.85)', 'ربط (0.50)', 'تجويد (0.25)', 'تصحيح ذاتي (0.05)', 'ملاحظات']
      : ['Date', 'Student', 'Type', 'Surah #', 'Surah', 'Start Page', 'End Page', 'Pages', 'Juz', 'Memory Gap', 'Linkage', 'Tajweed', 'Self-Correction', 'Notes'],
  ];
  for (const s of (sessions || []).filter((x) => studentIds.has(x.studentId))) {
    const st = studentList.find((x) => x.id === s.studentId);
    sessionsRows.push([
      s.date,
      st ? (isAr ? st.nameAr : st.nameEn) : s.studentId,
      typeLabel(s.type),
      s.surahNum,
      getSurahName(s.surahNum),
      s.startPage,
      s.endPage,
      s.pagesRecited,
      s.juz || 30,
      s.mistakes?.memoryGap || 0,
      s.mistakes?.linkage || 0,
      s.mistakes?.tajweed || 0,
      s.mistakes?.selfCorrection || 0,
      s.notes || '',
    ]);
  }

  const attLabel = (st) =>
    isAr
      ? st === 'present' ? 'حاضر' : st === 'late' ? 'متأخر' : st === 'excused' ? 'بعذر' : 'غائب'
      : st;

  const attendanceRows = [
    isAr ? ['التاريخ', 'الطالب', 'الحالة'] : ['Date', 'Student', 'Status'],
  ];
  for (const a of (attendance || []).filter((x) => studentIds.has(x.studentId))) {
    const st = studentList.find((x) => x.id === a.studentId);
    attendanceRows.push([a.date, st ? (isAr ? st.nameAr : st.nameEn) : a.studentId, attLabel(a.status)]);
  }

  return [
    { name: isAr ? 'الطلاب' : 'Students', rows: studentsRows, rtl: isAr },
    { name: isAr ? 'سجل التسميع' : 'Recitations', rows: sessionsRows, rtl: isAr },
    { name: isAr ? 'الحضور' : 'Attendance', rows: attendanceRows, rtl: isAr },
  ];
}

export function buildTeacherStudentsWordDocx({ title, subtitle, sheets, lang = 'ar' }) {
  const isAr = lang === 'ar';
  const tables = (sheets || [])
    .filter((sh) => Array.isArray(sh.rows) && sh.rows.length > 0)
    .map((sh) => ({ heading: sh.name, rows: sh.rows }));
  return buildWordDocx({ title, subtitle, tables, rtl: isAr });
}

