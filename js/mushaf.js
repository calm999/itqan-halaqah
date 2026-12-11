// Full 604-page Uthmanic Madinah Mushaf loader, diacritic-insensitive Ayah search, and SHA-256 file verifier

export const EXPECTED_QURAN_SHA256 =
  'C2FA8D93A7C4F689B58EB32756E1AE56CD1B7CE4826F63E09723BE8B092224FB';

let cachedMushaf = null;

/**
 * Strips Arabic diacritics (tashkeel) and normalizes alef/ta-marbuta for fast Arabic Quran search.
 */
export function normalizeArabicForSearch(text) {
  return String(text || '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ـ/g, '')
    .trim();
}

export async function loadMushafData(url = './data/quran-pages.json') {
  if (cachedMushaf) return cachedMushaf;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error('Failed to load Quran pages dataset');
  cachedMushaf = await resp.json();
  return cachedMushaf;
}

export function setCustomMushafData(mushafObj) {
  cachedMushaf = mushafObj;
}

export function getPageAyahs(mushaf, pageNum) {
  if (!mushaf || !mushaf.pages) return [];
  const p = Math.max(1, Math.min(604, Math.round(Number(pageNum) || 1)));
  return mushaf.pages[String(p)] || mushaf.pages[p] || [];
}

/**
 * Searches across all 6,236 Ayahs (diacritic-insensitive) and returns up to `limit` matches.
 */
export function searchQuranAyahs(mushaf, query, limit = 30) {
  const q = normalizeArabicForSearch(query);
  if (!mushaf || !mushaf.pages || q.length < 2) return [];
  const results = [];
  for (let p = 1; p <= 604; p++) {
    const ayahs = mushaf.pages[String(p)] || [];
    for (const [surahNum, ayahNum, text] of ayahs) {
      if (normalizeArabicForSearch(text).includes(q)) {
        results.push({ page: p, surahNum, ayahNum, text });
        if (results.length >= limit) return results;
      }
    }
  }
  return results;
}

/**
 * Computes real SHA-256 hex digest of an ArrayBuffer using Web Crypto API.
 */
export async function computeSha256Hex(arrayBuffer) {
  const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuffer);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/**
 * Parses a user-uploaded Quran JSON file (supports King Fahd Complex Hafs JSON array,
 * AlQuran.cloud format, or our compact pages format) and verifies its SHA-256 fingerprint.
 */
export async function verifyAndParseUploadedQuran(arrayBuffer) {
  const sha256 = await computeSha256Hex(arrayBuffer);
  const matchesExpected = sha256 === EXPECTED_QURAN_SHA256;
  const text = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer)).replace(/^\uFEFF/, '');

  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { sha256, matchesExpected, loaded: false, mushaf: null };
  }

  // Case 1: Already in compact pages format
  if (parsed && parsed.pages && parsed.pages['1']) {
    return { sha256, matchesExpected, loaded: true, mushaf: parsed };
  }

  // Case 2: King Fahd Complex hafsData JSON array: [{ sora, aya_no, page, aya_text, ... }]
  if (Array.isArray(parsed) && parsed.length > 100 && (parsed[0].aya_text || parsed[0].text)) {
    const pages = {};
    let totalAyahs = 0;
    for (const row of parsed) {
      const p = Number(row.page || row.page_no || 1);
      const sNum = Number(row.sora || row.sura_no || row.surah || 1);
      const aNum = Number(row.aya_no || row.ayah || row.numberInSurah || 1);
      const txt = String(row.aya_text || row.aya_text_emlaey || row.text || '');
      if (!pages[p]) pages[p] = [];
      pages[p].push([sNum, aNum, txt]);
      totalAyahs++;
    }
    return {
      sha256,
      matchesExpected,
      loaded: true,
      mushaf: {
        v: 1,
        source: matchesExpected ? 'King Fahd Complex Verified File (SHA-256 Matched)' : 'Custom Uploaded Quran File',
        totalSurahs: 114,
        totalAyahs,
        totalPages: Object.keys(pages).length,
        pages,
      },
    };
  }

  // Case 3: AlQuran.cloud { data: { surahs: [...] } }
  if (parsed?.data?.surahs && Array.isArray(parsed.data.surahs)) {
    const pages = {};
    let totalAyahs = 0;
    for (const s of parsed.data.surahs) {
      for (const a of s.ayahs || []) {
        const p = Number(a.page || 1);
        if (!pages[p]) pages[p] = [];
        pages[p].push([s.number, a.numberInSurah, a.text]);
        totalAyahs++;
      }
    }
    return {
      sha256,
      matchesExpected,
      loaded: true,
      mushaf: { v: 1, source: 'Uploaded Uthmanic JSON', totalSurahs: parsed.data.surahs.length, totalAyahs, totalPages: Object.keys(pages).length, pages },
    };
  }

  return { sha256, matchesExpected, loaded: false, mushaf: null };
}

