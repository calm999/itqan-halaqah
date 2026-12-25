// Live Arabic Quran Recitation Listener, Word-by-Word Alignment & Mistake Correction Engine
// Uses browser-native Web Speech API (ar-SA) + Uthmani-aware phonetic alignment (zero external dependencies)

import { normalizeArabicForSearch } from './mushaf.js?v=26';

// Common Uthmani Rasm -> Modern Standard Arabic speech-to-text equivalents
const UTHMANI_CANONICAL_MAP = {
  الرحمن: 'الرحمان',
  الصلوه: 'الصلاه',
  الصلوت: 'الصلوات',
  الزكوه: 'الزكاه',
  الحيوه: 'الحياه',
  السموت: 'السماوات',
  سموت: 'سماوات',
  العلمين: 'العالمين',
  علمين: 'عالمين',
  ملك: 'مالك',
  الكتب: 'الكتاب',
  كتب: 'كتاب',
  ذالك: 'ذلك',
  ذلك: 'ذلك',
  هذا: 'هذا',
  هذان: 'هذان',
  هولاء: 'هؤلاء',
  اولئك: 'اولئك',
  اوليك: 'اولئك',
  يايها: 'ياايها',
  ياايها: 'ياايها',
  الذي: 'الذي',
  الذين: 'الذين',
  اليل: 'الليل',
  ليل: 'ليل',
  شيا: 'شيئا',
  شئ: 'شي',
  شيء: 'شي',
  داود: 'داوود',
  طاوس: 'طاووس',
  اسحق: 'اسحاق',
  اسمعيل: 'اسماعيل',
  ابرهيم: 'ابراهيم',
  سليمن: 'سليمان',
  لقمن: 'لقمان',
  قران: 'قران',
  القران: 'القران',
  الشيطن: 'الشيطان',
  شيطن: 'شيطان',
  الانسن: 'الانسان',
  انسن: 'انسان',
  باسم: 'بسم',
};

/**
 * Normalizes an Arabic Quran word (Uthmani or speech-to-text) into a canonical skeletal form
 * so speech recognition transcripts align accurately without false positives from Uthmani orthography.
 */
