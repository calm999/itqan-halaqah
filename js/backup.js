// Permanent file & GitHub DB persistence + automated end-of-day backup & email helpers
import { APP_CONFIG } from './app-config.js?v=26';

const GITHUB_DB_CONFIG_KEY = APP_CONFIG.githubConfigKey;

export const GITHUB_BACKUP_WORKFLOW_YAML = `name: Daily Itqan DB Email Backup

on:
  schedule:
    - cron: '0 18 * * *' # 21:00 Asia/Riyadh (UTC+3)
  workflow_dispatch:

jobs:
  backup-and-email:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - name: Send daily backup email & archive snapshot
        env:
          BACKUP_RECIPIENT_EMAIL: \${{ secrets.BACKUP_RECIPIENT_EMAIL }}
          SMTP_HOST: \${{ secrets.SMTP_HOST }}
          SMTP_PORT: \${{ secrets.SMTP_PORT }}
          SMTP_USER: \${{ secrets.SMTP_USER }}
          SMTP_PASS: \${{ secrets.SMTP_PASS }}
          SUPABASE_URL: \${{ secrets.SUPABASE_URL }}
          SUPABASE_ANON_KEY: \${{ secrets.SUPABASE_ANON_KEY }}
          SYNC_ROOM: \${{ secrets.SYNC_ROOM }}
        run: python3 scripts/send_daily_backup.py
`;

export function getLocalTodayDateStr(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isFileSystemAccessSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof window.showSaveFilePicker === 'function' &&
    typeof window.showOpenFilePicker === 'function'
  );
}

export function serializeDatabaseJson(state) {
  const clean = {
    ...(state || {}),
    syncQueue: [],
    exportedAt: new Date().toISOString(),
  };
  return JSON.stringify(clean, null, 2);
}

export async function writeToLinkedDatabaseFile(handle, state, { requestPermission = false } = {}) {
  if (!handle) return { ok: false, reason: 'no_handle' };
  try {
    let perm = typeof handle.queryPermission === 'function'
      ? await handle.queryPermission({ mode: 'readwrite' })
      : 'granted';
    if (perm !== 'granted' && requestPermission && typeof handle.requestPermission === 'function') {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted') {
      return { ok: false, reason: 'permission_required', fileName: handle.name || 'itqan-database.json' };
    }
    const writable = await handle.createWritable();
    await writable.write(serializeDatabaseJson(state));
    await writable.close();
    return { ok: true, fileName: handle.name || 'itqan-database.json', writtenAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, reason: err?.message || 'write_failed', fileName: handle.name || 'itqan-database.json' };
  }
}

export async function linkPermanentDatabaseFile(state) {
  if (!isFileSystemAccessSupported()) {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: 'itqan-database.json',
      types: [
        {
          description: 'Itqan Database JSON',
          accept: { 'application/json': ['.json'] },
        },
      ],
    });
    const writeRes = await writeToLinkedDatabaseFile(handle, state, { requestPermission: true });
    if (!writeRes.ok) return writeRes;
    return { ok: true, handle, fileName: handle.name || 'itqan-database.json' };
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, reason: 'aborted' };
    return { ok: false, reason: err?.message || 'link_failed' };
  }
}

export async function openPermanentDatabaseFile() {
  if (!isFileSystemAccessSupported()) {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    const [handle] = await window.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: 'Itqan Database JSON',
          accept: { 'application/json': ['.json'] },
        },
      ],
    });
    if (!handle) return { ok: false, reason: 'aborted' };
    const perm = typeof handle.requestPermission === 'function'
      ? await handle.requestPermission({ mode: 'readwrite' })
      : 'granted';
    const file = await handle.getFile();
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.students)) {
      return { ok: false, reason: 'invalid_schema' };
    }
    return {
      ok: true,
      handle,
      writable: perm === 'granted',
      fileName: handle.name || file.name || 'itqan-database.json',
      state: parsed,
    };
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, reason: 'aborted' };
    return { ok: false, reason: err?.message || 'open_failed' };
  }
}