// ---------------- QURAN AUDIO RECITATION & LOCAL FOLDER LINKING ----------------

export const QURAN_RECITERS = [
  { id: 'hudhaifi_local', nameAr: 'الشيخ علي الحذيفي (محلي محمّل — 64k)', nameEn: 'Sheikh Ali Al-Hudhaifi (Local Downloaded — 64k)', baseUrl: './audio/hudhaifi-46/', fallbackUrl: 'https://dl.suratmp3.com/mp3/reciter/46/64/', ayahBaseUrl: 'https://everyayah.com/data/Hudhaify_64kbps/' },
  { id: 'hudhaifi_64', nameAr: 'الشيخ علي الحذيفي — حفص (suratmp3 64k)', nameEn: 'Sheikh Ali Al-Hudhaifi — Hafs (suratmp3 64k)', baseUrl: 'https://dl.suratmp3.com/mp3/reciter/46/64/', ayahBaseUrl: 'https://everyayah.com/data/Hudhaify_64kbps/' },
  { id: 'hudhaifi_128', nameAr: 'الشيخ علي الحذيفي — جودة عالية (128k)', nameEn: 'Sheikh Ali Al-Hudhaifi — High Quality (128k)', baseUrl: 'https://dl.suratmp3.com/mp3/reciter/46/128/', ayahBaseUrl: 'https://everyayah.com/data/Hudhaify_128kbps/' },
  { id: 'local', nameAr: '📁 المجلد المحلي المربوط من جهازك', nameEn: '📁 Linked Local Folder from Device', baseUrl: '', ayahBaseUrl: '' },
  { id: 'afasy', nameAr: 'الشيخ مشاري راشد العفاسي', nameEn: 'Sheikh Mishary Al-Afasy', baseUrl: 'https://server8.mp3quran.net/afs/', ayahBaseUrl: 'https://everyayah.com/data/Alafasy_64kbps/' },
  { id: 'husary', nameAr: 'الشيخ محمود خليل الحصري', nameEn: 'Sheikh Mahmoud Al-Husary', baseUrl: 'https://server13.mp3quran.net/husr/', ayahBaseUrl: 'https://everyayah.com/data/Husary_64kbps/' },
  { id: 'minshawi', nameAr: 'الشيخ محمد صديق المنشاوي', nameEn: 'Sheikh Muhammad Al-Minshawi', baseUrl: 'https://server10.mp3quran.net/minsh/', ayahBaseUrl: 'https://everyayah.com/data/Minshawy_Murattal_128kbps/' },
  { id: 'abdulbasit', nameAr: 'الشيخ عبد الباسط عبد الصمد', nameEn: 'Sheikh Abdulbasit Abdussamad', baseUrl: 'https://server7.mp3quran.net/basit/', ayahBaseUrl: 'https://everyayah.com/data/Abdul_Basit_Murattal_64kbps/' },
];

const ARABIC_INDIC_DIGITS = { '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9' };

function normalizeDigits(str) {
  return String(str || '').replace(/[٠-٩]/g, (d) => ARABIC_INDIC_DIGITS[d] || d);
}

/**
 * Matches an audio file name (e.g. "001.mp3", "036_Yasin.mp3", "سورة الفاتحة.mp3", "٠٠٢.mp3")
 * to its Surah number (1..114). Returns null if no match.
 */