export function normalizeQuranWord(word) {
  let clean = normalizeArabicForSearch(String(word || ''))
    .replace(/[\u0660-\u0669\u06F0-\u06F90-9۝۞۩﴿﴾()\[\]{}.,،؛:!؟\-–—"'«»]/g, '')
    .replace(/[ؤئء]/g, (ch) => (ch === 'ؤ' ? 'و' : ch === 'ئ' ? 'ي' : ''))
    .replace(/\s+/g, '')
    .trim();

  if (!clean) return '';

  // Map common Uthmani spellings directly
  if (UTHMANI_CANONICAL_MAP[clean]) {
    clean = UTHMANI_CANONICAL_MAP[clean];
  } else if (clean.startsWith('و') && UTHMANI_CANONICAL_MAP[clean.slice(1)]) {
    clean = 'و' + UTHMANI_CANONICAL_MAP[clean.slice(1)];
  } else if (clean.startsWith('ب') && UTHMANI_CANONICAL_MAP[clean.slice(1)]) {
    clean = 'ب' + UTHMANI_CANONICAL_MAP[clean.slice(1)];
  } else if (clean.startsWith('ف') && UTHMANI_CANONICAL_MAP[clean.slice(1)]) {
    clean = 'ف' + UTHMANI_CANONICAL_MAP[clean.slice(1)];
  } else if (clean.startsWith('ل') && UTHMANI_CANONICAL_MAP[clean.slice(1)]) {
    clean = 'ل' + UTHMANI_CANONICAL_MAP[clean.slice(1)];
  }

  return clean;
}

/**
 * Splits a Mushaf page's ayahs into a flat indexed word stream for live word-by-word tracking.
 * Each entry: { index, surahNum, ayahNum, key, wordIdxInAyah, isAyahStart, raw, norm }
 */
export function buildPageWordStream(pageAyahs) {
  const words = [];
  let globalIdx = 0;

  for (const [rawSurahNum, rawAyahNum, rawText] of pageAyahs || []) {
    const surahNum = Number(rawSurahNum);
    const ayahNum = Number(rawAyahNum);
    let cleanText = String(rawText || '').replace(/^\uFEFF/, '');
    if (ayahNum === 1 && surahNum !== 1 && surahNum !== 9) {
      cleanText = cleanText.replace(/^بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\s*/, '');
    }
    const rawTokens = cleanText.split(/\s+/).filter(Boolean);
    let ayahWordIdx = 0;
    for (const rawTok of rawTokens) {
      const norm = normalizeQuranWord(rawTok);
      // Skip pure Quranic pause/stop marks (e.g. ۖ ۗ ۚ ۛ ۜ ۩) that aren't spoken words
      if (!norm) continue;
      words.push({
        index: globalIdx++,
        surahNum,
        ayahNum,
        key: `${surahNum}:${ayahNum}`,
        wordIdxInAyah: ayahWordIdx,
        isAyahStart: ayahWordIdx === 0,
        raw: rawTok,
        norm,
      });
      ayahWordIdx++;
    }
  }
  return words;
}

/**
 * Splits an Arabic spoken transcript into normalized word tokens.
 */
export function tokenizeSpokenArabic(transcript) {
  return String(transcript || '')
    .split(/\s+/)
    .map((raw) => ({ raw: raw.trim(), norm: normalizeQuranWord(raw) }))
    .filter((w) => w.norm.length > 0);
}

/**
 * Computes Levenshtein edit distance between two short normalized strings.
 */
export function levenshteinDistance(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

/**
 * Similarity score [0..1] between a spoken Arabic word and an expected Quran word.
 * Tolerates minor alef-omission differences in Uthmani script (e.g. الرحمن vs الرحمان).
 */
export function wordSimilarity(spokenNorm, expectedNorm) {
  if (!spokenNorm || !expectedNorm) return 0;
  if (spokenNorm === expectedNorm) return 1;

  // Strip internal alefs for Uthmani dagger-alef comparison
  const sNoAlef = spokenNorm.replace(/(?!^)ا/g, '');
  const eNoAlef = expectedNorm.replace(/(?!^)ا/g, '');
  if (sNoAlef && sNoAlef === eNoAlef) return 0.95;

  const maxLen = Math.max(spokenNorm.length, expectedNorm.length);
  if (maxLen === 0) return 0;
  const dist = levenshteinDistance(spokenNorm, expectedNorm);
  return Math.max(0, 1 - dist / maxLen);
}

/**
 * Aligns a spoken Arabic transcript against the page word stream starting at `startIndex`.
 * Classifies each expected word and returns structured mistakes compatible with Itqan's 4 weighted mistake types:
 * - memoryGap (0.85): skipped word(s) or totally wrong substitution
 * - linkage (0.50): error at the start of an Ayah (transition between ayahs)
 * - tajweed (0.25): phonetically close mispronunciation / letter confusion (similarity 0.45..0.71)
 * - selfCorrection (0.05): immediate self-correction (wrong word immediately followed by correct word)
 */
export function alignRecitationToPage(pageWords, transcript, { startIndex = 0 } = {}) {
  const safeStart = Math.max(0, Math.min(pageWords.length, Number(startIndex) || 0));
  const spoken = tokenizeSpokenArabic(transcript);
  const wordStates = {}; // index -> { status: 'matched'|'missed'|'tajweed'|'selfCorrection'|'linkage', spokenRaw }
  const mistakes = [];

  let expIdx = safeStart;
  let spkIdx = 0;
  let matchedCount = 0;

  while (spkIdx < spoken.length && expIdx < pageWords.length) {
    const sp = spoken[spkIdx];
    const target = pageWords[expIdx];
    const sim = wordSimilarity(sp.norm, target.norm);

    // 1. Strong match (exact or Uthmani orthographic match)
    if (sim >= 0.72) {
      wordStates[expIdx] = { status: 'matched', spokenRaw: sp.raw };
      matchedCount++;
      expIdx++;
      spkIdx++;
      continue;
    }

    // 2. Check if user self-corrected on the VERY next spoken word (sp[spkIdx] wrong, sp[spkIdx+1] matches target!)
    if (spkIdx + 1 < spoken.length) {
      const nextSpSim = wordSimilarity(spoken[spkIdx + 1].norm, target.norm);
      if (nextSpSim >= 0.72) {
        wordStates[expIdx] = { status: 'selfCorrection', spokenRaw: `${sp.raw} → ${spoken[spkIdx + 1].raw}` };
        matchedCount++;
        mistakes.push({
          id: `err_${target.key}_${target.index}`,
          wordIndex: target.index,
          surahNum: target.surahNum,
          ayahNum: target.ayahNum,
          key: target.key,
          expectedWord: target.raw,
          spokenWord: sp.raw,
          type: 'selfCorrection',
        });
        expIdx++;
        spkIdx += 2;
        continue;
      }
    }

    // 3. Check if user repeated the previous expected word (stutter/self-correction without advancing)
    if (expIdx > safeStart && wordSimilarity(sp.norm, pageWords[expIdx - 1].norm) >= 0.78) {
      spkIdx++;
      continue;
    }

    // 4. Look ahead up to 4 expected words to detect skipped words (memoryGap or linkage at Ayah start)
    let skipOffset = -1;
    for (let look = 1; look <= 4 && expIdx + look < pageWords.length; look++) {
      if (wordSimilarity(sp.norm, pageWords[expIdx + look].norm) >= 0.75) {
        skipOffset = look;
        break;
      }
    }
    if (skipOffset > 0) {
      for (let k = 0; k < skipOffset; k++) {
        const missedWord = pageWords[expIdx + k];
        const mType = missedWord.isAyahStart && missedWord.index > safeStart ? 'linkage' : 'memoryGap';
        wordStates[missedWord.index] = { status: mType === 'linkage' ? 'linkage' : 'missed', spokenRaw: '' };
        mistakes.push({
          id: `err_${missedWord.key}_${missedWord.index}`,
          wordIndex: missedWord.index,
          surahNum: missedWord.surahNum,
          ayahNum: missedWord.ayahNum,
          key: missedWord.key,
          expectedWord: missedWord.raw,
          spokenWord: '',
          type: mType,
        });
      }
      // Match the word they jumped to
      const jumpedTarget = pageWords[expIdx + skipOffset];
      wordStates[jumpedTarget.index] = { status: 'matched', spokenRaw: sp.raw };
      matchedCount++;
      expIdx = expIdx + skipOffset + 1;
      spkIdx++;
      continue;
    }

    // 5. Look ahead 1 expected word + 1 spoken word to see if current spoken word is an in-place substitution
    const nextExpMatchesNextSpk =
      expIdx + 1 < pageWords.length &&
      spkIdx + 1 < spoken.length &&
      wordSimilarity(spoken[spkIdx + 1].norm, pageWords[expIdx + 1].norm) >= 0.72;

    if (sim >= 0.45) {
      // Phonetically close -> Tajweed / letter pronunciation correction
      wordStates[expIdx] = { status: 'tajweed', spokenRaw: sp.raw };
      mistakes.push({
        id: `err_${target.key}_${target.index}`,
        wordIndex: target.index,
        surahNum: target.surahNum,
        ayahNum: target.ayahNum,
        key: target.key,
        expectedWord: target.raw,
        spokenWord: sp.raw,
        type: 'tajweed',
      });
      expIdx++;
      spkIdx++;
      continue;
    }

    if (nextExpMatchesNextSpk || spkIdx === spoken.length - 1) {
      const mType = target.isAyahStart && target.index > safeStart ? 'linkage' : 'memoryGap';
      wordStates[expIdx] = { status: mType === 'linkage' ? 'linkage' : 'missed', spokenRaw: sp.raw };
      mistakes.push({
        id: `err_${target.key}_${target.index}`,
        wordIndex: target.index,
        surahNum: target.surahNum,
        ayahNum: target.ayahNum,
        key: target.key,
        expectedWord: target.raw,
        spokenWord: sp.raw,
        type: mType,
      });
      expIdx++;
      spkIdx++;
      continue;
    }

    // Extra filler/noise word (e.g. "أعوذ بالله" before starting) -> skip spoken token without penalizing
    spkIdx++;
  }

  const processedCount = Math.max(0, expIdx - safeStart);
  const accuracy = processedCount > 0 ? Math.round((matchedCount / processedCount) * 100) : 100;
  const currentWord = pageWords[Math.min(expIdx, pageWords.length - 1)] || null;
  const lastMatchedWord = expIdx > safeStart ? pageWords[expIdx - 1] : pageWords[safeStart] || null;

  // Summarize mistakes by Itqan weighted category and by Ayah key
  const mistakeCounts = { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 };
  const ayahMistakeMap = {};
  const priority = { memoryGap: 4, linkage: 3, tajweed: 2, selfCorrection: 1 };
  for (const err of mistakes) {
    if (mistakeCounts[err.type] !== undefined) mistakeCounts[err.type]++;
    const prev = ayahMistakeMap[err.key];
    if (!prev || (priority[err.type] || 0) > (priority[prev] || 0)) {
      ayahMistakeMap[err.key] = err.type;
    }
  }

  return {
    startIndex: safeStart,
    cursorIndex: expIdx,
    totalWords: pageWords.length,
    processedCount,
    matchedCount,
    accuracy,
    completedPage: pageWords.length > 0 && expIdx >= pageWords.length,
    currentWord,
    lastMatchedWord,
    wordStates,
    mistakes,
    mistakeCounts,
    ayahMistakeMap,
  };
}

/**
 * Checks whether the browser supports the Web Speech Recognition API.
 */
export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * Creates a continuous Arabic (ar-SA) Web Speech Recognition controller with automatic restart
 * on browser silence timeouts so long Quran recitations never cut off mid-page.
 */
export function createSpeechListener({ onTranscript, onStateChange, onError, lang = 'ar-SA' } = {}) {
  let recognition = null;
  let active = false;
  let finalTranscript = '';

  function start(initialTranscript = '') {
    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      if (onError) onError('not_supported');
      return false;
    }
    stop();
    finalTranscript = String(initialTranscript || '').trim();
    active = true;

    const boot = () => {
      if (!active) return;
      recognition = new SpeechRec();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      recognition.onstart = () => {
        if (onStateChange) onStateChange('listening');
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalTranscript = `${finalTranscript} ${text}`.trim();
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }
        const combined = `${finalTranscript} ${interim}`.trim();
        if (onTranscript) onTranscript({ finalTranscript, interim, combined });
      };

      recognition.onerror = (event) => {
        const err = event?.error || 'unknown';
        if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
          active = false;
          if (onStateChange) onStateChange('stopped');
          if (onError) onError(err);
        } else if (err !== 'no-speech' && err !== 'aborted') {
          if (onError) onError(err);
        }
      };

      recognition.onend = () => {
        if (active) {
          // Auto-restart after browser's ~60s continuous speech timeout
          setTimeout(() => {
            if (active) {
              try { boot(); } catch { active = false; if (onStateChange) onStateChange('stopped'); }
            }
          }, 250);
        } else if (onStateChange) {
          onStateChange('stopped');
        }
      };

      try {
        recognition.start();
      } catch (e) {
        active = false;
        if (onError) onError(e?.message || 'start_failed');
        if (onStateChange) onStateChange('stopped');
      }
    };

    boot();
    return true;
  }

  function stop() {
    active = false;
    if (recognition) {
      try { recognition.onend = null; recognition.stop(); } catch {}
      recognition = null;
    }
    if (onStateChange) onStateChange('stopped');
  }

  function resetTranscript() {
    finalTranscript = '';
  }

  return {
    start,
    stop,
    resetTranscript,
    isListening: () => active,
    getFinalTranscript: () => finalTranscript,
  };
}