// -------- GitHub Repository JSON Persistence --------

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function sanitizeGithubDbConfig(cfg) {
  const defaultOwner = APP_CONFIG.repoOwner || 'calm999';
  const defaultRepo = APP_CONFIG.repoName || 'itqan2';
  const rawOwner = String(cfg?.owner || defaultOwner).trim().replace(/^https?:\/\/github\.com\//i, '').split('/')[0].trim() || defaultOwner;
  let rawRepo = String(cfg?.repo || defaultRepo).trim().replace(/^https?:\/\/github\.com\//i, '');
  if (rawRepo.includes('/')) {
    const parts = rawRepo.split('/').map((x) => x.trim()).filter(Boolean);
    if (parts.length >= 2 && parts[0].toLowerCase() === rawOwner.toLowerCase()) {
      rawRepo = parts[1];
    } else if (parts.length >= 1) {
      rawRepo = parts[0];
    }
  }
  const cleanRepo = rawRepo.replace(/\.git$/i, '').trim() || defaultRepo;
  const cleanBranch = String(cfg?.branch || 'main').trim() || 'main';
  const cleanPath = String(cfg?.path || 'data/itqan-db.json').replace(/^\/+/, '').trim() || 'data/itqan-db.json';
  const cleanToken = String(cfg?.token || '')
    .trim()
    .replace(/^[("'<\s]+|[)"'>\s]+$/g, '')
    .replace(/\s+/g, '');
  return {
    owner: rawOwner,
    repo: cleanRepo,
    branch: cleanBranch,
    path: cleanPath,
    token: cleanToken,
    autoPush: Boolean(cfg?.autoPush),
  };
}

export function loadGithubDbConfig() {
  const defaults = {
    owner: APP_CONFIG.repoOwner || 'calm999',
    repo: APP_CONFIG.repoName || 'itqan2',
    branch: 'main',
    path: 'data/itqan-db.json',
    token: '',
    autoPush: false,
  };
  try {
    const raw = localStorage.getItem(GITHUB_DB_CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return sanitizeGithubDbConfig({ ...defaults, ...(parsed || {}) });
  } catch {
    return defaults;
  }
}

export function saveGithubDbConfig(cfg) {
  const merged = sanitizeGithubDbConfig({ ...loadGithubDbConfig(), ...(cfg || {}) });
  try {
    localStorage.setItem(GITHUB_DB_CONFIG_KEY, JSON.stringify(merged));
  } catch {}
  return merged;
}

export function clearGithubDbConfig() {
  try {
    localStorage.removeItem(GITHUB_DB_CONFIG_KEY);
  } catch {}
}

export function shouldApplyRemoteState(localState, remoteState) {
  if (!remoteState || !Array.isArray(remoteState.students)) return false;
  if (!localState) return true;
  const localIsSeed = Boolean(localState.isDemoSeed);
  const remoteIsSeed = Boolean(remoteState.isDemoSeed);
  if (remoteIsSeed && !localIsSeed) return false;
  if (localIsSeed && !remoteIsSeed) return true;

  const remoteTs = String(remoteState.updatedAt || remoteState.exportedAt || '');
  const localTs = String(localState.updatedAt || localState.exportedAt || '');
  if (remoteTs && localTs && remoteTs !== localTs) {
    return remoteTs > localTs;
  }
  const remoteRev = Number(remoteState.revision) || 0;
  const localRev = Number(localState.revision) || 0;
  return remoteRev > localRev;
}

export async function loadDefaultCloudConfigFile(url = './data/cloud-config.json') {
  try {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const cfg = await res.json();
    if (cfg && cfg.enabled !== false && cfg.url && cfg.anonKey) {
      const defRoom = APP_CONFIG.defaultRoomId || 'itqan2_main';
      return {
        url: String(cfg.url).trim().replace(/\/+$/, ''),
        anonKey: String(cfg.anonKey).trim(),
        roomId: String(cfg.roomId || defRoom).trim() || defRoom,
        enabled: true,
      };
    }
  } catch {}
  return null;
}

export async function pullStateFromGithub(cfg) {
  const { owner, repo, branch, path, token } = sanitizeGithubDbConfig(cfg);
  if (!owner || !repo || !path) {
    return { ok: false, reason: 'missing_config' };
  }

  // When authenticated with a token, use GitHub Contents API (zero CDN delay, immediate read-after-write).
  if (token) {
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
    };
    const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`;
    const res = await fetch(url, { headers, cache: 'no-store' });
    if (res.status === 404) {
      return { ok: true, found: false, sha: '' };
    }
    if (!res.ok) {
      return { ok: false, reason: `HTTP ${res.status}`, status: res.status };
    }
    const data = await res.json();
    const text = base64ToUtf8(data.content || '');
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.students)) {
      return { ok: false, reason: 'invalid_schema' };
    }
    return {
      ok: true,
      found: true,
      sha: data.sha || '',
      updatedAt: parsed.updatedAt || parsed.exportedAt || '',
      state: parsed,
    };
  }

  // Public read-only mode (no token required — works on every teacher/student phone & browser)
  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${path}?t=${Date.now()}`;
  const candidates = [rawUrl, `./${path}?t=${Date.now()}`];
  for (const candidateUrl of candidates) {
    try {
      const res = await fetch(candidateUrl, { cache: 'no-store' });
      if (res.status === 404) continue;
      if (!res.ok) continue;
      const parsed = await res.json();
      if (parsed && Array.isArray(parsed.students)) {
        return {
          ok: true,
          found: true,
          sha: '',
          updatedAt: parsed.updatedAt || parsed.exportedAt || '',
          state: parsed,
          source: candidateUrl.startsWith('https://raw.') ? 'github-raw' : 'pages-static',
        };
      }
    } catch {}
  }
  return { ok: true, found: false, sha: '' };
}

export async function pushStateToGithub(cfg, state) {
  const { owner, repo, branch, path, token } = sanitizeGithubDbConfig(cfg);
  if (!owner || !repo || !path || !token) {
    return { ok: false, reason: 'missing_token_or_repo' };
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}`;

  const attemptPut = async () => {
    let existingSha = '';
    try {
      const headRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`, { headers, cache: 'no-store' });
      if (headRes.ok) {
        const existing = await headRes.json();
        existingSha = existing.sha || '';
      }
    } catch {}

    const contentJson = serializeDatabaseJson(state);
    const body = {
      message: `backup(db): save itqan-database (${getLocalTodayDateStr()}, rev ${state?.revision || 1})`,
      content: utf8ToBase64(contentJson),
      branch,
    };
    if (existingSha) body.sha = existingSha;

    return fetch(apiUrl, {
      method: 'PUT',
      headers,
      cache: 'no-store',
      body: JSON.stringify(body),
    });
  };

  let res = await attemptPut();
  if (res.status === 409) {
    res = await attemptPut();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return { ok: false, reason: errText || `HTTP ${res.status}`, status: res.status };
  }
  const out = await res.json();
  return {
    ok: true,
    sha: out?.content?.sha || '',
    commitUrl: out?.commit?.html_url || '',
    updatedAt: state?.updatedAt || new Date().toISOString(),
  };
}

// -------- Daily Backup & End-of-Day Email Scheduler --------

export function isEndOfDayBackupDue(state, now = new Date()) {
  const settings = state?.backupSettings;
  if (!settings || settings.autoEodEnabled === false) return false;
  const today = getLocalTodayDateStr(now);
  if (settings.lastBackupDate === today) return false;

  const timeStr = String(settings.eodTime || '21:00').trim();
  const [hhStr, mmStr] = timeStr.split(':');
  const targetMinutes = (Math.max(0, Math.min(23, Number(hhStr) || 21)) * 60) + Math.max(0, Math.min(59, Number(mmStr) || 0));
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return nowMinutes >= targetMinutes;
}

export function buildDailyBackupEmailSummary(state, lang = 'ar') {
  const isAr = lang === 'ar';
  const today = getLocalTodayDateStr();
  const students = state?.students || [];
  const sessions = state?.sessions || [];
  const circles = state?.circles || [];
  const teachers = state?.teachers || [];
  const exams = state?.exams || [];
  const todaySessions = sessions.filter((s) => s.date === today);
  const todayPages = todaySessions.reduce((sum, s) => sum + (Number(s.pagesRecited) || 0), 0);
  const totalPages = sessions.reduce((sum, s) => sum + (Number(s.pagesRecited) || 0), 0);
  const totalMarkedMistakes = students.reduce((sum, st) => {
    const pagesMap = st.mushafMistakes || {};
    return sum + Object.values(pagesMap).reduce((pSum, entries) => pSum + Object.keys(entries || {}).length, 0);
  }, 0);

  const filename = `itqan-daily-backup-${today}.json`;
  const jsonContent = serializeDatabaseJson(state);

  const subject = isAr
    ? `النسخة الاحتياطية اليومية لقاعدة بيانات إتقان — ${today}`
    : `Itqan Daily Database Backup — ${today}`;

  const lines = isAr
    ? [
        `السلام عليكم ورحمة الله وبركاته،`,
        ``,
        `التقرير والنسخة الاحتياطية اليومية لمنصة إتقان لحلقات التحفيظ (${today}):`,
        `- إجمالي الحلقات: ${circles.length}`,
        `- إجمالي المعلمين: ${teachers.length}`,
        `- إجمالي الطلاب النشطين: ${students.length} (المؤرشفين: ${(state?.archivedStudents || []).length})`,
        `- إجمالي جلسات التسميع: ${sessions.length} (${totalPages.toFixed(1)} صفحة)`,
        `- جلسات اليوم (${today}): ${todaySessions.length} جلسة (${todayPages.toFixed(1)} صفحة)`,
        `- الاختبارات المسجلة: ${exams.length}`,
        `- مواضع أخطاء المصحف المحفوظة للمتابعة: ${totalMarkedMistakes}`,
        `- رقم مراجعة قاعدة البيانات: ${state?.revision || 1}`,
        ``,
        `ملف النسخة الاحتياطية المرفق/المحفوظ: ${filename}`,
        `تم حفظ النسخة أيضاً محلياً في المتصفح (IndexedDB + 14 يوم استعادة تلقائية).`,
      ]
    : [
        `Assalamu Alaikum,`,
        ``,
        `Daily Itqan Quran Circle Database Backup Summary (${today}):`,
        `- Total Circles: ${circles.length}`,
        `- Total Teachers: ${teachers.length}`,
        `- Active Students: ${students.length} (Archived: ${(state?.archivedStudents || []).length})`,
        `- Total Recitation Sessions: ${sessions.length} (${totalPages.toFixed(1)} pages)`,
        `- Today's Sessions (${today}): ${todaySessions.length} sessions (${todayPages.toFixed(1)} pages)`,
        `- Recorded Exams: ${exams.length}`,
        `- Saved Mushaf Ayah Mistakes Tracked: ${totalMarkedMistakes}`,
        `- Database Revision: ${state?.revision || 1}`,
        ``,
        `Backup JSON File: ${filename}`,
        `Also stored locally in IndexedDB with rolling 14-day recovery snapshots.`,
      ];

  return {
    today,
    filename,
    subject,
    body: lines.join('\n'),
    jsonContent,
    stats: {
      circlesCount: circles.length,
      teachersCount: teachers.length,
      studentsCount: students.length,
      sessionsCount: sessions.length,
      todaySessionsCount: todaySessions.length,
      todayPages,
      totalPages,
      totalMarkedMistakes,
    },
  };
}

export function buildMailtoBackupUrl({ recipientEmail = '', subject = '', body = '' }) {
  const email = encodeURIComponent(String(recipientEmail || '').trim());
  const sub = encodeURIComponent(subject);
  const safeBody = body.length > 1600 ? `${body.slice(0, 1560)}...` : body;
  return `mailto:${email}?subject=${sub}&body=${encodeURIComponent(safeBody)}`;
}

export async function sendBackupViaWebhookOrEmailJS(state, lang = 'ar') {
  const settings = state?.backupSettings || {};
  const summary = buildDailyBackupEmailSummary(state, lang);
  const method = settings.deliveryMethod || 'mailto';
  const recipientEmail = String(settings.recipientEmail || '').trim();

  if (method === 'webhook' && settings.webhookUrl) {
    const res = await fetch(settings.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'itqan_daily_backup',
        date: summary.today,
        recipientEmail,
        subject: summary.subject,
        summaryText: summary.body,
        filename: summary.filename,
        stats: summary.stats,
        database: JSON.parse(summary.jsonContent),
      }),
    });
    if (!res.ok) {
      throw new Error(`Webhook HTTP ${res.status}`);
    }
    return { ok: true, method: 'webhook', summary };
  }

  if (method === 'emailjs' && settings.emailJsServiceId && settings.emailJsTemplateId && settings.emailJsPublicKey) {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: settings.emailJsServiceId,
        template_id: settings.emailJsTemplateId,
        user_id: settings.emailJsPublicKey,
        template_params: {
          to_email: recipientEmail,
          subject: summary.subject,
          message: summary.body,
          backup_date: summary.today,
          backup_filename: summary.filename,
          backup_json: summary.jsonContent,
        },
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`EmailJS HTTP ${res.status}: ${txt}`);
    }
    return { ok: true, method: 'emailjs', summary };
  }

  return {
    ok: true,
    method: 'mailto',
    summary,
    mailtoUrl: buildMailtoBackupUrl({
      recipientEmail,
      subject: summary.subject,
      body: summary.body,
    }),
  };
}

export function recordBackupLog(state, { date, method, recipientEmail, status, details = '' }) {
  if (!state) return;
  const nowIso = new Date().toISOString();
  const today = date || getLocalTodayDateStr();
  state.backupSettings = {
    ...(state.backupSettings || {}),
    lastBackupDate: today,
    lastBackupSentAt: nowIso,
    lastBackupStatus: status || 'sent',
  };
  const entry = {
    id: `bak_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    date: today,
    sentAt: nowIso,
    method: method || state.backupSettings.deliveryMethod || 'mailto',
    recipientEmail: recipientEmail || state.backupSettings.recipientEmail || '',
    status: status || 'sent',
    details: String(details || ''),
  };
  state.backupLogs = [entry, ...(state.backupLogs || [])].slice(0, 50);
  return entry;
}