export function matchAudioFileToSurah(fileName, surahsList = []) {
  const baseRaw = String(fileName || '').split(/[\\/]/).pop().replace(/\.[^.]+$/, '').trim();
  if (!baseRaw) return null;
  const base = normalizeDigits(baseRaw);

  // 1. Leading number 001..114 (e.g. "001", "001_Al-Fatihah", "114 - الناس")
  const lead = base.match(/^0*(\d{1,3})(?:\b|[\s._-]|$)/);
  if (lead) {
    const n = Number(lead[1]);
    if (n >= 1 && n <= 114) return n;
  }

  // 2. Any 3-digit Surah number 001..114 anywhere in name (e.g. "surah_036", "alafasy-112")
  const embedded3 = base.match(/(?:^|\D)0*(\d{3})(?:\D|$)/);
  if (embedded3) {
    const n = Number(embedded3[1]);
    if (n >= 1 && n <= 114) return n;
  }

  // 3. Match by Arabic or English Surah name (exact match first, then longest >=3-char substring)
  const normAr = normalizeArabicForSearch(base.replace(/سورة/g, '').trim());
  const normEn = base.toLowerCase().replace(/[^a-z]/g, '');
  const normList = surahsList.map((s) => ({
    num: s.num || s.number,
    ar: normalizeArabicForSearch(s.nameAr || s.ar || ''),
    en: String(s.nameEn || s.en || '').toLowerCase().replace(/[^a-z]/g, ''),
  }));
  for (const s of normList) {
    if ((s.ar && normAr && normAr === s.ar) || (s.en && normEn && normEn === s.en)) return s.num;
  }
  const byLen = normList.slice().sort((a, b) => b.ar.length - a.ar.length);
  for (const s of byLen) {
    if (s.ar.length >= 3 && normAr && normAr.includes(s.ar)) return s.num;
    if (s.en.length >= 4 && normEn && normEn.includes(s.en)) return s.num;
  }

  // 4. Last resort: any standalone 1-3 digit number 1..114
  const anyNum = base.match(/(?:^|\D)0*(\d{1,3})(?:\D|$)/);
  if (anyNum) {
    const n = Number(anyNum[1]);
    if (n >= 1 && n <= 114) return n;
  }

  return null;
}

/**
 * Maps an uploaded local folder/FileList of audio files to Surah numbers 1..114.
 */
export function mapAudioFilesToSurahs(fileList, surahsList = [], prevMap = null) {
  if (prevMap) {
    for (const item of Object.values(prevMap)) {
      if (item?.url && typeof URL !== 'undefined' && URL.revokeObjectURL) {
        try { URL.revokeObjectURL(item.url); } catch {}
      }
    }
  }
  const map = {};
  let totalFiles = 0;
  let folderName = '';
  const files = Array.from(fileList || []);
  for (const file of files) {
    const name = file.name || '';
    const isAudio =
      (file.type && file.type.startsWith('audio/')) ||
      /\.(mp3|m4a|ogg|wav|opus|aac|flac|webm)$/i.test(name);
    if (!isAudio) continue;
    totalFiles++;
    if (!folderName && file.webkitRelativePath) {
      folderName = file.webkitRelativePath.split('/')[0] || '';
    }
    const surahNum = matchAudioFileToSurah(name, surahsList);
    if (surahNum && !map[surahNum]) {
      const url = typeof Blob !== 'undefined' && file instanceof Blob && typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : `local://${name}`;
      map[surahNum] = { url, name, size: file.size || 0 };
    }
  }
  return { map, matchedCount: Object.keys(map).length, totalFiles, folderName };
}

export function getSurahAudioSource(surahNum, reciterId, localAudioMap = {}) {
  const n = Math.max(1, Math.min(114, Math.round(Number(surahNum) || 1)));
  if (reciterId === 'local') {
    const item = localAudioMap?.[n];
    return item ? { url: item.url, fallbackUrl: '', downloadUrl: item.url, label: item.name, isLocal: true } : null;
  }
  const rec = QURAN_RECITERS.find((r) => r.id === reciterId) || QURAN_RECITERS[0];
  if (!rec || !rec.baseUrl) {
    const item = localAudioMap?.[n];
    return item ? { url: item.url, fallbackUrl: '', downloadUrl: item.url, label: item.name, isLocal: true } : null;
  }
  const pad = String(n).padStart(3, '0');
  const url = `${rec.baseUrl}${pad}.mp3`;
  const fallbackUrl = rec.fallbackUrl ? `${rec.fallbackUrl}${pad}.mp3` : '';
  return {
    url,
    fallbackUrl,
    downloadUrl: fallbackUrl || url,
    label: `${pad}.mp3`,
    isLocal: rec.id === 'hudhaifi_local',
  };
}

export function getAyahAudioSource(surahNum, ayahNum, reciterId, allowOnlineFallback = true) {
  const sNum = Math.max(1, Math.min(114, Math.round(Number(surahNum) || 1)));
  const aNum = Math.max(1, Math.round(Number(ayahNum) || 1));
  const rec = QURAN_RECITERS.find((r) => r.id === reciterId) || QURAN_RECITERS[0];
  let base = rec?.ayahBaseUrl || '';
  if (!base) {
    if (!allowOnlineFallback) return null;
    base = 'https://everyayah.com/data/Hudhaify_64kbps/';
  }
  const sss = String(sNum).padStart(3, '0');
  const aaa = String(aNum).padStart(3, '0');
  return {
    url: `${base}${sss}${aaa}.mp3`,
    label: `${sss}${aaa}.mp3`,
    key: `${sNum}:${aNum}`,
    surahNum: sNum,
    ayahNum: aNum,
  };
}

export function getSurahAyahList(mushaf, surahNum) {
  const target = Math.max(1, Math.min(114, Math.round(Number(surahNum) || 1)));
  if (!mushaf || !mushaf.pages) return [];
  const list = [];
  for (let p = 1; p <= 604; p++) {
    const ayahs = mushaf.pages[String(p)] || mushaf.pages[p] || [];
    for (const [sNum, aNum, text] of ayahs) {
      if (Number(sNum) === target) {
        const clean = String(text || '').replace(/^\uFEFF/, '');
        list.push({
          surahNum: Number(sNum),
          ayahNum: Number(aNum),
          page: p,
          key: `${sNum}:${aNum}`,
          text: clean,
          weight: Math.max(12, clean.length),
        });
      }
    }
  }
  return list;
}

export function estimateAyahAtProgress(mushaf, surahNum, progressRatio) {
  const list = getSurahAyahList(mushaf, surahNum);
  if (list.length === 0) return null;
  const ratio = Math.max(0, Math.min(1, Number(progressRatio) || 0));
  if (ratio <= 0) return { surahNum: list[0].surahNum, ayahNum: list[0].ayahNum, page: list[0].page, key: list[0].key };
  if (ratio >= 1) {
    const last = list[list.length - 1];
    return { surahNum: last.surahNum, ayahNum: last.ayahNum, page: last.page, key: last.key };
  }
  const totalWeight = list.reduce((acc, item) => acc + item.weight, 0);
  const targetWeight = ratio * totalWeight;
  let cum = 0;
  for (const item of list) {
    cum += item.weight;
    if (cum > targetWeight) {
      return { surahNum: item.surahNum, ayahNum: item.ayahNum, page: item.page, key: item.key };
    }
  }
  const last = list[list.length - 1];
  return { surahNum: last.surahNum, ayahNum: last.ayahNum, page: last.page, key: last.key };
}

export function estimateProgressForAyah(mushaf, surahNum, ayahNum) {
  const list = getSurahAyahList(mushaf, surahNum);
  if (list.length === 0) return 0;
  const targetAyah = Number(ayahNum) || 1;
  const idx = list.findIndex((item) => item.ayahNum === targetAyah);
  if (idx <= 0) return 0;
  const totalWeight = list.reduce((acc, item) => acc + item.weight, 0);
  if (totalWeight <= 0) return 0;
  let beforeWeight = 0;
  for (let i = 0; i < idx; i++) {
    beforeWeight += list[i].weight;
  }
  const safeOffset = (list[idx]?.weight || 0) * 0.05;
  return Math.max(0, Math.min(0.9999, (beforeWeight + safeOffset) / totalWeight));
}

export function getNextAyahInMushaf(mushaf, pageNum, currentKey, direction = 1) {
  if (!mushaf || !mushaf.pages) return null;
  const dir = direction < 0 ? -1 : 1;
  const p = Math.max(1, Math.min(604, Math.round(Number(pageNum) || 1)));
  const pageAyahs = (mushaf.pages[String(p)] || mushaf.pages[p] || []).map(([s, a]) => ({
    surahNum: Number(s),
    ayahNum: Number(a),
    page: p,
    key: `${s}:${a}`,
  }));

  if (!currentKey) {
    if (pageAyahs.length > 0) return dir > 0 ? pageAyahs[0] : pageAyahs[pageAyahs.length - 1];
    return null;
  }

  let idx = pageAyahs.findIndex((x) => x.key === currentKey);
  if (idx >= 0) {
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < pageAyahs.length) {
      return pageAyahs[nextIdx];
    }
    const nextPage = p + dir;
    if (nextPage < 1 || nextPage > 604) return null;
    const adj = (mushaf.pages[String(nextPage)] || mushaf.pages[nextPage] || []).map(([s, a]) => ({
      surahNum: Number(s),
      ayahNum: Number(a),
      page: nextPage,
      key: `${s}:${a}`,
    }));
    if (adj.length === 0) return null;
    return dir > 0 ? adj[0] : adj[adj.length - 1];
  }

  // Scan all pages if currentKey wasn't on pageNum
  for (let scanP = 1; scanP <= 604; scanP++) {
    const ayahs = mushaf.pages[String(scanP)] || mushaf.pages[scanP] || [];
    const foundIdx = ayahs.findIndex(([s, a]) => `${s}:${a}` === currentKey);
    if (foundIdx >= 0) {
      return getNextAyahInMushaf(mushaf, scanP, currentKey, dir);
    }
  }
  return pageAyahs[0] || null;
}

