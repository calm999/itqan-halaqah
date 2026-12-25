import { JUZ_LIST, SURAHS, getSurah, getSurahsInJuz, pageToJuz } from './quran-data.js?v=26';
import {
  MISTAKE_WEIGHTS,
  calcWeightedMistakes,
  calcErrorDensity,
  calcMasteryScore,
  calcSessionMetrics,
  calcStudentAnalytics,
  calcCircleSummary,
  buildParentSnapshot,
  encodeParentSnapshot,
  decodeParentSnapshot,
  getMasteryBand,
} from './analytics.js?v=26';
import { t, formatDate } from './i18n.js?v=26';
import {
  REGIONS,
  ALL_REGION_IDS,
  PERMISSION_KEYS,
  USER_CATEGORY_ORDER,
  normalizeRegion,
  buildWhatsAppUrl,
  buildMailtoUrl,
  createSeedState,
  normalizeState,
  loadState,
  saveState as saveLocalState,
  enqueueOfflineAction,
  flushSyncQueue,
  authenticateUser,
  getScopedData,
  isSuperiorUser,
  isTopSupervisor,
  isRegionalSupervisor,
  isAdminUser,
  getUserCategoryId,
  getUserCategory,
  hasPermission,
  isTeacherInCircle,
  getSupervisorManagedCircles,
  canManageCircle,
  canEditStudentProgress,
  addSupervisor,
  updateSupervisor,
  deleteSupervisor,
  updateUserCategory,
  resetUserCategories,
  getAllCategorizedUsers,
  updateUserPermissionsAndRole,
  addTeacher,
  updateTeacher,
  deleteTeacher,
  addCircle,
  updateCircle,
  deleteCircle,
  assignSubgroupTeacher,
  moveStudentSubgroup,
  moveStudentCircle,
  addStudent,
  updateStudent,
  deleteStudent,
  restoreArchivedStudent,
  permanentlyDeleteArchivedStudent,
  addExam,
  deleteExam,
  createSupervisorRequest,
  resolveSupervisorRequest,
  recordStudentMushafMistakes,
  clearStudentMushafMistake,
  getStudentMistakePages,
  requestPersistentStorage,
  listDailySnapshots,
  loadDailySnapshot,
  saveDbFileHandle,
  loadDbFileHandle,
  clearDbFileHandle,
} from './storage.js?v=26';
import {
  STAGES,
  getStageLabel,
  buildWorkbookXlsx,
  buildTemplateSheets,
  buildFullSheets,
  buildTeacherStudentSheets,
  buildTeacherStudentsWordDocx,
  parseImportFile,
  importWorkbookToState,
  rowsToTsv,
  bytesToBase64,
} from './excel-io.js?v=26';
import {
  EXPECTED_QURAN_SHA256,
  QURAN_RECITERS,
  loadMushafData,
  setCustomMushafData,
  getPageAyahs,
  searchQuranAyahs,
  verifyAndParseUploadedQuran,
  mapAudioFilesToSurahs,
  getSurahAudioSource,
  getAyahAudioSource,
  getSurahAyahList,
  estimateAyahAtProgress,
  estimateProgressForAyah,
  getNextAyahInMushaf,
} from './mushaf.js?v=26';
import {
  SUPABASE_SETUP_SQL,
  loadCloudConfig,
  saveCloudConfig,
  clearCloudConfig,
  encodeCloudSyncLink,
  decodeCloudSyncToken,
  createCloudSyncController,
} from './cloud-sync.js?v=26';
import {
  GITHUB_BACKUP_WORKFLOW_YAML,
  getLocalTodayDateStr,
  isFileSystemAccessSupported,
  serializeDatabaseJson,
  writeToLinkedDatabaseFile,
  linkPermanentDatabaseFile,
  openPermanentDatabaseFile,
  loadGithubDbConfig,
  saveGithubDbConfig,
  clearGithubDbConfig,
  shouldApplyRemoteState,
  loadDefaultCloudConfigFile,
  pullStateFromGithub,
  pushStateToGithub,
  isEndOfDayBackupDue,
  buildDailyBackupEmailSummary,
  sendBackupViaWebhookOrEmailJS,
  recordBackupLog,
} from './backup.js?v=26';
import {
  normalizeQuranWord,
  buildPageWordStream,
  alignRecitationToPage,
  isSpeechRecognitionSupported,
  createSpeechListener,
} from './recitation-listener.js?v=26';
import { APP_CONFIG } from './app-config.js?v=26';

const APP_VERSION = 'v26';
const AUTH_KEY = APP_CONFIG.authKey;
const IS_LOCAL_HOST = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|::1)$/.test(location.hostname);
const THEME_LIST = [
  { id: 'emerald', color: '#0f6e56' },
  { id: 'sapphire', color: '#1d4ed8' },
  { id: 'amber', color: '#b45309' },
  { id: 'midnight', color: '#0f172a' },
];

function loadSavedAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const ui = {
  lang: localStorage.getItem(APP_CONFIG.langKey) || 'ar',
  theme: localStorage.getItem(APP_CONFIG.themeKey) || 'emerald',
  authUser: loadSavedAuth(),
  loginError: '',
  role: 'supervisor',
  mobileMenuOpen: false,
  simulatedOffline: false,
  selectedStudentId: '',
  parentStudentId: '',
  teacherCircleFilter: '',
  teacherStageFilter: 'all',
  teacherMode: localStorage.getItem(`${APP_CONFIG.projectId}_teacher_mode`) || 'simple', // 'simple' | 'advanced'
  simpleForm: {
    openStudentId: '',
    progressStudentId: '',
    hifzJuz: 30,
    hifzSurah: 78,
    hifzStartAyah: 1,
    hifzEndAyah: 40,
    hifzResult: 'itqan', // 'itqan' | 'repeat'
    reviewJuz: 0,
    reviewSurah: 0,
    reviewStartAyah: 1,
    reviewEndAyah: 1,
    reviewResult: 'itqan', // 'itqan' | 'repeat'
  },
  teacherSubTab: 'students', // 'students' | 'logger' | 'more'
  teacherSearch: '',
  teacherShowSubgroupTeachers: false,
  teacherShowLoggerExtras: false,
  teacherShowRecentLogs: false,
  teacherShowExams: false,
  teacherShowRequests: false,
  teacherShowLoggerCalc: false,
  teacherShowCardDetails: false,
  supervisorSubTab: 'students', // 'students' | 'circles' | 'staff' | 'requests' | 'tools'
  supervisorShowFullDetails: false,
  supervisorShowCredentials: false,
  supervisorFilter: 'all',
  supervisorRegionFilter: 'all',
  supervisorCircleFilter: 'all',
  supervisorStageFilter: 'all',
  supervisorSearch: '',
  studentSubTab: 'mushaf', // 'mushaf' | 'map' | 'record'
  adminSubTab: 'users', // 'users' | 'colors' | 'dev'
  adminShowUserDetails: false,
  adminCatFilter: 'all',
  adminUserSearch: '',
  parentShowRecitations: false,
  studentRecordTab: 'overview', // 'overview' | 'sessions' | 'mistakes' | 'exams'
  studentRecordShowLogin: false,
  addUserLevel: 2,
  modalJuzNum: null,
  modal: null,
  sharedParentSnapshot: null,
  toastMsg: '',
  toastTimer: null,
  // Mushaf & Synchronized Audio state
  mushaf: null,
  mushafPage: 1,
  studentMushafPage: 0,
  mushafFontSize: 24,
  mushafSearch: '',
  mushafResults: [],
  showLoggerMushaf: false,
  mushafClickMode: 'listen', // 'listen' | 'mark' in Mushaf tab
  loggerMushafClickMode: 'mark', // 'mark' | 'listen' in Teacher logger
  activeMistakeBrush: 'memoryGap',
  markedAyahs: {}, // { "surah:ayah": "memoryGap"|"linkage"|"tajweed"|"selfCorrection" }
  shaStatus: null, // { sha256, matched }
  audioReciter: IS_LOCAL_HOST ? 'hudhaifi_local' : 'hudhaifi_64',
  localAudioMap: {},
  localAudioFolderName: '',
  audioLoop: false,
  audioSpeed: 1,
  studentAudioSurah: null,
  autoPlayNextAudio: false,
  syncedAyahPlayMode: true,
  activePlayingAyah: null, // { surahNum, ayahNum, page, key }
  activePlayingSurah: null, // active surah number when audio is playing/paused
  isAudioPlaying: false,
  _preloadAudio: null,
  pendingAyahAudioPlay: null, // { surahNum, ayahNum, page, key, url, label, autoplay }
  autoPageTurn: true,
  voiceCoach: {
    isListening: false,
    page: 0,
    surface: 'mushaf',
    transcript: '',
    interim: '',
    manualInput: '',
    hideText: false,
    autoCorrectAudio: false,
    alignment: null,
    revealedUpTo: 0,
    lastAutoCorrectedErrId: '',
    errorMsg: '',
  },
  // Permanent DB & Daily Email Backup state
  storageStatus: { supported: false, persisted: false, usage: 0, quota: 0 },
  linkedFileHandle: null,
  linkedFileName: '',
  linkedFileNeedsPermission: false,
  backupModalSnapshots: [],
  eodBannerDismissedDate: '',
  dbSaveStatus: 'saved',
  githubPushTimer: null,
  githubPushInFlight: false,
  githubPendingState: null,
  githubSyncStatus: 'idle', // idle | pushing | synced | error
  githubLastError: '',
  cloudStatus: { status: 'disconnected', lastError: '', lastSyncedAt: '', roomId: '' },
  logger: {
    studentId: '',
    type: 'hifz',
    surahNum: 42,
    startAyah: 1,
    endAyah: 53,
    startPage: 488,
    endPage: 489,
    pagesRecited: 2,
    mistakes: { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 },
    notes: '',
    markJuzComplete: false,
  },
};

let state = null;
const todayIso = () => getLocalTodayDateStr();

function refreshCurrentAuthUserFromState() {
  if (!ui.authUser || !state) return;
  let updated = null;
  if (ui.authUser.role === 'supervisor') {
    const sup = (state.supervisors || []).find((x) => x.id === ui.authUser.id);
    if (sup) {
      const isSup0 = Number(sup.level) === 0 || sup.isSuperior === true;
      updated = {
        ...ui.authUser,
        level: isSup0 ? 0 : Number(sup.level) === 2 ? 2 : 1,
        isSuperior: isSup0,
        username: sup.username,
        nameAr: sup.nameAr,
        nameEn: sup.nameEn,
        regions: Array.isArray(sup.regions) ? [...sup.regions] : ui.authUser.regions,
        email: sup.email || '',
        whatsapp: sup.whatsapp || '',
        active: sup.active !== false,
        permissions: sup.permissions ? { ...sup.permissions } : ui.authUser.permissions,
      };
    }
  } else if (ui.authUser.role === 'teacher') {
    const tr = (state.teachers || []).find((x) => x.id === ui.authUser.id);
    if (tr) {
      updated = {
        ...ui.authUser,
        level: 3,
        isSuperior: false,
        username: tr.username,
        nameAr: tr.nameAr,
        nameEn: tr.nameEn,
        email: tr.email || '',
        whatsapp: tr.whatsapp || '',
        active: tr.active !== false,
        permissions: tr.permissions ? { ...tr.permissions } : ui.authUser.permissions,
      };
    }
  } else if (ui.authUser.role === 'student') {
    const st = (state.students || []).find((x) => x.id === ui.authUser.id);
    if (st) {
      updated = {
        ...ui.authUser,
        level: 4,
        isSuperior: false,
        username: st.username,
        nameAr: st.nameAr,
        nameEn: st.nameEn,
        circleId: st.circleId,
        active: st.active !== false,
        permissions: st.permissions ? { ...st.permissions } : ui.authUser.permissions,
      };
    }
  }
  if (updated) {
    ui.authUser = updated;
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(updated)); } catch {}
  }
}

async function applyRemoteStateIfNewer(remoteState, { toast = false } = {}) {
  if (!shouldApplyRemoteState(state, remoteState)) return false;
  state = normalizeState({ ...remoteState, syncQueue: state?.syncQueue || [] });
  await saveLocalState(state, { preserveMeta: true });
  refreshCurrentAuthUserFromState();
  if (toast) showToast(t(ui.lang, 'cloudRemoteUpdatedToast'));
  render();
  return true;
}

async function syncFromGithubOnBackground({ silent = false } = {}) {
  if (isOffline()) return false;
  const ghCfg = loadGithubDbConfig();
  if (!ghCfg.owner || !ghCfg.repo) return false;
  const res = await pullStateFromGithub(ghCfg);
  if (res.ok && res.found && res.state) {
    const applied = await applyRemoteStateIfNewer(res.state, { toast: !silent });
    if (ghCfg.token && ghCfg.autoPush) {
      ui.githubSyncStatus = 'synced';
      updateDbSavedPill('saved');
    }
    return applied;
  }
  return false;
}

const cloudSync = createCloudSyncController({
  onRemoteState: async (remoteState) => {
    await applyRemoteStateIfNewer(remoteState, { toast: true });
  },
  onStatusChange: (st) => {
    ui.cloudStatus = st;
    const badge = document.getElementById('cloud-sync-btn-label');
    if (badge) {
      badge.textContent =
        st.status === 'connected'
          ? t(ui.lang, 'cloudConnected')
          : st.status === 'syncing' || st.status === 'connecting'
            ? t(ui.lang, 'cloudSyncing')
            : st.status === 'error'
              ? t(ui.lang, 'cloudError')
              : t(ui.lang, 'cloudSyncBtn');
    }
    updateDbSavedPill(ui.dbSaveStatus);
  },
});

function getDbSavedBadgeLabel(status = ui.dbSaveStatus) {
  if (status === 'saving' || ui.githubSyncStatus === 'pushing') {
    return t(ui.lang, 'dbSyncingBadge');
  }
  const gh = loadGithubDbConfig();
  if (ui.cloudStatus.status === 'connected') {
    return `${t(ui.lang, 'dbSavedCloudBadge')}${ui.linkedFileName ? ' · 📄' : ''}`;
  }
  if (gh.autoPush && gh.token) {
    if (ui.githubSyncStatus === 'error') {
      return `⚠ GitHub`;
    }
    return `${t(ui.lang, 'dbSavedGithubBadge')}${ui.linkedFileName ? ' · 📄' : ''}`;
  }
  return `${t(ui.lang, 'dbLocalOnlyBadge')}${ui.linkedFileName ? ' · 📄' : ''}`;
}

function updateDbSavedPill(status = 'saved') {
  ui.dbSaveStatus = status;
  const pill = document.getElementById('db-saved-pill');
  if (pill) {
    pill.textContent = getDbSavedBadgeLabel(status);
  }
}

async function flushGithubDbPushQueue() {
  if (ui.githubPushInFlight || !ui.githubPendingState) return;
  if (isOffline()) return;
  const gh = loadGithubDbConfig();
  if (!gh.autoPush || !gh.token || !gh.owner || !gh.repo) {
    ui.githubPendingState = null;
    return;
  }

  ui.githubPushInFlight = true;
  ui.githubSyncStatus = 'pushing';
  updateDbSavedPill('saving');
  try {
    while (ui.githubPendingState) {
      const snapshotToPush = ui.githubPendingState;
      ui.githubPendingState = null;
      const res = await pushStateToGithub(gh, snapshotToPush);
      if (res.ok) {
        ui.githubSyncStatus = 'synced';
        ui.githubLastError = '';
        if (state?.backupSettings) {
          state.backupSettings.lastGithubCommitAt = res.updatedAt;
          await saveLocalState(state, { preserveMeta: true });
        }
      } else {
        ui.githubSyncStatus = 'error';
        ui.githubLastError = res.reason || 'Error';
        showToast(t(ui.lang, 'githubSyncErrorToast', { reason: ui.githubLastError }));
        break;
      }
    }
  } finally {
    ui.githubPushInFlight = false;
    updateDbSavedPill('saved');
  }
}

function scheduleGithubDbPush(nextState) {
  ui.githubPendingState = nextState;
  if (ui.githubPushTimer) clearTimeout(ui.githubPushTimer);
  ui.githubPushTimer = setTimeout(() => {
    ui.githubPushTimer = null;
    flushGithubDbPushQueue();
  }, 900);
}

async function saveState(nextState) {
  updateDbSavedPill('saving');
  await saveLocalState(nextState);
  if (ui.linkedFileHandle) {
    const res = await writeToLinkedDatabaseFile(ui.linkedFileHandle, nextState, { requestPermission: false });
    ui.linkedFileNeedsPermission = !res.ok && res.reason === 'permission_required';
  }
  if (!isOffline() && cloudSync.isConnected()) {
    cloudSync.schedulePush(nextState);
  }
  if (!isOffline()) {
    const gh = loadGithubDbConfig();
    if (gh.autoPush && gh.token) {
      scheduleGithubDbPush(nextState);
    }
  }
  updateDbSavedPill('saved');
}

function isOffline() {
  return ui.simulatedOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  ui.toastMsg = message;
  clearTimeout(ui.toastTimer);
  renderToast();
  ui.toastTimer = setTimeout(() => {
    ui.toastMsg = '';
    renderToast();
  }, 3600);
}

function renderToast() {
  const existing = document.getElementById('toast-box');
  if (!ui.toastMsg) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    existing.textContent = ui.toastMsg;
    return;
  }
  const el = document.createElement('div');
  el.id = 'toast-box';
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = ui.toastMsg;
  document.body.appendChild(el);
}

function applyThemeAndDirection() {
  document.documentElement.lang = ui.lang;
  document.documentElement.dir = ui.lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.setAttribute('data-theme', ui.theme);
}

function getAllowedTabs() {
  if (!ui.authUser) return [];
  const adminTab = isAdminUser(ui.authUser) ? ['adminUsers'] : [];
  if (ui.authUser.role === 'supervisor') return ['supervisor', ...adminTab, 'teacher', 'student', 'parent', 'mushaf'];
  if (ui.authUser.role === 'teacher') return [...adminTab, 'teacher', 'student', 'parent', 'mushaf'];
  if (ui.authUser.role === 'student') return ['student', 'mushaf'];
  return ['mushaf'];
}

function getScope() {
  if (ui.authUser?.role === 'teacher') {
    return getScopedData(state, ui.authUser, ui.teacherCircleFilter || null);
  }
  if (ui.authUser?.role === 'supervisor' && ui.role === 'teacher') {
    return getScopedData(state, ui.authUser, ui.teacherCircleFilter || null);
  }
  return getScopedData(state, ui.authUser);
}

function getSurahForPage(pageNum) {
  const ayahs = getPageAyahs(ui.mushaf, pageNum);
  if (ayahs.length > 0) return ayahs[0][0];
  const found = SURAHS.find((s) => pageNum >= s.startPage && pageNum <= s.endPage);
  return found ? found.num : 1;
}

function getAyahRangeForSurahPages(surahNum, startPage, endPage) {
  const s = getSurah(surahNum);
  const maxAyah = s.ayahCount || 1;
  if (ui.mushaf && ui.mushaf.pages) {
    let minA = Infinity;
    let maxA = 0;
    const p1 = Math.max(1, Math.min(604, Number(startPage) || s.startPage));
    const p2 = Math.max(p1, Math.min(604, Number(endPage) || p1));
    for (let pg = p1; pg <= p2; pg++) {
      const rows = getPageAyahs(ui.mushaf, pg);
      for (const [sN, aN] of rows) {
        if (Number(sN) === s.num) {
          const num = Number(aN);
          if (num < minA) minA = num;
          if (num > maxA) maxA = num;
        }
      }
    }
    if (minA !== Infinity && maxA > 0) {
      return { startAyah: Math.max(1, minA), endAyah: Math.min(maxAyah, maxA) };
    }
  }
  return { startAyah: 1, endAyah: maxAyah };
}

function getPageRangeForSurahAyahs(surahNum, startAyah, endAyah) {
  const s = getSurah(surahNum);
  const maxAyah = s.ayahCount || 1;
  const a1 = Math.max(1, Math.min(maxAyah, Number(startAyah) || 1));
  const a2 = Math.max(a1, Math.min(maxAyah, Number(endAyah) || a1));
  if (ui.mushaf && ui.mushaf.pages) {
    const surahAyahs = getSurahAyahList(ui.mushaf, s.num);
    if (surahAyahs.length > 0) {
      const firstObj = surahAyahs.find((x) => x.ayahNum >= a1) || surahAyahs[0];
      const lastObj = [...surahAyahs].reverse().find((x) => x.ayahNum <= a2) || surahAyahs[surahAyahs.length - 1];
      const startPage = firstObj ? firstObj.page : s.startPage;
      const endPage = lastObj ? Math.max(startPage, lastObj.page) : Math.max(startPage, s.endPage);
      // Estimate pages recited accurately by counting what fraction of each touched page belongs to this ayah range
      let estPages = 0;
      for (let pg = startPage; pg <= endPage; pg++) {
        const pageRows = getPageAyahs(ui.mushaf, pg);
        if (pageRows.length === 0) continue;
        const matched = pageRows.filter(([sN, aN]) => Number(sN) === s.num && Number(aN) >= a1 && Number(aN) <= a2).length;
        estPages += matched / pageRows.length;
      }
      const rounded = Math.max(0.25, Math.round(estPages * 4) / 4);
      return { startPage, endPage, pagesRecited: rounded };
    }
  }
  const totalSurahPages = Math.max(1, s.endPage - s.startPage + 1);
  const frac = (a2 - a1 + 1) / Math.max(1, maxAyah);
  const rounded = Math.max(0.25, Math.round(totalSurahPages * frac * 4) / 4);
  return { startPage: s.startPage, endPage: s.endPage, pagesRecited: rounded };
}

function formatSessionAyahRange(session) {
  const a1 = Number(session?.startAyah);
  const a2 = Number(session?.endAyah);
  if (!a1 || a1 < 1) return '';
  const lbl = t(ui.lang, 'ayahShort');
  return a2 && a2 > a1 ? ` · ${lbl} ${a1}–${a2}` : ` · ${lbl} ${a1}`;
}

function selectStudentForLogger(studentId, autoSyncSurah = true) {
  const st = state.students.find((s) => s.id === studentId);
  if (!st) return;
  const changedStudent = ui.logger.studentId !== st.id;
  ui.logger.studentId = st.id;
  ui.logger.markJuzComplete = false;
  if (changedStudent) {
    ui.markedAyahs = {};
    ui.logger.mistakes = { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 };
  }
  if (autoSyncSurah) {
    if (Number(st.lastRecitationPage) > 0) {
      const p = Math.max(1, Math.min(604, Number(st.lastRecitationPage)));
      ui.logger.surahNum = Number(st.lastRecitationSurah) || getSurahForPage(p);
      ui.logger.startPage = p;
      ui.logger.endPage = p;
      ui.logger.pagesRecited = 1;
    } else {
      const latest = state.sessions
        .filter((s) => s.studentId === st.id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
      if (latest) {
        ui.logger.surahNum = latest.surahNum;
        ui.logger.startPage = Math.max(1, Math.min(604, latest.endPage < 604 ? latest.endPage : latest.startPage));
        ui.logger.endPage = ui.logger.startPage;
        ui.logger.pagesRecited = 1;
      } else {
        const juzSurahs = getSurahsInJuz(st.currentJuz || 30);
        const firstS = juzSurahs[0] || getSurah(1);
        ui.logger.surahNum = firstS.num;
        ui.logger.startPage = firstS.startPage;
        ui.logger.endPage = firstS.startPage;
        ui.logger.pagesRecited = 1;
      }
    }
    const ayahRange = getAyahRangeForSurahPages(ui.logger.surahNum, ui.logger.startPage, ui.logger.endPage);
    ui.logger.startAyah = ayahRange.startAyah;
    ui.logger.endAyah = ayahRange.endAyah;
  }
}

function syncValidSelections() {
  if (!ui.authUser) return;
  const tabs = getAllowedTabs();
  if (!tabs.includes(ui.role)) ui.role = tabs[0];

  if (ui.authUser.role === 'teacher') {
    const own = state.circles.filter((c) => isTeacherInCircle(c, ui.authUser.id));
    if (!ui.teacherCircleFilter || (ui.teacherCircleFilter !== 'all' && !state.circles.some((c) => c.id === ui.teacherCircleFilter))) {
      ui.teacherCircleFilter = own[0]?.id || 'all';
    }
  } else if (ui.authUser.role === 'supervisor') {
    const managed = getSupervisorManagedCircles(state, ui.authUser);
    if (!ui.teacherCircleFilter || (ui.teacherCircleFilter !== 'all' && !managed.some((c) => c.id === ui.teacherCircleFilter))) {
      ui.teacherCircleFilter = 'all';
    }
  }

  const scoped = getScope();
  const firstId = scoped.students[0]?.id || '';
  if (!scoped.students.some((s) => s.id === ui.selectedStudentId)) ui.selectedStudentId = firstId;
  if (!scoped.students.some((s) => s.id === ui.parentStudentId)) ui.parentStudentId = firstId;
  const loggerPool =
    ui.authUser.role === 'teacher'
      ? state.students.filter((s) => (scoped.ownCircleIds ? scoped.ownCircleIds.has(s.circleId) : true))
      : scoped.students;
  if (!loggerPool.some((s) => s.id === ui.logger.studentId)) ui.logger.studentId = loggerPool[0]?.id || firstId;
}

function getStudentName(student) {
  return ui.lang === 'ar' ? student.nameAr : student.nameEn;
}

function getCircle(circleId) {
  return (
    state.circles.find((c) => c.id === circleId) ||
    state.circles[0] || { id: '', nameAr: '—', nameEn: '—', region: 'center', teacherId: '', teacherIds: [], subgroupTeachers: {}, teacherAr: '', teacherEn: '' }
  );
}

function getCircleName(circle) {
  return ui.lang === 'ar' ? circle.nameAr : circle.nameEn;
}

function regionText(regionId) {
  const r = normalizeRegion(regionId);
  return t(ui.lang, `regions.${r}`);
}

function regionBadge(regionId) {
  return `<span class="region-pill">📍 ${escapeHtml(regionText(regionId))}</span>`;
}

function getTeacherForCircle(circle) {
  if (circle.teacherId) {
    const found = state.teachers.find((x) => x.id === circle.teacherId);
    if (found) return found;
  }
  if (circle.teacherAr || circle.teacherEn) {
    return { nameAr: circle.teacherAr, nameEn: circle.teacherEn };
  }
  return null;
}

function getTeacherName(circle) {
  const teacher = getTeacherForCircle(circle);
  if (!teacher) return t(ui.lang, 'unassigned');
  return ui.lang === 'ar' ? teacher.nameAr : teacher.nameEn;
}

function getSubgroupTeacher(circle, stageId) {
  const tid = circle?.subgroupTeachers?.[stageId] || circle?.teacherId || '';
  return state.teachers.find((x) => x.id === tid) || null;
}

function getSurahName(num) {
  const s = getSurah(num);
  return ui.lang === 'ar' ? `${s.num}. ${s.ar}` : `${s.num}. ${s.en}`;
}

function stageText(stageId) {
  return t(ui.lang, `stages.${stageId || 'primary'}`);
}

function stageBadge(stageId) {
  const s = stageId || 'primary';
  return `<span class="badge stage-pill-${s}">${escapeHtml(stageText(s))}</span>`;
}

function getVisibleRequests() {
  const reqs = state.requests || [];
  if (!ui.authUser) return [];
  if (isTopSupervisor(ui.authUser)) return reqs;
  if (isRegionalSupervisor(ui.authUser)) {
    const allowed = new Set((ui.authUser.regions || []).map(normalizeRegion));
    return reqs.filter((r) => allowed.has(normalizeRegion(r.region)));
  }
  if (ui.authUser.role === 'teacher') {
    const ownCircleIds = new Set(state.circles.filter((c) => isTeacherInCircle(c, ui.authUser.id)).map((c) => c.id));
    return reqs.filter((r) => r.fromTeacherId === ui.authUser.id || ownCircleIds.has(r.circleId));
  }
  return [];
}

function getAllUsersForReport() {
  const users = [];
  for (const s of state.supervisors || []) {
    users.push({
      id: `sup:${s.id}`,
      label: `${t(ui.lang, `userLevels.${s.level || 1}`)} — ${ui.lang === 'ar' ? s.nameAr : s.nameEn}`,
      name: ui.lang === 'ar' ? s.nameAr : s.nameEn,
      email: s.email || '',
      whatsapp: s.whatsapp || '',
    });
  }
  for (const tr of state.teachers || []) {
    users.push({
      id: `tr:${tr.id}`,
      label: `${t(ui.lang, 'userLevels.3')} — ${ui.lang === 'ar' ? tr.nameAr : tr.nameEn}`,
      name: ui.lang === 'ar' ? tr.nameAr : tr.nameEn,
      email: tr.email || '',
      whatsapp: tr.whatsapp || '',
    });
  }
  for (const st of state.students || []) {
    users.push({
      id: `st:${st.id}`,
      label: `${t(ui.lang, 'roles.student')} — ${getStudentName(st)}`,
      name: getStudentName(st),
      email: st.email || '',
      whatsapp: st.whatsapp || '',
    });
  }
  return users;
}

function buildStudentReportText(student) {
  const circle = getCircle(student.circleId);
  const analytics = calcStudentAnalytics(student, state.sessions, state.attendance);
  const share = getParentShareUrl(student.id);
  const studentExams = (state.exams || []).filter((e) => e.studentId === student.id).slice(0, 3);
  const latestSession = analytics.sessions[0];
  const isAr = ui.lang === 'ar';

  if (isAr) {
    const lines = [
      `📖 تقرير متابعة الطالب — منصة إتقان`,
      `الطالب: ${student.nameAr}`,
      `الحلقة: ${circle.nameAr} (${regionText(circle.region)}) · القسم: ${stageText(student.stage)}`,
      `الجزء الحالي: الجزء ${analytics.activeJuz.num} (${analytics.activeJuz.percent}%) · الأجزاء المكتملة: ${analytics.completedJuzCount}/30`,
      `درجة الإتقان: ${analytics.overallMasteryScore}% · كثافة الأخطاء: ${analytics.overallErrorDensity}`,
      `الوتيرة الأسبوعية: ${analytics.weeklyPace} صفحة/أسبوع · نسبة الحضور: ${analytics.attendanceRate}%`,
    ];
    if (latestSession) {
      lines.push(`آخر تسميع: ${getSurahName(latestSession.surahNum)} (${latestSession.pagesRecited} ص)${latestSession.notes ? ` — ملاحظة المعلم: ${latestSession.notes}` : ''}`);
    }
    if (studentExams.length > 0) {
      lines.push(`آخر الاختبارات: ${studentExams.map((e) => `${e.title} (${e.score}/${e.maxScore})`).join('، ')}`);
    }
    if (share?.url) {
      lines.push(`🔗 بطاقة ولي الأمر (للقراءة فقط): ${share.url}`);
    }
    return lines.join('\n');
  }

  const lines = [
    `📖 Student Progress Report — Itqan Halaqah`,
    `Student: ${student.nameEn}`,
    `Circle: ${circle.nameEn} (${regionText(circle.region)}) · Subgroup: ${stageText(student.stage)}`,
    `Active Juz: Juz ${analytics.activeJuz.num} (${analytics.activeJuz.percent}%) · Completed: ${analytics.completedJuzCount}/30`,
    `Mastery Score: ${analytics.overallMasteryScore}% · Error Density: ${analytics.overallErrorDensity}`,
    `Weekly Pace: ${analytics.weeklyPace} pg/wk · Attendance: ${analytics.attendanceRate}%`,
  ];
  if (latestSession) {
    lines.push(`Latest Session: ${getSurahName(latestSession.surahNum)} (${latestSession.pagesRecited} pg)${latestSession.notes ? ` — Note: ${latestSession.notes}` : ''}`);
  }
  if (studentExams.length > 0) {
    lines.push(`Recent Exams: ${studentExams.map((e) => `${e.title} (${e.score}/${e.maxScore})`).join(', ')}`);
  }
  if (share?.url) {
    lines.push(`🔗 Parent Progress Card (Read-Only): ${share.url}`);
  }
  return lines.join('\n');
}

function buildCenterReportText() {
  const managedCircles = ui.authUser?.role === 'supervisor' ? getSupervisorManagedCircles(state, ui.authUser) : getScope().circles;
  const managedIds = new Set(managedCircles.map((c) => c.id));
  const sts = state.students.filter((s) => managedIds.has(s.circleId));
  const sum = calcCircleSummary(sts, state.sessions, state.attendance);
  if (ui.lang === 'ar') {
    return [
      `📊 ملخص تقرير الحلقات — منصة إتقان`,
      `عدد الحلقات: ${managedCircles.length} · عدد الطلاب: ${sum.studentsCount}`,
      `متوسط الإتقان: ${sum.avgMastery}% · متوسط الحضور: ${sum.avgAttendance}%`,
      `متوسط الوتيرة: ${sum.avgWeeklyPace} صفحة/أسبوع · طلاب يحتاجون متابعة: ${sum.atRiskCount}`,
      `تاريخ التقرير: ${todayIso()}`,
    ].join('\n');
  }
  return [
    `📊 Halaqah Summary Report — Itqan`,
    `Circles: ${managedCircles.length} · Students: ${sum.studentsCount}`,
    `Avg Mastery: ${sum.avgMastery}% · Avg Attendance: ${sum.avgAttendance}%`,
    `Avg Pace: ${sum.avgWeeklyPace} pg/wk · At-Risk Students: ${sum.atRiskCount}`,
    `Date: ${todayIso()}`,
  ].join('\n');
}

function getTodayAttendanceMap() {
  const today = todayIso();
  const map = {};
  for (const a of state.attendance) {
    if (a.date === today) map[a.studentId] = a.status;
  }
  return map;
}

function getParentShareUrl(studentId) {
  const scoped = getScope();
  const student = scoped.students.find((s) => s.id === studentId) || scoped.students[0];
  if (!student) return null;
  const circle = getCircle(student.circleId);
  const teacher = getTeacherForCircle(circle);
  const analytics = calcStudentAnalytics(student, state.sessions, state.attendance);
  const snapshot = buildParentSnapshot(
    student,
    analytics,
    {
      ar: `${circle.nameAr} (${t('ar', `stages.${student.stage || 'primary'}`)})`,
      en: `${circle.nameEn} (${t('en', `stages.${student.stage || 'primary'}`)})`,
    },
    { ar: teacher?.nameAr || t('ar', 'unassigned'), en: teacher?.nameEn || t('en', 'unassigned') }
  );
  const token = encodeParentSnapshot(snapshot);
  const base = window.location.href.split('#')[0];
  return { url: `${base}#parent=${token}`, token, snapshot };
}

function checkUrlHashForParentCard() {
  const hash = window.location.hash || '';
  if (hash.startsWith('#parent=')) {
    const decoded = decodeParentSnapshot(hash);
    if (decoded) {
      ui.sharedParentSnapshot = decoded;
      return;
    }
  }
  ui.sharedParentSnapshot = null;
}

function triggerDownload(blob, filename, options = {}) {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    // Fallback modal handles sandboxed environments
  }
  const bytes = options.bytes || null;
  const dataUri = bytes ? `data:${blob.type || 'application/octet-stream'};base64,${bytesToBase64(bytes)}` : null;
  if (ui.lastExportUrl) {
    try { URL.revokeObjectURL(ui.lastExportUrl); } catch {}
  }
  ui.lastExportUrl = url;
  ui.modal = {
    type: 'exportReady',
    filename,
    blobUrl: url,
    dataUri,
    sizeKb: Math.max(1, Math.round((blob.size || 0) / 1024)),
    sheets: options.sheets || [],
    rawText: options.rawText || '',
  };
  render();
}

const ICONS = {
  book: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
  award: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>`,
  copy: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  link: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  printer: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>`,
  check: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
};

function renderThemeSwatches() {
  return `
    <div class="theme-swatches" title="${escapeHtml(t(ui.lang, 'themeLabel'))}">
      ${THEME_LIST.map(
        (th) =>
          `<button type="button" class="swatch-btn ${ui.theme === th.id ? 'active' : ''}" data-theme-pick="${th.id}" style="background:${th.color};" title="${escapeHtml(t(ui.lang, `themes.${th.id}`))}"></button>`
      ).join('')}
    </div>
  `;
}

function renderUserCategoryBadge(userOrCatId, extraStyle = '') {
  const cat = getUserCategory(state, userOrCatId);
  const label = ui.lang === 'ar' ? cat.labelAr : cat.labelEn;
  const style = `color:${cat.color}; background:${cat.bgColor}; border:1px solid ${cat.color}44;${extraStyle ? ` ${extraStyle}` : ''}`;
  return `<span class="badge user-cat-badge level-badge-${cat.level}" style="${style}">${escapeHtml(cat.icon || '')} ${escapeHtml(label)}</span>`;
}

// ---------------- LOGIN VIEW ----------------

function renderLoginScreen() {
  return `
    <div class="login-wrap">
      <div class="row-wrap" style="justify-content: space-between; margin-bottom: 12px;">
        ${renderThemeSwatches()}
        <div class="row-wrap" style="gap: 6px;">
          <button class="btn btn-sm" id="force-update-app-btn" type="button" title="Force refresh latest version">🔄 ${ui.lang === 'ar' ? 'تحديث' : 'Update'}</button>
          <button class="btn btn-gold btn-sm" id="lang-toggle-btn" type="button">${escapeHtml(t(ui.lang, 'langToggle'))}</button>
        </div>
      </div>

      <div class="card" style="padding: 0; overflow: hidden;">
        <div class="login-hero">
          <div style="display:inline-grid; place-items:center; width:50px; height:50px; border-radius:14px; background: rgba(255,255,255,0.2); margin-bottom: 10px;">
            ${ICONS.book}
          </div>
          <h1 style="margin:0; font-size:20px;">${escapeHtml(t(ui.lang, 'loginTitle'))} <span class="version-tag" style="color:#fef3c7;">[${APP_VERSION}]</span></h1>
          <p style="margin:6px 0 0; font-size:13px; opacity:0.92;">${escapeHtml(t(ui.lang, 'loginSubtitle'))}</p>
        </div>

        <form id="login-form" style="padding: 22px 24px;" class="stack-sm">
          <div class="form-field">
            <label for="login-username">${escapeHtml(t(ui.lang, 'usernameLabel'))}</label>
            <input id="login-username" class="input" required autocomplete="username" placeholder="${escapeHtml(t(ui.lang, 'usernameLabel'))}" />
          </div>
          <div class="form-field">
            <label for="login-password">${escapeHtml(t(ui.lang, 'passwordLabel'))}</label>
            <input id="login-password" class="input" type="password" required autocomplete="current-password" placeholder="••••••" />
          </div>
          ${
            ui.loginError
              ? `<div style="color: var(--danger); background: var(--danger-soft); padding: 8px 12px; border-radius: 8px; font-size: 12.5px; font-weight: 600;">${escapeHtml(ui.loginError)}</div>`
              : ''
          }
          <button type="submit" class="btn btn-primary" id="login-submit-btn" style="padding: 11px 16px; margin-top: 4px;">
            ${escapeHtml(t(ui.lang, 'loginBtn'))}
          </button>
        </form>
      </div>
    </div>
  `;
}

// ---------------- HEADER & NAV ----------------

function renderHeader() {
  const offline = isOffline();
  const pendingCount = (state.syncQueue || []).length;
  const userName = ui.lang === 'ar' ? ui.authUser.nameAr : ui.authUser.nameEn;
  const scoped = getScope();
  const isSupActor = isSuperiorUser(ui.authUser);
  const extraScopeText =
    ui.authUser.role === 'teacher' && (scoped.ownCircles || []).length > 0
      ? ` · ${t(ui.lang, 'myHalaqahLabel')} ${scoped.ownCircles.map((c) => getCircleName(c)).join('، ')}`
      : isRegionalSupervisor(ui.authUser)
        ? ` · ${(ui.authUser.regions || []).map((r) => regionText(r)).join('، ')}`
        : '';

  return `
    <header class="topbar no-print">
      <div class="brand">
        <div class="brand-mark">${ICONS.book}</div>
        <div style="min-width:0;">
          <h1>${escapeHtml(t(ui.lang, 'appName'))} <span class="version-tag" id="app-version-badge">[${APP_VERSION}]</span></h1>
          <p>
            <strong style="color: var(--primary);">${escapeHtml(t(ui.lang, 'welcomeUser', { name: userName }))}</strong>
            ${renderUserCategoryBadge(ui.authUser, 'font-size:11px; padding:1px 7px;')}${escapeHtml(extraScopeText)}
          </p>
        </div>
      </div>
      <button type="button" class="btn btn-sm mobile-menu-toggle" id="mobile-menu-toggle-btn" aria-expanded="${ui.mobileMenuOpen ? 'true' : 'false'}">
        ${escapeHtml(t(ui.lang, 'mobileMenuBtn'))}
      </button>
      <div class="topbar-controls ${ui.mobileMenuOpen ? '' : 'mobile-collapsed'}">
        ${renderThemeSwatches()}
        ${
          isSupActor
            ? `<button type="button" class="status-pill is-online" id="db-saved-pill" style="cursor:pointer;" title="${escapeHtml(t(ui.lang, 'permanentStorageTitle'))}">
                 ${escapeHtml(getDbSavedBadgeLabel())}
               </button>
               <button class="btn btn-sm" id="open-db-backup-btn" type="button" title="${escapeHtml(t(ui.lang, 'dbBackupModalTitle'))}">
                 ${escapeHtml(t(ui.lang, 'dbBackupBtn'))}
               </button>`
            : `<span class="status-pill is-online">${escapeHtml(t(ui.lang, 'dbSavedBadge'))}</span>`
        }
        <span class="status-pill ${offline ? 'is-offline' : 'is-online'}" id="connectivity-badge">
          <span class="status-dot"></span>
          ${escapeHtml(offline ? t(ui.lang, 'offline') : t(ui.lang, 'online'))}
          ${pendingCount > 0 ? ` · ${pendingCount} ${escapeHtml(t(ui.lang, 'pendingSync'))}` : ''}
        </span>
        ${
          isSupActor
            ? `<button class="btn btn-sm ${ui.cloudStatus.status === 'connected' ? 'btn-primary' : ''}" id="open-cloud-sync-btn" type="button" title="${escapeHtml(t(ui.lang, 'cloudModalTitle'))}">
                 <span id="cloud-sync-btn-label">${escapeHtml(
                   ui.cloudStatus.status === 'connected'
                     ? `☁️ ${t(ui.lang, 'cloudConnected')}`
                     : ui.cloudStatus.status === 'syncing' || ui.cloudStatus.status === 'connecting'
                       ? `☁️ ${t(ui.lang, 'cloudSyncing')}`
                       : ui.cloudStatus.status === 'error'
                         ? `⚠️ ${t(ui.lang, 'cloudError')}`
                         : t(ui.lang, 'cloudSyncBtn')
                 )}</span>
               </button>
               <button class="btn btn-sm" id="toggle-offline-btn" type="button">
                 ${escapeHtml(ui.simulatedOffline ? t(ui.lang, 'goOnline') : t(ui.lang, 'simulateOffline'))}
               </button>`
            : ''
        }
        ${
          pendingCount > 0 && !offline
            ? `<button class="btn btn-primary btn-sm" id="sync-now-btn" type="button">${escapeHtml(t(ui.lang, 'syncNow'))} (${pendingCount})</button>`
            : ''
        }
        <button class="btn btn-sm" id="force-update-app-btn" type="button" title="Force refresh latest version">🔄 ${ui.lang === 'ar' ? 'تحديث' : 'Update'}</button>
        <button class="btn btn-gold btn-sm" id="lang-toggle-btn" type="button">${escapeHtml(t(ui.lang, 'langToggle'))}</button>
        <button class="btn btn-sm" id="logout-btn" type="button" style="color: var(--danger);">${escapeHtml(t(ui.lang, 'logoutBtn'))}</button>
      </div>
    </header>
  `;
}

function renderRoleNav() {
  const tabs = getAllowedTabs();
  const tabIcons = { supervisor: '🏛️', adminUsers: '🛡️', teacher: '📝', student: '🎓', parent: '📤', mushaf: '📖' };
  const pendingReqs =
    ui.authUser?.role === 'supervisor'
      ? getVisibleRequests().filter((r) => r.status === 'pending').length
      : 0;
  return `
    <nav class="role-nav no-print" aria-label="Role Navigation">
      ${tabs
        .map(
          (r) => `
        <button class="role-tab ${ui.role === r ? 'active' : ''}" data-role="${r}" type="button">
          <span class="role-tab-icon">${tabIcons[r] || '•'}</span>
          <span>${escapeHtml(t(ui.lang, `roles.${r}`))}${r === 'supervisor' && pendingReqs > 0 ? ` (${pendingReqs})` : ''}</span>
        </button>`
        )
        .join('')}
    </nav>
  `;
}

function renderEmptyStudentsCard() {
  const isTeacher = ui.authUser?.role === 'teacher';
  return `
    <div class="card" style="text-align:center; padding: 36px 20px;">
      <p class="muted" style="margin-bottom: 12px;">${escapeHtml(isTeacher ? t(ui.lang, 'noAssignedCircle') : t(ui.lang, 'noStudentsEmpty'))}</p>
      ${
        ui.authUser?.role === 'supervisor'
          ? `<button type="button" class="btn btn-primary" data-role="supervisor">+ ${escapeHtml(t(ui.lang, 'addStudentBtn'))}</button>`
          : ''
      }
    </div>
  `;
}

// ---------------- SYNCHRONIZED AYAH PLAYBACK & BACKUP HELPERS ----------------

function getActiveListeningPage(fallbackPage = 1) {
  if (ui.role === 'student') {
    const scoped = getScope();
    const st = scoped.students.find((s) => s.id === ui.selectedStudentId) || scoped.students[0];
    return ui.studentMushafPage || Number(st?.lastRecitationPage) || fallbackPage || 1;
  }
  if (ui.role === 'teacher' && ui.showLoggerMushaf) {
    return Number(ui.logger.startPage) || fallbackPage || 1;
  }
  if (ui.modal?.type === 'sessionMushaf') {
    return Number(ui.modal.page) || fallbackPage || 1;
  }
  return Number(ui.mushafPage) || fallbackPage || 1;
}

function getAyahIndicatorLabel(info) {
  if (!info) return '';
  const surahText = getSurahName(info.surahNum);
  return ui.lang === 'ar'
    ? `🎵 ${surahText} — الآية ${info.ayahNum} (صفحة ${info.page})`
    : `🎵 ${surahText} — Ayah ${info.ayahNum} (Page ${info.page})`;
}

function updateInlinePlayButtonUi() {
  const inlineBtn = document.getElementById('mushaf-inline-play-btn');
  if (inlineBtn) {
    inlineBtn.textContent = ui.isAudioPlaying ? t(ui.lang, 'pauseFollowBtn') : t(ui.lang, 'playFollowBtn');
    inlineBtn.classList.toggle('btn-primary', !ui.isAudioPlaying);
    inlineBtn.classList.toggle('btn-gold', ui.isAudioPlaying);
  }
  const activeSNum = Number(ui.activePlayingAyah?.surahNum || ui.activePlayingSurah || 0);
  document.querySelectorAll('[data-play-surah-inline]').forEach((btn) => {
    const sNum = Number(btn.dataset.playSurahInline);
    const playingThis = ui.isAudioPlaying && activeSNum === sNum;
    btn.textContent = playingThis ? '⏸' : t(ui.lang, 'playThisSurahBtn');
  });
}

function highlightSurahInDom(surahNum) {
  const sNum = Number(surahNum) || null;
  ui.activePlayingSurah = sNum;
  document.querySelectorAll('.mushaf-surah-section.surah-playing').forEach((el) => el.classList.remove('surah-playing'));
  document.querySelectorAll('.mushaf-surah-banner.surah-playing, .mushaf-surah-continuation.surah-playing').forEach((el) => {
    el.classList.remove('surah-playing');
    const pill = el.querySelector('[data-surah-playing-pill]');
    if (pill) pill.hidden = true;
  });
  if (sNum) {
    document.querySelectorAll(`[data-surah-section="${sNum}"]`).forEach((el) => el.classList.add('surah-playing'));
    document.querySelectorAll(`[data-surah-banner="${sNum}"]`).forEach((el) => {
      el.classList.add('surah-playing');
      const pill = el.querySelector('[data-surah-playing-pill]');
      if (pill) pill.hidden = false;
    });
    const audioHeading = document.getElementById('audio-surah-heading');
    if (audioHeading) audioHeading.textContent = getSurahName(sNum);
  }
  updateInlinePlayButtonUi();
}

function highlightAyahInDom(info, { scroll = true } = {}) {
  ui.activePlayingAyah = info || null;
  document.querySelectorAll('.ayah-span.ayah-playing').forEach((el) => el.classList.remove('ayah-playing'));
  const indicator = document.getElementById('active-ayah-indicator-text');
  if (info?.key) {
    highlightSurahInDom(info.surahNum);
    const matching = document.querySelectorAll(`.ayah-span[data-ayah-key="${info.key}"]`);
    matching.forEach((el) => el.classList.add('ayah-playing'));
    if (scroll && matching[0] && typeof matching[0].scrollIntoView === 'function') {
      try { matching[0].scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
    }
    if (indicator) {
      indicator.textContent = `${t(ui.lang, 'syncPlayingLabel')}: ${getAyahIndicatorLabel(info)}`;
    }
  } else {
    highlightSurahInDom(ui.activePlayingSurah);
    if (indicator) {
      indicator.textContent = t(ui.lang, 'approxSurahSyncNote');
    }
  }
}

function preloadNextAyah(currentInfo) {
  if (!ui.syncedAyahPlayMode || ui.audioReciter === 'local' || !ui.mushaf || !currentInfo) return;
  try {
    const next = getNextAyahInMushaf(ui.mushaf, currentInfo.page, currentInfo.key, 1);
    const nextSrc = next ? getAyahAudioSource(next.surahNum, next.ayahNum, ui.audioReciter, true) : null;
    if (nextSrc?.url && typeof Audio !== 'undefined') {
      if (!ui._preloadAudio) ui._preloadAudio = new Audio();
      ui._preloadAudio.preload = 'auto';
      if (ui._preloadAudio.src !== nextSrc.url) {
        ui._preloadAudio.src = nextSrc.url;
        ui._preloadAudio.load();
      }
    }
  } catch {}
}

function resolveDefaultAyahForContext(pageNum, preferredSurahNum = null) {
  if (!ui.mushaf) return null;
  const p = Math.max(1, Math.min(604, Number(pageNum) || getActiveListeningPage(1)));
  const pageAyahs = getPageAyahs(ui.mushaf, p);
  if (pageAyahs.length === 0) return null;
  const pref = Number(preferredSurahNum) || 0;
  const match = pref ? pageAyahs.find(([s]) => Number(s) === pref) : null;
  const [surahNum, ayahNum] = match || pageAyahs[0];
  return { surahNum, ayahNum, page: p, key: `${surahNum}:${ayahNum}` };
}

function getMushafHostRenderOptions(surface) {
  if (surface === 'student') {
    const scoped = getScope();
    const st = scoped.students.find((s) => s.id === ui.selectedStudentId) || scoped.students[0];
    return {
      interactiveMark: false,
      interactivePlay: true,
      studentMistakesMap: st?.mushafMistakes || null,
      surface: 'student',
    };
  }
  if (surface === 'logger') {
    const st = state?.students?.find((s) => s.id === ui.logger.studentId);
    return {
      interactiveMark: ui.loggerMushafClickMode === 'mark',
      interactivePlay: ui.loggerMushafClickMode === 'listen',
      studentMistakesMap: st?.mushafMistakes || null,
      surface: 'logger',
    };
  }
  if (surface === 'modal' && ui.modal?.type === 'sessionMushaf') {
    const sess = (state?.sessions || []).find((s) => s.id === ui.modal.sessionId);
    const st = (state?.students || []).find((x) => x.id === sess?.studentId);
    return {
      surface: 'modal',
      highlightSessionMap: sess?.markedAyahs || {},
      studentMistakesMap: st?.mushafMistakes || null,
      interactivePlay: true,
      disablePlayHighlight: false,
    };
  }
  const canMark = ui.authUser?.role === 'teacher' || ui.authUser?.role === 'supervisor';
  const focusStudent = state?.students?.find((s) => s.id === (ui.logger.studentId || ui.selectedStudentId));
  return {
    interactiveMark: canMark && ui.mushafClickMode === 'mark',
    interactivePlay: !canMark || ui.mushafClickMode === 'listen',
    studentMistakesMap: focusStudent?.mushafMistakes || null,
    surface: 'mushaf',
  };
}

function updateMushafPageHostInPlace(newPage) {
  const host = document.getElementById('mushaf-page-host');
  if (!host) return false;
  const p = Math.max(1, Math.min(604, Number(newPage) || 1));
  const surface = host.dataset.surface || 'mushaf';

  if (surface === 'student') {
    ui.studentMushafPage = p;
    ui.studentAudioSurah = getSurahForPage(p);
  } else if (surface === 'logger') {
    ui.logger.startPage = p;
    if (ui.logger.endPage < p) ui.logger.endPage = p;
  } else if (surface === 'modal' && ui.modal?.type === 'sessionMushaf') {
    ui.modal.page = p;
  } else {
    ui.mushafPage = p;
  }

  host.dataset.page = String(p);
  host.innerHTML = renderMushafPageBlock(p, getMushafHostRenderOptions(surface));

  const pageInput = document.getElementById('mushaf-page-input');
  if (pageInput && surface === 'mushaf') pageInput.value = String(p);
  const surahJump = document.getElementById('mushaf-surah-jump');
  if (surahJump && surface === 'mushaf') {
    const sObj = SURAHS.find((s) => p >= s.startPage && p <= s.endPage);
    if (sObj) surahJump.value = String(sObj.startPage);
  }
  const juzJump = document.getElementById('mushaf-juz-jump');
  if (juzJump && surface === 'mushaf') {
    const jObj = JUZ_LIST[pageToJuz(p) - 1];
    if (jObj) juzJump.value = String(jObj.startPage);
  }

  if (typeof window.__bindMushafHostEvents === 'function') {
    window.__bindMushafHostEvents(host);
  }
  return true;
}

function playSyncedAyah(target, { autoplay = true } = {}) {
  const activePage = getActiveListeningPage(1);
  const resolved = target && target.surahNum && target.ayahNum
    ? {
        surahNum: Number(target.surahNum),
        ayahNum: Number(target.ayahNum),
        page: Number(target.page) || getNextAyahInMushaf(ui.mushaf, activePage, `${target.surahNum}:${target.ayahNum}`, 0)?.page || activePage,
        key: target.key || `${target.surahNum}:${target.ayahNum}`,
      }
    : resolveDefaultAyahForContext(activePage);
  if (!resolved) return;

  ui.syncedAyahPlayMode = true;
  ui.activePlayingAyah = resolved;
  ui.activePlayingSurah = resolved.surahNum;

  const ayahSrc = getAyahAudioSource(resolved.surahNum, resolved.ayahNum, ui.audioReciter, true);
  const audioEl = document.getElementById('quran-audio-player');

  if (!audioEl && ui.modal?.type === 'sessionMushaf' && typeof Audio !== 'undefined') {
    if (!ui._modalAudio) {
      ui._modalAudio = new Audio();
      ui._modalAudio.addEventListener('ended', () => {
        if (ui.syncedAyahPlayMode && ui.modal?.type === 'sessionMushaf') {
          stepSyncedAyah(1);
        }
      });
    }
    if (ui.autoPageTurn && ui.modal.page !== resolved.page) {
      updateMushafPageHostInPlace(resolved.page);
    }
    if (ayahSrc?.url && ui._modalAudio.src !== ayahSrc.url) {
      ui._modalAudio.src = ayahSrc.url;
      ui._modalAudio.load();
    }
    try { ui._modalAudio.playbackRate = Number(ui.audioSpeed) || 1; } catch {}
    ui.isAudioPlaying = Boolean(autoplay);
    highlightAyahInDom(resolved);
    if (autoplay) ui._modalAudio.play().catch(() => {});
    return;
  }

  const pageChanged = ui.autoPageTurn && resolved.page !== activePage;
  let turnedInPlace = false;
  if (pageChanged) {
    turnedInPlace = updateMushafPageHostInPlace(resolved.page);
  } else if (ui.role === 'student' && ui.studentAudioSurah !== resolved.surahNum) {
    ui.studentAudioSurah = resolved.surahNum;
  }

  if (!audioEl || (pageChanged && !turnedInPlace)) {
    ui.pendingAyahAudioPlay = {
      ...resolved,
      url: ayahSrc?.url || '',
      label: ayahSrc?.label || '',
      autoplay,
    };
    render();
    return;
  }

  audioEl.dataset.surahNum = String(resolved.surahNum);
  audioEl.dataset.ayahNum = String(resolved.ayahNum);
  audioEl.dataset.pageNum = String(resolved.page);
  if (ayahSrc?.url && audioEl.src !== ayahSrc.url) {
    audioEl.src = ayahSrc.url;
    audioEl.dataset.fallbackSrc = '';
    audioEl.load();
  }
  audioEl.loop = false;
  try { audioEl.playbackRate = Number(ui.audioSpeed) || 1; } catch {}
  const srcLabel = document.getElementById('audio-source-label');
  if (srcLabel && ayahSrc) {
    srcLabel.textContent = `✨ Ayah Sync: ${ayahSrc.label}`;
  }
  document.querySelectorAll('[data-audio-mode="ayah"]').forEach((b) => b.classList.add('btn-primary'));
  document.querySelectorAll('[data-audio-mode="surah"]').forEach((b) => b.classList.remove('btn-primary'));
  ui.isAudioPlaying = Boolean(autoplay);
  highlightAyahInDom(resolved);
  preloadNextAyah(resolved);
  if (autoplay) {
    audioEl.play().catch(() => {
      ui.isAudioPlaying = false;
      updateInlinePlayButtonUi();
    });
  }
}

function stepSyncedAyah(direction = 1) {
  if (!ui.mushaf) return;
  const page = ui.activePlayingAyah?.page || getActiveListeningPage(1);
  const next = getNextAyahInMushaf(ui.mushaf, page, ui.activePlayingAyah?.key || '', direction);
  if (next) {
    playSyncedAyah(next, { autoplay: true });
  }
}

function downloadJsonBackupFile(stateObj, filenameOverride = '') {
  const summary = buildDailyBackupEmailSummary(stateObj, ui.lang);
  const fname = filenameOverride || summary.filename;
  const bytes = new TextEncoder().encode(summary.jsonContent);
  triggerDownload(
    new Blob([bytes], { type: 'application/json;charset=utf-8;' }),
    fname,
    { bytes, rawText: summary.jsonContent }
  );
  return summary;
}

async function performDailyBackupSend(stateObj, { silent = false } = {}) {
  const settings = stateObj?.backupSettings || {};
  const today = getLocalTodayDateStr();
  try {
    const res = await sendBackupViaWebhookOrEmailJS(stateObj, ui.lang);
    if (res.method === 'mailto') {
      if (silent) return false;
      downloadJsonBackupFile(stateObj, res.summary.filename);
      const a = document.createElement('a');
      a.href = res.mailtoUrl;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    recordBackupLog(stateObj, {
      date: today,
      method: res.method,
      recipientEmail: settings.recipientEmail || '',
      status: 'sent',
      details: `${res.summary.stats.studentsCount} st · ${res.summary.stats.sessionsCount} sess`,
    });
    await saveState(stateObj);
    if (!silent) {
      showToast(t(ui.lang, 'backupSentToast'));
      render();
    }
    return true;
  } catch (err) {
    recordBackupLog(stateObj, {
      date: today,
      method: settings.deliveryMethod || 'mailto',
      recipientEmail: settings.recipientEmail || '',
      status: 'error',
      details: err?.message || 'dispatch_failed',
    });
    await saveState(stateObj);
    if (!silent) {
      showToast(`${t(ui.lang, 'cloudError')}: ${err?.message || 'Backup error'}`);
      render();
    }
    return false;
  }
}

// ---------------- LIVE VOICE RECITATION LISTENER & MISTAKE CORRECTION COACH ----------------

function resetVoiceCoachForPage(pageNum, surface = 'mushaf') {
  ui.voiceCoach.page = Math.max(1, Math.min(604, Number(pageNum) || 1));
  ui.voiceCoach.surface = surface;
  ui.voiceCoach.isListening = false;
  ui.voiceCoach.transcript = '';
  ui.voiceCoach.interim = '';
  ui.voiceCoach.manualInput = '';
  ui.voiceCoach.alignment = null;
  ui.voiceCoach.revealedUpTo = 0;
  ui.voiceCoach.lastAutoCorrectedErrId = '';
  ui.voiceCoach.errorMsg = '';
}

function analyzeVoiceRecitation(pageNum, surface, transcriptText, interimText = '') {
  const p = Math.max(1, Math.min(604, Number(pageNum) || 1));
  ui.voiceCoach.page = p;
  ui.voiceCoach.surface = surface || ui.voiceCoach.surface || 'mushaf';
  ui.voiceCoach.transcript = String(transcriptText || '').trim();
  ui.voiceCoach.interim = String(interimText || '').trim();
  if (!ui.mushaf) return null;

  const pageAyahs = getPageAyahs(ui.mushaf, p);
  const pageWords = buildPageWordStream(pageAyahs);
  const alignment = alignRecitationToPage(pageWords, ui.voiceCoach.transcript);
  ui.voiceCoach.alignment = alignment;
  ui.voiceCoach.revealedUpTo = Math.max(ui.voiceCoach.revealedUpTo || 0, alignment.cursorIndex || 0);

  // If auto-correct audio is enabled and a new mistake was detected, play Sheikh Al-Hudhaifi's exact Ayah
  if (ui.voiceCoach.autoCorrectAudio && alignment.mistakes.length > 0) {
    const newest = alignment.mistakes[alignment.mistakes.length - 1];
    if (newest && newest.id !== ui.voiceCoach.lastAutoCorrectedErrId) {
      ui.voiceCoach.lastAutoCorrectedErrId = newest.id;
      if (ui.voiceCoach.isListening) {
        speechListener.stop();
        ui.voiceCoach.isListening = false;
      }
      playSyncedAyah({ surahNum: newest.surahNum, ayahNum: newest.ayahNum, page: p, key: newest.key }, { autoplay: true });
    }
  }
  return alignment;
}

const speechListener = createSpeechListener({
  lang: 'ar-SA',
  onStateChange: (st) => {
    ui.voiceCoach.isListening = st === 'listening';
    if (st === 'stopped' && ui.authUser) {
      const btn = document.getElementById('toggle-voice-listen-btn');
      if (btn) render();
    }
  },
  onTranscript: ({ combined, interim }) => {
    const p = ui.voiceCoach.page || getActiveListeningPage(1);
    analyzeVoiceRecitation(p, ui.voiceCoach.surface, combined, interim);
    render();
  },
  onError: (err) => {
    ui.voiceCoach.isListening = false;
    if (err === 'not-allowed' || err === 'service-not-allowed') {
      ui.voiceCoach.errorMsg = t(ui.lang, 'reciteMicPermissionDenied');
    } else if (err === 'not_supported') {
      ui.voiceCoach.errorMsg = t(ui.lang, 'reciteMicUnsupportedMsg');
    } else {
      ui.voiceCoach.errorMsg = String(err);
    }
    showToast(ui.voiceCoach.errorMsg);
    render();
  },
});

function renderVoiceRecitationCoach(pageNum, surface = 'mushaf') {
  const p = Math.max(1, Math.min(604, Number(pageNum) || 1));
  const isSamePage = ui.voiceCoach.page === p;
  const listening = isSamePage && ui.voiceCoach.isListening;
  const al = isSamePage ? ui.voiceCoach.alignment : null;
  const mistakes = al?.mistakes || [];
  const transcript = isSamePage ? ui.voiceCoach.transcript : '';
  const pct = al && al.totalWords > 0 ? Math.min(100, Math.round((al.cursorIndex / al.totalWords) * 100)) : 0;
  const canApplyToLogger = surface === 'logger' && Boolean(al && al.processedCount > 0);
  const micSupported = isSpeechRecognitionSupported();

  return `
    <div class="recite-coach-card ${listening ? 'is-listening' : ''}" id="voice-recite-coach" data-voice-page="${p}" data-voice-surface="${surface}">
      <div class="row-between" style="flex-wrap:wrap; gap:8px;">
        <div>
          <strong style="font-size: 14px; color: var(--primary); display:flex; align-items:center; gap:6px;">
            ${listening ? '<span class="mic-live-dot"></span>' : ''}
            <span>${escapeHtml(t(ui.lang, 'reciteCoachTitle'))}</span>
          </strong>
          <div class="muted" style="font-size: 12px; margin-top: 2px;">${escapeHtml(t(ui.lang, 'reciteCoachSubtitle'))}</div>
        </div>
        <div class="row-wrap" style="gap: 6px;">
          <button type="button" class="btn btn-sm ${listening ? 'btn-gold' : 'btn-primary'}" id="toggle-voice-listen-btn" data-voice-page="${p}" data-voice-surface="${surface}">
            ${escapeHtml(listening ? t(ui.lang, 'reciteStopMicBtn') : t(ui.lang, 'reciteStartMicBtn'))}
          </button>
          <button type="button" class="btn btn-sm" id="voice-hint-btn" data-voice-page="${p}" data-voice-surface="${surface}" ${!ui.mushaf ? 'disabled' : ''}>
            ${escapeHtml(t(ui.lang, 'reciteHintBtn'))}
          </button>
          <button type="button" class="btn btn-sm" id="voice-reset-btn" data-voice-page="${p}" data-voice-surface="${surface}">
            ${escapeHtml(t(ui.lang, 'reciteResetBtn'))}
          </button>
        </div>
      </div>

      <div class="row-wrap" style="gap: 12px; align-items: center; font-size: 12.5px;">
        <label style="display:inline-flex; align-items:center; gap:6px; font-weight:600; cursor:pointer;">
          <input type="checkbox" id="voice-hide-text-chk" data-voice-page="${p}" data-voice-surface="${surface}" ${isSamePage && ui.voiceCoach.hideText ? 'checked' : ''} />
          <span>${escapeHtml(t(ui.lang, 'reciteHideTextToggle'))}</span>
        </label>
        <label style="display:inline-flex; align-items:center; gap:6px; font-weight:600; cursor:pointer;">
          <input type="checkbox" id="voice-autocorrect-audio-chk" ${ui.voiceCoach.autoCorrectAudio ? 'checked' : ''} />
          <span>${escapeHtml(t(ui.lang, 'reciteAutoCorrectAudioToggle'))}</span>
        </label>
      </div>

      ${
        ui.voiceCoach.errorMsg
          ? `<div class="badge badge-atRisk" style="white-space:normal; line-height:1.45;">⚠ ${escapeHtml(ui.voiceCoach.errorMsg)}</div>`
          : !micSupported
            ? `<div class="muted" style="font-size: 12px;">ℹ️ ${escapeHtml(t(ui.lang, 'reciteMicUnsupportedMsg'))}</div>`
            : ''
      }

      ${
        al
          ? `<div class="recite-stats-bar">
               <span class="badge ${al.accuracy >= 90 ? 'badge-excellent' : al.accuracy >= 75 ? 'badge-good' : 'badge-atRisk'}">
                 ${escapeHtml(t(ui.lang, 'reciteAccuracyLabel'))}: ${al.accuracy}%
               </span>
               <span class="badge badge-good">
                 ${escapeHtml(t(ui.lang, 'reciteProgressLabel'))}: ${al.cursorIndex}/${al.totalWords} (${pct}%)
               </span>
               <span class="badge ${mistakes.length === 0 ? 'badge-excellent' : 'badge-needsReview'}">
                 ${escapeHtml(t(ui.lang, 'reciteMistakesFoundLabel'))}: ${mistakes.length}
               </span>
               ${
                 al.completedPage
                   ? `<span class="badge badge-excellent">${escapeHtml(t(ui.lang, 'recitePageCompletedMsg', { accuracy: al.accuracy }))}</span>`
                   : ''
               }
               ${
                 canApplyToLogger
                   ? `<button type="button" class="btn btn-primary btn-sm" id="voice-apply-to-logger-btn">${escapeHtml(t(ui.lang, 'reciteApplyToLoggerBtn'))}</button>`
                   : ''
               }
             </div>`
          : ''
      }

      ${
        listening || transcript
          ? `<div class="recite-transcript-box" dir="rtl">
               <span class="muted" style="font-size: 11.5px; font-weight: 700;">${escapeHtml(t(ui.lang, 'reciteLiveTranscriptLabel'))}</span>
               <span>${escapeHtml(transcript || t(ui.lang, 'reciteListeningNow'))}</span>
             </div>`
          : ''
      }

      ${
        al
          ? mistakes.length === 0
            ? `<div class="muted" style="font-size: 12.5px; color: var(--success); font-weight: 600;">✓ ${escapeHtml(t(ui.lang, 'reciteNoMistakesYet'))}</div>`
            : `<div class="recite-mistakes-list">
                 ${mistakes
                   .map(
                     (err) => `
                   <div class="recite-mistake-item type-${escapeHtml(err.type)}">
                     <div class="row-between" style="gap: 6px; flex-wrap: wrap;">
                       <strong>${escapeHtml(getSurahName(err.surahNum))} : ${err.ayahNum}</strong>
                       <span class="badge badge-needsReview" style="font-size: 10.5px;">${escapeHtml(t(ui.lang, `mistakes.${err.type}`))}</span>
                     </div>
                     <div>
                       <span class="muted">${escapeHtml(t(ui.lang, 'reciteExpectedWordLabel'))}:</span>
                       <strong style="color: var(--primary); font-family: 'Amiri Quran', serif; font-size: 16px;">${escapeHtml(err.expectedWord)}</strong>
                       ·
                       <span class="muted">${escapeHtml(t(ui.lang, 'reciteSpokenWordLabel'))}:</span>
                       <span style="color: var(--danger);">${escapeHtml(err.spokenWord || t(ui.lang, 'reciteSkippedWordLabel'))}</span>
                     </div>
                     <div class="row-wrap" style="gap: 6px; margin-top: 2px;">
                       <button type="button" class="btn btn-gold btn-sm" data-voice-hear-ayah="${escapeHtml(err.key)}" data-voice-page="${p}">
                         ${escapeHtml(t(ui.lang, 'reciteHearCorrectionBtn'))}
                       </button>
                     </div>
                   </div>
                 `
                   )
                   .join('')}
               </div>`
          : ''
      }

      <details ${!micSupported ? 'open' : ''}>
        <summary style="cursor:pointer; font-size: 12px; font-weight: 700; color: var(--primary);">${escapeHtml(t(ui.lang, 'reciteManualTestToggle'))}</summary>
        <div id="voice-manual-form" data-voice-page="${p}" data-voice-surface="${surface}" class="row-wrap" style="margin-top: 8px; gap: 6px;">
          <input id="voice-manual-input" class="input" dir="rtl" style="flex:1; min-width: 200px;" placeholder="${escapeHtml(t(ui.lang, 'reciteManualTestPlaceholder'))}" value="${escapeHtml(isSamePage ? ui.voiceCoach.manualInput : '')}" />
          <button type="button" class="btn btn-primary btn-sm" id="voice-manual-submit-btn">${escapeHtml(t(ui.lang, 'reciteManualAnalyzeBtn'))}</button>
        </div>
      </details>
    </div>
  `;
}

// ---------------- FULL MUSHAF RENDERER ----------------

function renderMushafPageBlock(pageNum, optionsOrInteractive = false) {
  if (!ui.mushaf) {
    return `<div class="card" style="text-align:center; padding: 28px;"><p class="muted">${escapeHtml(t(ui.lang, 'mushafLoading'))}</p></div>`;
  }
  const opts = typeof optionsOrInteractive === 'boolean'
    ? { interactiveMark: optionsOrInteractive }
    : (optionsOrInteractive || {});

  const p = Math.max(1, Math.min(604, Number(pageNum) || 1));
  const ayahs = getPageAyahs(ui.mushaf, p);
  const juzNum = pageToJuz(p);
  const surface = opts.surface || 'mushaf';
  const sessionMarksMap = opts.highlightSessionMap || (surface === 'modal' ? {} : ui.markedAyahs);
  const savedMistakesPageMap = opts.studentMistakesMap?.[String(p)] || null;
  const activeSurah = !opts.disablePlayHighlight ? (Number(ui.activePlayingAyah?.surahNum) || Number(ui.activePlayingSurah) || null) : null;

  // Group consecutive ayahs on the same page into Surah sections for clear whole-Surah + active-Ayah highlighting
  const surahGroups = [];
  for (const [rawSurahNum, rawAyahNum, rawText] of ayahs) {
    const sNum = Number(rawSurahNum);
    const aNum = Number(rawAyahNum);
    const lastGroup = surahGroups[surahGroups.length - 1];
    if (!lastGroup || lastGroup.surahNum !== sNum) {
      surahGroups.push({
        surahNum: sNum,
        startsAtFirstAyah: aNum === 1,
        ayahs: [[sNum, aNum, rawText]],
      });
    } else {
      lastGroup.ayahs.push([sNum, aNum, rawText]);
    }
  }

  let html = '';
  let lastSurah = null;
  let voiceWordCounter = 0;
  for (const group of surahGroups) {
    const sInfo = getSurah(group.surahNum);
    const isSurahPlaying = activeSurah === group.surahNum;
    const surahPlayBtnLabel = isSurahPlaying && ui.isAudioPlaying ? '⏸' : t(ui.lang, 'playThisSurahBtn');

    html += `<div class="mushaf-surah-section ${isSurahPlaying ? 'surah-playing' : ''}" data-surah-section="${group.surahNum}">`;
    if (group.startsAtFirstAyah) {
      html += `
        <div class="mushaf-surah-banner ${isSurahPlaying ? 'surah-playing' : ''}" data-surah-banner="${group.surahNum}">
          <span>سورة ${escapeHtml(sInfo.ar)} (${sInfo.num})</span>
          <div class="row-wrap" style="gap: 6px; align-items: center;">
            <span class="surah-playing-pill" data-surah-playing-pill ${isSurahPlaying ? '' : 'hidden'}>${escapeHtml(t(ui.lang, 'surahPlayingBadge'))}</span>
            ${surface !== 'modal' ? `<button type="button" class="btn btn-sm surah-inline-play-btn" data-play-surah-inline="${group.surahNum}">${escapeHtml(surahPlayBtnLabel)}</button>` : ''}
          </div>
        </div>
      `;
      if (group.surahNum !== 1 && group.surahNum !== 9) {
        html += `<div class="mushaf-bismillah">${escapeHtml(t('ar', 'bismillah'))}</div>`;
      }
    } else {
      html += `
        <div class="mushaf-surah-continuation ${isSurahPlaying ? 'surah-playing' : ''}" data-surah-banner="${group.surahNum}">
          <span>سورة ${escapeHtml(sInfo.ar)} (${sInfo.num}) <span style="font-weight: 500; opacity: 0.85;">${escapeHtml(t(ui.lang, 'surahContinueLabel'))}</span></span>
          <div class="row-wrap" style="gap: 6px; align-items: center;">
            <span class="surah-playing-pill" data-surah-playing-pill ${isSurahPlaying ? '' : 'hidden'}>${escapeHtml(t(ui.lang, 'surahPlayingBadge'))}</span>
            ${surface !== 'modal' ? `<button type="button" class="btn btn-sm surah-inline-play-btn" data-play-surah-inline="${group.surahNum}">${escapeHtml(surahPlayBtnLabel)}</button>` : ''}
          </div>
        </div>
      `;
    }

    for (const [surahNum, ayahNum, rawText] of group.ayahs) {
      let cleanText = String(rawText || '').replace(/^\uFEFF/, '');
      if (ayahNum === 1 && surahNum !== 1 && surahNum !== 9) {
        cleanText = cleanText.replace(/^بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\s*/, '');
      }
      const key = `${surahNum}:${ayahNum}`;
      const markedType = sessionMarksMap?.[key];
      const savedErr = savedMistakesPageMap?.[key];
      const isPlaying = ui.activePlayingAyah?.key === key && (!opts.disablePlayHighlight);
      const isVoiceActiveOnPage =
        surface !== 'modal' &&
        ui.voiceCoach.page === p &&
        (ui.voiceCoach.isListening || Boolean(ui.voiceCoach.transcript) || ui.voiceCoach.hideText || (ui.voiceCoach.revealedUpTo || 0) > 0);
      const isVoiceCurrentAyah = isVoiceActiveOnPage && ui.voiceCoach.alignment?.currentWord?.key === key;

      const classes = ['ayah-span'];
      if (markedType) classes.push(`marked-${markedType}`);
      if (savedErr) classes.push('student-saved-mistake', `saved-${savedErr.type}`);
      if (isPlaying || isVoiceCurrentAyah) classes.push('ayah-playing');

      const titleAttr = savedErr
        ? `title="${escapeHtml(`${t(ui.lang, `mistakes.${savedErr.type}`)} (${savedErr.count || 1}x)`)}"`
        : '';

      let renderedAyahBody = escapeHtml(cleanText);
      if (isVoiceActiveOnPage) {
        const wordStates = ui.voiceCoach.alignment?.wordStates || {};
        const cursorIdx = ui.voiceCoach.alignment?.cursorIndex || 0;
        const revealedUpTo = Math.max(cursorIdx, ui.voiceCoach.revealedUpTo || 0);
        const tokens = cleanText.split(/\s+/).filter(Boolean);
        renderedAyahBody = tokens
          .map((tok) => {
            const norm = normalizeQuranWord(tok);
            if (!norm) return escapeHtml(tok);
            const idx = voiceWordCounter++;
            const st = wordStates[idx];
            const wClasses = ['mushaf-word'];
            if (st?.status) wClasses.push(`word-${st.status}`);
            if (idx === cursorIdx && (ui.voiceCoach.isListening || ui.voiceCoach.transcript)) wClasses.push('word-current');
            if (ui.voiceCoach.hideText && idx >= revealedUpTo && !st) wClasses.push('word-hidden');
            return `<span class="${wClasses.join(' ')}" data-word-idx="${idx}">${escapeHtml(tok)}</span>`;
          })
          .join(' ');
      }

      html += `<span class="${classes.join(' ')}" data-ayah-key="${key}" data-surah-num="${surahNum}" data-ayah-num="${ayahNum}" data-page-num="${p}" ${opts.interactiveMark ? `data-mark-ayah="${key}"` : ''} ${opts.interactivePlay ? `data-play-ayah="${key}"` : ''} ${titleAttr}>${renderedAyahBody}<span class="ayah-num">${ayahNum}</span></span> `;
      lastSurah = surahNum;
    }
    html += `</div>`;
  }

  const showActiveBar = surface !== 'modal' && (ui.activePlayingAyah || opts.interactivePlay || ui.syncedAyahPlayMode);

  return `
    <div class="mushaf-page-frame" data-mushaf-surface="${surface}">
      <div class="row-wrap" style="justify-content: space-between; border-bottom: 1px solid var(--mushaf-border); padding-bottom: 10px; margin-bottom: 10px;">
        <strong>${escapeHtml(t(ui.lang, 'juzLabel'))} ${juzNum} — ${escapeHtml(ui.lang === 'ar' ? JUZ_LIST[juzNum - 1].ar : JUZ_LIST[juzNum - 1].en)}</strong>
        <span class="badge badge-good">${escapeHtml(t(ui.lang, 'mushafPageLabel'))} ${p} / 604</span>
      </div>
      ${
        showActiveBar
          ? `<div class="active-ayah-bar">
               <span id="active-ayah-indicator-text" style="font-weight: 600; color: var(--primary);">
                 ${
                   ui.activePlayingAyah
                     ? `${escapeHtml(t(ui.lang, 'syncPlayingLabel'))}: ${escapeHtml(getAyahIndicatorLabel(ui.activePlayingAyah))}`
                     : escapeHtml(t(ui.lang, 'clickAnyAyahToPlay'))
                 }
               </span>
               <div class="row-wrap" style="gap: 4px;">
                 <button type="button" class="btn btn-sm ${ui.isAudioPlaying ? 'btn-gold' : 'btn-primary'}" id="mushaf-inline-play-btn" ${!ui.mushaf ? 'disabled' : ''}>
                   ${escapeHtml(ui.isAudioPlaying ? t(ui.lang, 'pauseFollowBtn') : t(ui.lang, 'playFollowBtn'))}
                 </button>
                 <button type="button" class="btn btn-sm" data-step-ayah="-1">${escapeHtml(t(ui.lang, 'prevAyahBtn'))}</button>
                 <button type="button" class="btn btn-sm" data-step-ayah="1">${escapeHtml(t(ui.lang, 'nextAyahBtn'))}</button>
               </div>
             </div>`
          : ''
      }
      <div class="mushaf-text" style="font-size: ${ui.mushafFontSize}px;">
        ${html}
      </div>
      <div class="row-wrap" style="justify-content: space-between; border-top: 1px solid var(--mushaf-border); padding-top: 12px; margin-top: 16px;">
        <button type="button" class="btn btn-sm" data-mushaf-nav="${Math.max(1, p - 1)}" data-nav-surface="${surface}" ${p <= 1 ? 'disabled' : ''}>${escapeHtml(t(ui.lang, 'mushafPrevPage'))}</button>
        <span class="muted">${lastSurah ? escapeHtml(getSurahName(lastSurah)) : ''}</span>
        <button type="button" class="btn btn-sm" data-mushaf-nav="${Math.min(604, p + 1)}" data-nav-surface="${surface}" ${p >= 604 ? 'disabled' : ''}>${escapeHtml(t(ui.lang, 'mushafNextPage'))}</button>
      </div>
    </div>
  `;
}

function renderQuranAudioBar(surahNum, compact = false, showSurahSelect = false) {
  const s = getSurah(surahNum);
  const localCount = Object.keys(ui.localAudioMap || {}).length;
  const activeReciter = ui.audioReciter || 'hudhaifi_local';
  const surahSrc = getSurahAudioSource(s.num, activeReciter, ui.localAudioMap);

  const contextPage = getActiveListeningPage(s.startPage);
  const isAyahSyncActive = ui.syncedAyahPlayMode && activeReciter !== 'local';
  const currentActiveMatchesPage = ui.activePlayingAyah && Number(ui.activePlayingAyah.page) === contextPage;
  const syncedAyah = isAyahSyncActive && ui.mushaf
    ? (ui.pendingAyahAudioPlay || (currentActiveMatchesPage ? ui.activePlayingAyah : null) || resolveDefaultAyahForContext(contextPage, ui.activePlayingSurah || s.num))
    : null;
  const ayahSrc = syncedAyah ? getAyahAudioSource(syncedAyah.surahNum, syncedAyah.ayahNum, activeReciter, true) : null;
  const effectiveSrcUrl = ayahSrc?.url || surahSrc?.url || '';
  const effectiveLabel = ayahSrc ? `✨ Ayah Sync: ${ayahSrc.label}` : surahSrc?.label || '';
  const effectiveFallback = ayahSrc ? '' : (surahSrc?.fallbackUrl || '');

  return `
    <div class="card" style="padding: ${compact ? '12px' : '14px 16px'}; border-color: var(--primary); background: var(--surface-subtle);">
      <div class="card-header" style="margin-bottom: 10px;">
        <div>
          <h3 class="card-title" style="font-size: 14px;">🔊 ${escapeHtml(t(ui.lang, showSurahSelect ? 'studentAudioTitle' : 'audioTitle'))} — <span id="audio-surah-heading" style="color: var(--primary);">${escapeHtml(getSurahName(s.num))}</span></h3>
          ${
            localCount > 0
              ? `<div class="muted" style="font-size: 12px; color: var(--primary); font-weight: 600;">${escapeHtml(t(ui.lang, 'audioLinkedBadge', { count: localCount }))}${ui.localAudioFolderName ? ` (${escapeHtml(ui.localAudioFolderName)})` : ''}</div>`
              : ''
          }
        </div>
        <div class="row-wrap">
          <input type="file" id="audio-folder-input" webkitdirectory directory multiple accept="audio/*" style="display:none;" />
          <input type="file" id="audio-files-input" multiple accept="audio/*" style="display:none;" />
          ${surahSrc ? `<a href="${escapeHtml(surahSrc.downloadUrl)}" download="${escapeHtml(surahSrc.label)}" target="_blank" rel="noopener" class="btn btn-gold btn-sm" style="text-decoration:none;">${escapeHtml(t(ui.lang, 'downloadSurahMp3Btn'))}</a>` : ''}
          ${showSurahSelect ? `<button type="button" class="btn btn-sm" data-open-mushaf-page="${s.startPage}">${escapeHtml(t(ui.lang, 'openMushafBtn'))}</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" id="link-audio-folder-btn">${escapeHtml(t(ui.lang, 'audioLinkFolderBtn'))}</button>
          <button type="button" class="btn btn-sm" id="link-audio-files-btn">${escapeHtml(t(ui.lang, 'audioLinkFilesBtn'))}</button>
        </div>
      </div>

      <div class="row-wrap" style="margin-bottom: 10px; gap: 8px; align-items: center;">
        ${
          showSurahSelect
            ? `<select id="audio-surah-select" class="select" style="width:auto; min-width: 175px; padding:6px 10px; font-size:12px;">
                 ${SURAHS.map((x) => `<option value="${x.num}" ${x.num === s.num ? 'selected' : ''}>${escapeHtml(ui.lang === 'ar' ? `${x.num}. سورة ${x.ar}` : `${x.num}. ${x.en}`)}</option>`).join('')}
               </select>`
            : ''
        }
        <select id="audio-reciter-select" class="select" style="width:auto; min-width: 210px; padding:6px 10px; font-size:12px;">
          ${QURAN_RECITERS.map((r) => `<option value="${r.id}" ${activeReciter === r.id ? 'selected' : ''}>${escapeHtml(ui.lang === 'ar' ? r.nameAr : r.nameEn)}</option>`).join('')}
        </select>
        <div class="row-wrap" style="gap: 4px;">
          <button type="button" class="btn btn-sm ${isAyahSyncActive ? 'btn-primary' : ''}" data-audio-mode="ayah" id="play-synced-ayah-btn" ${!ui.mushaf || activeReciter === 'local' ? 'disabled' : ''}>
            ${escapeHtml(t(ui.lang, 'audioModeAyahBtn'))}
          </button>
          <button type="button" class="btn btn-sm ${!isAyahSyncActive ? 'btn-primary' : ''}" data-audio-mode="surah">
            ${escapeHtml(t(ui.lang, 'audioModeSurahBtn'))}
          </button>
        </div>
        <button type="button" class="btn btn-sm" data-step-ayah="-1" ${!ui.mushaf ? 'disabled' : ''}>${escapeHtml(t(ui.lang, 'prevAyahBtn'))}</button>
        <button type="button" class="btn btn-sm" data-step-ayah="1" ${!ui.mushaf ? 'disabled' : ''}>${escapeHtml(t(ui.lang, 'nextAyahBtn'))}</button>
        <button type="button" class="btn btn-sm" data-audio-surah="${Math.max(1, s.num - 1)}" ${s.num <= 1 ? 'disabled' : ''}>${escapeHtml(t(ui.lang, 'audioPrevSurah'))}</button>
        <button type="button" class="btn btn-sm" data-audio-surah="${Math.min(114, s.num + 1)}" ${s.num >= 114 ? 'disabled' : ''}>${escapeHtml(t(ui.lang, 'audioNextSurah'))}</button>
        <select id="audio-speed-select" class="select" style="width:auto; padding:6px 8px; font-size:12px;" title="${escapeHtml(t(ui.lang, 'audioSpeedLabel'))}">
          ${[0.75, 1, 1.25, 1.5].map((sp) => `<option value="${sp}" ${Number(ui.audioSpeed) === sp ? 'selected' : ''}>${sp}x</option>`).join('')}
        </select>
        <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:600; cursor:pointer;">
          <input type="checkbox" id="audio-loop-checkbox" ${ui.audioLoop ? 'checked' : ''} />
          <span>🔁 ${escapeHtml(t(ui.lang, 'audioRepeatLabel'))}</span>
        </label>
        <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:600; cursor:pointer;">
          <input type="checkbox" id="audio-auto-page-turn" ${ui.autoPageTurn ? 'checked' : ''} />
          <span>📄 ${escapeHtml(t(ui.lang, 'autoPageTurnLabel'))}</span>
        </label>
      </div>

      ${
        effectiveSrcUrl
          ? `<div class="stack-sm">
               <audio id="quran-audio-player" controls preload="metadata" ${ui.audioLoop && !isAyahSyncActive ? 'loop' : ''} src="${escapeHtml(effectiveSrcUrl)}" data-fallback-src="${escapeHtml(effectiveFallback)}" data-surah-num="${syncedAyah?.surahNum || s.num}" data-ayah-num="${syncedAyah?.ayahNum || 1}" data-page-num="${syncedAyah?.page || contextPage}" style="width: 100%; height: 40px;"></audio>
               <div class="row-between" style="flex-wrap: wrap; gap: 6px;">
                 <div class="muted" id="audio-source-label" style="font-size: 11.5px;" dir="ltr">${ayahSrc ? '✨' : (surahSrc?.isLocal ? '📁 Local Offline:' : '🌐 Stream:')} ${escapeHtml(effectiveLabel)}</div>
                 ${!isAyahSyncActive ? `<div class="muted" style="font-size: 11.5px;">${escapeHtml(t(ui.lang, 'approxSurahSyncNote'))}</div>` : ''}
               </div>
             </div>`
          : `<div class="muted" style="font-size: 12.5px; padding: 8px 10px; border-radius: 8px; border: 1px dashed var(--border); background: var(--surface);">
               ${escapeHtml(t(ui.lang, 'audioNoLocalFile'))}
             </div>`
      }
    </div>
  `;
}

function renderMushafView() {
  const canMark = ui.authUser.role === 'teacher' || ui.authUser.role === 'supervisor';
  const currentSurahNum = getSurahForPage(ui.mushafPage);
  const focusStudent = state.students.find((s) => s.id === (ui.logger.studentId || ui.selectedStudentId));

  return `
    <section class="stack-md">
      ${renderQuranAudioBar(currentSurahNum, false)}

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(t(ui.lang, 'mushafTitle'))}</h2>
            <p class="muted" style="margin: 2px 0 0;">${ui.mushaf ? `${ui.mushaf.totalSurahs} سورة · ${ui.mushaf.totalAyahs} آية · ${ui.mushaf.totalPages} صفحة` : ''}</p>
          </div>
          <div class="row-wrap">
            ${
              canMark && focusStudent && Number(focusStudent.lastRecitationPage) > 0
                ? `<button type="button" class="btn btn-gold btn-sm" id="jump-focus-student-page-btn" data-mushaf-nav="${focusStudent.lastRecitationPage}" data-nav-surface="mushaf">
                     ${escapeHtml(t(ui.lang, 'openLastStudentPageBtn'))} (${focusStudent.lastRecitationPage})
                   </button>`
                : ''
            }
            <select id="mushaf-surah-jump" class="select" style="width:auto; padding:6px 10px; font-size:12px;">
              ${SURAHS.map((s) => `<option value="${s.startPage}" ${ui.mushafPage >= s.startPage && ui.mushafPage <= s.endPage ? 'selected' : ''}>${escapeHtml(ui.lang === 'ar' ? `${s.num}. ${s.ar}` : `${s.num}. ${s.en}`)}</option>`).join('')}
            </select>
            <select id="mushaf-juz-jump" class="select" style="width:auto; padding:6px 10px; font-size:12px;">
              ${JUZ_LIST.map((j) => `<option value="${j.startPage}" ${pageToJuz(ui.mushafPage) === j.num ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'juzLabel'))} ${j.num} — ${escapeHtml(ui.lang === 'ar' ? j.ar : j.en)}</option>`).join('')}
            </select>
            <input id="mushaf-page-input" type="number" min="1" max="604" value="${ui.mushafPage}" class="input" style="width: 78px; padding:6px 8px;" />
            <button type="button" class="btn btn-sm" id="mushaf-font-dec">A−</button>
            <button type="button" class="btn btn-sm" id="mushaf-font-inc">A+</button>
          </div>
        </div>

        <!-- Search Ayahs -->
        <form id="mushaf-search-form" class="row-wrap" style="margin-bottom: 12px;">
          <input id="mushaf-search-input" class="input" style="flex:1; min-width:200px;" value="${escapeHtml(ui.mushafSearch)}" placeholder="${escapeHtml(t(ui.lang, 'mushafSearchPlaceholder'))}" />
          <button type="submit" class="btn btn-primary btn-sm">${escapeHtml(t(ui.lang, 'mushafSearchBtn'))}</button>
        </form>

        ${
          ui.mushafSearch.trim().length >= 2
            ? `<div style="border:1px solid var(--border); border-radius:10px; padding:10px 12px; margin-bottom:12px; background:var(--surface-subtle);">
                 <strong style="font-size:12.5px;">${escapeHtml(t(ui.lang, 'mushafSearchResults', { count: ui.mushafResults.length }))}</strong>
                 ${
                   ui.mushafResults.length === 0
                     ? `<p class="muted" style="margin:4px 0 0;">${escapeHtml(t(ui.lang, 'mushafNoResults'))}</p>`
                     : `<div class="stack-sm" style="max-height: 200px; overflow-y:auto; margin-top:8px;">
                          ${ui.mushafResults
                            .map(
                              (r) => `
                            <button type="button" class="btn btn-sm" style="justify-content:space-between; text-align:start; white-space:normal;" data-mushaf-nav="${r.page}" data-nav-surface="mushaf">
                              <span style="font-family: 'Amiri Quran', 'Scheherazade New', serif; font-size: 16px; line-height: 2;">${escapeHtml(r.text.slice(0, 110))}${r.text.length > 110 ? '…' : ''}</span>
                              <span class="badge badge-good">${escapeHtml(getSurahName(r.surahNum))} : ${r.ayahNum} (ص ${r.page})</span>
                            </button>
                          `
                            )
                            .join('')}
                        </div>`
                 }
               </div>`
            : ''
        }

        ${
          canMark
            ? `<div class="row-wrap" style="margin-bottom: 10px; padding: 8px 12px; border-radius: 10px; background: var(--primary-soft); justify-content: space-between; gap: 8px;">
                 <div class="row-wrap" style="gap: 6px; align-items: center;">
                   <span style="font-size: 12px; font-weight: 700; color: var(--primary);">${escapeHtml(t(ui.lang, 'clickAyahActionLabel'))}</span>
                   <button type="button" class="btn btn-sm ${ui.mushafClickMode === 'listen' ? 'btn-primary' : ''}" data-mushaf-click-mode="listen">${escapeHtml(t(ui.lang, 'clickActionListen'))}</button>
                   <button type="button" class="btn btn-sm ${ui.mushafClickMode === 'mark' ? 'btn-primary' : ''}" data-mushaf-click-mode="mark">${escapeHtml(t(ui.lang, 'clickActionMark'))}</button>
                 </div>
                 ${
                   ui.mushafClickMode === 'mark'
                     ? `<div class="row-wrap">
                          ${Object.entries(MISTAKE_WEIGHTS)
                            .map(
                              ([k, w]) =>
                                `<button type="button" class="btn btn-sm ${ui.activeMistakeBrush === k ? 'btn-primary' : ''}" data-brush="${k}">${escapeHtml(t(ui.lang, `mistakes.${k}`))} (${w.toFixed(2)})</button>`
                            )
                            .join('')}
                          <button type="button" class="btn btn-sm ${ui.activeMistakeBrush === 'clear' ? 'btn-primary' : ''}" data-brush="clear">${escapeHtml(t(ui.lang, 'mistakeBrushClear'))}</button>
                          ${
                            focusStudent &&
                            canEditStudentProgress(state, ui.authUser, focusStudent.id) &&
                            Object.keys(focusStudent.mushafMistakes?.[String(ui.mushafPage)] || {}).length > 0
                              ? `<button type="button" class="btn btn-sm" style="color:var(--danger);" data-clear-page-mistakes="${focusStudent.id}" data-page="${ui.mushafPage}">
                                   ${escapeHtml(t(ui.lang, 'clearPageMistakesBtn'))} (${Object.keys(focusStudent.mushafMistakes[String(ui.mushafPage)]).length})
                                 </button>`
                              : ''
                          }
                        </div>`
                     : `<span class="muted" style="font-size: 12px;">${escapeHtml(t(ui.lang, 'clickAnyAyahToPlay'))}</span>`
                 }
               </div>`
            : ''
        }
      </div>

      ${renderVoiceRecitationCoach(ui.mushafPage, 'mushaf')}

      <div id="mushaf-page-host" data-surface="mushaf" data-page="${ui.mushafPage}">
        ${renderMushafPageBlock(ui.mushafPage, {
          interactiveMark: canMark && ui.mushafClickMode === 'mark',
          interactivePlay: !canMark || ui.mushafClickMode === 'listen',
          studentMistakesMap: focusStudent?.mushafMistakes || null,
          surface: 'mushaf',
        })}
      </div>

      ${
        isSuperiorUser(ui.authUser)
          ? `<!-- SHA-256 Quran File Verifier (Superior Only) -->
      <div class="card">
        <div class="card-header" style="margin-bottom: 8px;">
          <div>
            <h3 class="card-title" style="font-size: 14px;">${escapeHtml(t(ui.lang, 'mushafShaTitle'))}</h3>
            <div class="muted" dir="ltr" style="font-family: monospace; font-size: 11.5px; word-break: break-all;">SHA-256: ${EXPECTED_QURAN_SHA256}</div>
          </div>
          <div>
            <input type="file" id="quran-file-input" accept=".json,.txt" style="display:none;" />
            <button type="button" class="btn btn-gold btn-sm" id="upload-quran-btn">${escapeHtml(t(ui.lang, 'mushafUploadBtn'))}</button>
          </div>
        </div>
        ${
          ui.shaStatus
            ? `<div class="badge ${ui.shaStatus.matched ? 'badge-excellent' : 'badge-good'}" style="white-space:normal; word-break:break-all;">
                 ${escapeHtml(ui.shaStatus.matched ? t(ui.lang, 'mushafShaMatched') : t(ui.lang, 'mushafShaMismatch', { hash: ui.shaStatus.sha256 }))}
               </div>`
            : ''
        }
      </div>`
          : ''
      }
    </section>
  `;
}

// ---------------- TEACHER VIEW (DEFAULT OWN HALAQAH + CROSS-HALAQAH SWITCHER + SUB-SECTIONS) ----------------

function getNameInitial(name) {
  const clean = String(name || '').trim();
  return clean ? clean.charAt(0) : '•';
}

function formatQuarterPagesLabel(val, lang) {
  const n = Math.max(0.25, Math.round(Number(val) * 4) / 4);
  const whole = Math.floor(n);
  const rem = Math.round((n - whole) * 4);
  const numStr = rem === 0 ? String(whole) : n.toFixed(2).replace(/0$/, '');
  if (lang === 'ar') {
    if (n === 0.25) return '0.25 (ربع صفحة)';
    if (n === 0.5) return '0.5 (نصف صفحة)';
    if (n === 0.75) return '0.75 (ثلاثة أرباع)';
    if (n === 1) return '1 (صفحة واحدة)';
    if (n === 1.25) return '1.25 (صفحة وربع)';
    if (n === 1.5) return '1.5 (صفحة ونصف)';
    if (n === 1.75) return '1.75 (صفحة وثلاثة أرباع)';
    if (n === 2) return '2 (صفحتان)';
    const fracAr = rem === 1 ? ' وربع' : rem === 2 ? ' ونصف' : rem === 3 ? ' وثلاثة أرباع' : '';
    return `${numStr} (${whole} ${whole <= 10 ? 'صفحات' : 'صفحة'}${fracAr})`;
  }
  if (n === 0.25) return '0.25 (¼ page)';
  if (n === 0.5) return '0.5 (½ page)';
  if (n === 0.75) return '0.75 (¾ page)';
  if (n === 1) return '1 (1 page)';
  return `${numStr} pages`;
}

function renderSimpleTeacherMode({ scoped, visibleStudents, stageCounts, todayAtt, activeCircles, ownCircleIds, isTeacher, isReadOnlyOther }) {
  const today = todayIso();
  const sf = ui.simpleForm || {
    openStudentId: '',
    progressStudentId: '',
    hifzJuz: 30,
    hifzSurah: 78,
    hifzStartAyah: 1,
    hifzEndAyah: 40,
    hifzResult: 'itqan',
    reviewJuz: 0,
    reviewSurah: 0,
    reviewStartAyah: 1,
    reviewEndAyah: 1,
    reviewResult: 'itqan',
  };
  const ayahWord = t(ui.lang, 'ayahShort');

  const hifzJuzNum = Math.max(1, Math.min(30, Number(sf.hifzJuz) || 30));
  const hifzSurahs = getSurahsInJuz(hifzJuzNum);
  const activeHifzSurah = hifzSurahs.some((s) => s.num === Number(sf.hifzSurah)) ? Number(sf.hifzSurah) : (hifzSurahs[0]?.num || 1);
  const hifzSurahObj = getSurah(activeHifzSurah);
  const hifzMaxAyah = hifzSurahObj.ayahCount || 1;
  const hifzStartA = Math.max(1, Math.min(hifzMaxAyah, Number(sf.hifzStartAyah) || 1));
  const hifzEndA = Math.max(hifzStartA, Math.min(hifzMaxAyah, Number(sf.hifzEndAyah) || hifzMaxAyah));
  const hifzResult = sf.hifzResult === 'repeat' ? 'repeat' : 'itqan';

  const reviewJuzNum = Math.max(0, Math.min(30, Number(sf.reviewJuz) || 0));
  const reviewSurahs = reviewJuzNum > 0 ? getSurahsInJuz(reviewJuzNum) : [];
  const activeReviewSurah =
    reviewJuzNum > 0
      ? (reviewSurahs.some((s) => s.num === Number(sf.reviewSurah)) ? Number(sf.reviewSurah) : (reviewSurahs[0]?.num || 0))
      : 0;
  const reviewSurahObj = activeReviewSurah > 0 ? getSurah(activeReviewSurah) : null;
  const reviewMaxAyah = reviewSurahObj?.ayahCount || 1;
  const reviewStartA = Math.max(1, Math.min(reviewMaxAyah, Number(sf.reviewStartAyah) || 1));
  const reviewEndA = Math.max(reviewStartA, Math.min(reviewMaxAyah, Number(sf.reviewEndAyah) || reviewMaxAyah));
  const reviewResult = sf.reviewResult === 'repeat' ? 'repeat' : 'itqan';

  const buildAyahOptions = (from, to, selected) => {
    let out = '';
    for (let i = from; i <= to; i++) {
      out += `<option value="${i}" ${i === selected ? 'selected' : ''}>${escapeHtml(ayahWord)} ${i}</option>`;
    }
    return out;
  };

  const formatSimpleStatusBadge = (sess) => {
    if (!sess) return '';
    if (sess.simpleResult === 'repeat') {
      return `<span class="badge badge-needsReview">🔁 ${escapeHtml(t(ui.lang, 'simpleCheckRepeat'))}</span>`;
    }
    if (sess.simpleResult === 'itqan') {
      return `<span class="badge badge-excellent">✅ ${escapeHtml(t(ui.lang, 'simpleCheckItqan'))}</span>`;
    }
    const m = calcSessionMetrics(sess);
    const band = getMasteryBand(m.masteryScore);
    return `<span class="badge badge-${band}">${m.masteryScore}%</span>`;
  };

  const renderProgressBox = (title, sess, emptyText, fallbackJuz = 0) => {
    if (!sess) {
      return `
        <div class="simple-progress-item">
          <div class="simple-progress-item-title">${escapeHtml(title)}</div>
          <div class="simple-progress-item-meta">${escapeHtml(emptyText)}</div>
          ${fallbackJuz > 0 ? `<div class="simple-progress-item-meta">${escapeHtml(t(ui.lang, 'simpleCurrentJuzFallback', { juz: fallbackJuz }))}</div>` : ''}
        </div>
      `;
    }
    const ayahRangeStr = formatSessionAyahRange(sess);
    const juzNum = sess.juz || pageToJuz(sess.startPage || 1);
    return `
      <div class="simple-progress-item">
        <div class="row-between" style="gap:6px; align-items:center;">
          <div class="simple-progress-item-title">${escapeHtml(title)}</div>
          ${formatSimpleStatusBadge(sess)}
        </div>
        <div class="simple-progress-item-main">${escapeHtml(getSurahName(sess.surahNum))}${escapeHtml(ayahRangeStr)}</div>
        <div class="simple-progress-item-meta">${escapeHtml(t(ui.lang, 'juzLabel'))} ${juzNum} · ص ${sess.startPage}${sess.endPage > sess.startPage ? `–${sess.endPage}` : ''} · ${escapeHtml(formatDate(sess.date, ui.lang))}</div>
      </div>
    `;
  };

  return `
    <div class="stack-sm" id="teacher-simple-view">
      <div class="app-search-row">
        <input type="search" id="teacher-search-input" class="app-search-input" placeholder="🔍 ${escapeHtml(t(ui.lang, 'searchStudentsShort'))}" value="${escapeHtml(ui.teacherSearch || '')}" />
        ${
          !isReadOnlyOther
            ? `<button class="btn btn-sm" id="mark-all-present-btn" type="button" style="flex-shrink:0;">${ICONS.check} ${escapeHtml(t(ui.lang, 'markAllPresent'))}</button>`
            : ''
        }
      </div>

      <!-- Groups (Stages) Filter Strip -->
      <div class="app-pill-strip">
        <button type="button" class="btn btn-sm ${ui.teacherStageFilter === 'all' ? 'btn-primary' : ''}" data-teacher-stage-btn="all">${escapeHtml(t(ui.lang, 'allStages'))} (${stageCounts.all})</button>
        ${STAGES.map(
          (sg) => `<button type="button" class="btn btn-sm ${ui.teacherStageFilter === sg.id ? 'btn-primary' : ''}" data-teacher-stage-btn="${sg.id}">${escapeHtml(stageText(sg.id))} (${stageCounts[sg.id]})</button>`
        ).join('')}
      </div>

      ${
        visibleStudents.length === 0
          ? `<div class="card" style="text-align:center; padding:28px 16px;"><p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noStudentsEmpty'))}</p></div>`
          : `<div class="student-clean-list">
               ${visibleStudents
                 .map((st) => {
                   const status = todayAtt[st.id] || 'present';
                   const canEditCircle = !isTeacher || ownCircleIds.has(st.circleId);
                   const stName = getStudentName(st);
                   const stCircle = activeCircles.length > 1 ? getCircle(st.circleId) : null;
                   const isOpen = sf.openStudentId === st.id && canEditCircle;
                   const isProgressOpen = sf.progressStudentId === st.id;

                   const studentSessions = state.sessions
                     .filter((s) => s.studentId === st.id)
                     .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                   const todaySessions = studentSessions.filter((s) => s.date === today);
                   const todayHifz = todaySessions.find((s) => s.type === 'hifz');
                   const todayReview = todaySessions.find((s) => s.type === 'murajaah_near' || s.type === 'murajaah_far');
                   const lastHifz = isProgressOpen ? studentSessions.find((s) => s.type === 'hifz') : null;
                   const lastReview = isProgressOpen ? studentSessions.find((s) => s.type === 'murajaah_near' || s.type === 'murajaah_far') : null;

                   const hifzTodayBadgeCls = todayHifz?.simpleResult === 'repeat' ? 'badge-needsReview' : 'badge-excellent';
                   const hifzTodayTag = todayHifz?.simpleResult === 'repeat'
                     ? ` · ${t(ui.lang, 'simpleCheckRepeat')}`
                     : todayHifz?.simpleResult === 'itqan'
                       ? ` · ${t(ui.lang, 'simpleCheckItqan')}`
                       : '';
                   const revTodayBadgeCls = todayReview?.simpleResult === 'repeat' ? 'badge-needsReview' : 'badge-good';
                   const revTodayTag = todayReview?.simpleResult === 'repeat'
                     ? ` · ${t(ui.lang, 'simpleCheckRepeat')}`
                     : todayReview?.simpleResult === 'itqan'
                       ? ` · ${t(ui.lang, 'simpleCheckItqan')}`
                       : '';

                   return `
                     <div class="student-clean-row ${isOpen || isProgressOpen ? 'is-selected' : ''}">
                       <div class="student-row-main">
                         <div class="student-avatar stage-${escapeHtml(st.stage || 'primary')}">${escapeHtml(getNameInitial(stName))}</div>
                         <div class="student-row-info">
                           <div class="student-row-name" title="${escapeHtml(stName)}">${escapeHtml(stName)}</div>
                           <div class="student-row-sub">
                             ${stageBadge(st.stage)}
                             ${stCircle ? `<span>${escapeHtml(getCircleName(stCircle))}</span>` : ''}
                           </div>
                         </div>
                         ${
                           canEditCircle
                             ? `<button class="att-btn att-${status}" data-att-student="${st.id}" type="button">${escapeHtml(t(ui.lang, `attendanceStatus.${status}`))}</button>`
                             : `<span class="att-btn att-${status}">${escapeHtml(t(ui.lang, `attendanceStatus.${status}`))}</span>`
                         }
                       </div>

                       ${
                         todayHifz || todayReview
                           ? `<div class="row-wrap" style="gap:6px; font-size:12px;">
                                ${todayHifz ? `<span class="badge ${hifzTodayBadgeCls}">📖 ${escapeHtml(t(ui.lang, 'hifzShortBadge'))}: ${escapeHtml(getSurahName(todayHifz.surahNum))}${escapeHtml(formatSessionAyahRange(todayHifz))}${escapeHtml(hifzTodayTag)}</span>` : ''}
                                ${todayReview ? `<span class="badge ${revTodayBadgeCls}">🔁 ${escapeHtml(t(ui.lang, 'reviewShortBadge'))}: ${escapeHtml(getSurahName(todayReview.surahNum))}${escapeHtml(formatSessionAyahRange(todayReview))}${escapeHtml(revTodayTag)}</span>` : ''}
                              </div>`
                           : ''
                       }

                       <div class="student-row-actions">
                         <button type="button" class="btn btn-sm ${isProgressOpen ? 'btn-gold' : ''}" data-simple-progress-student="${st.id}">
                           ${isProgressOpen ? `✕ ${escapeHtml(t(ui.lang, 'simpleHideProgressBtn'))}` : escapeHtml(t(ui.lang, 'simpleWhereReachedBtn'))}
                         </button>
                         ${
                           canEditCircle
                             ? `<button type="button" class="btn btn-sm ${isOpen ? '' : 'btn-primary'}" data-simple-open-student="${st.id}">
                                  ${isOpen ? `✕ ${escapeHtml(t(ui.lang, 'close'))}` : escapeHtml(t(ui.lang, 'simpleReciteBtn'))}
                                </button>`
                             : ''
                         }
                       </div>

                       ${
                         isProgressOpen
                           ? `<div class="simple-progress-card" id="simple-progress-panel" data-student-id="${st.id}">
                                <div class="simple-section-title">${escapeHtml(t(ui.lang, 'simpleProgressTitle'))}</div>
                                <div class="simple-progress-grid">
                                  ${renderProgressBox(t(ui.lang, 'simpleLastHifzTitle'), lastHifz, t(ui.lang, 'simpleNoHifzYet'), st.currentJuz || 30)}
                                  ${renderProgressBox(t(ui.lang, 'simpleLastReviewTitle'), lastReview, t(ui.lang, 'simpleNoReviewYet'), 0)}
                                </div>
                              </div>`
                           : ''
                       }

                       ${
                         isOpen
                           ? `<form class="simple-recite-drawer" id="simple-recite-form" data-student-id="${st.id}">
                                <!-- 1. Recited Surah (Hifz) Drop Menus + Ayah From/To + Itqan/Repeat Checkboxes -->
                                <div class="simple-section-box">
                                  <div class="simple-section-title">${escapeHtml(t(ui.lang, 'simpleHifzSection'))}</div>
                                  <div class="form-pair">
                                    <div class="form-field">
                                      <label for="simple-hifz-juz">${escapeHtml(t(ui.lang, 'selectJuzLabel'))}</label>
                                      <select id="simple-hifz-juz" class="select">
                                        ${JUZ_LIST.map((j) => `<option value="${j.num}" ${j.num === hifzJuzNum ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'juzLabel'))} ${j.num} — ${escapeHtml(ui.lang === 'ar' ? j.ar : j.en)}</option>`).join('')}
                                      </select>
                                    </div>
                                    <div class="form-field">
                                      <label for="simple-hifz-surah">${escapeHtml(t(ui.lang, 'selectSurahLabel'))}</label>
                                      <select id="simple-hifz-surah" class="select">
                                        ${hifzSurahs.map((s) => `<option value="${s.num}" ${s.num === activeHifzSurah ? 'selected' : ''}>${escapeHtml(ui.lang === 'ar' ? `${s.num}. ${s.ar} (${s.ayahCount} آية)` : `${s.num}. ${s.en} (${s.ayahCount})`)}</option>`).join('')}
                                      </select>
                                    </div>
                                  </div>
                                  <div class="form-pair">
                                    <div class="form-field">
                                      <label for="simple-hifz-start-ayah">${escapeHtml(t(ui.lang, 'startAyah'))}</label>
                                      <select id="simple-hifz-start-ayah" class="select">${buildAyahOptions(1, hifzMaxAyah, hifzStartA)}</select>
                                    </div>
                                    <div class="form-field">
                                      <label for="simple-hifz-end-ayah">${escapeHtml(t(ui.lang, 'endAyah'))}</label>
                                      <select id="simple-hifz-end-ayah" class="select">${buildAyahOptions(hifzStartA, hifzMaxAyah, hifzEndA)}</select>
                                    </div>
                                  </div>
                                  <div class="simple-check-row" role="group" aria-label="${escapeHtml(t(ui.lang, 'simpleResultLabel'))}">
                                    <label class="simple-check-box ${hifzResult === 'itqan' ? 'is-itqan' : ''}" for="simple-hifz-itqan">
                                      <input type="checkbox" id="simple-hifz-itqan" data-simple-result-target="hifz" data-simple-result-val="itqan" ${hifzResult === 'itqan' ? 'checked' : ''} />
                                      <span>✅ ${escapeHtml(t(ui.lang, 'simpleCheckItqan'))}</span>
                                    </label>
                                    <label class="simple-check-box ${hifzResult === 'repeat' ? 'is-repeat' : ''}" for="simple-hifz-repeat">
                                      <input type="checkbox" id="simple-hifz-repeat" data-simple-result-target="hifz" data-simple-result-val="repeat" ${hifzResult === 'repeat' ? 'checked' : ''} />
                                      <span>🔁 ${escapeHtml(t(ui.lang, 'simpleCheckRepeat'))}</span>
                                    </label>
                                  </div>
                                </div>

                                <!-- 2. Review Surah (Murajaah) Drop Menus + Ayah From/To + Itqan/Repeat Checkboxes -->
                                <div class="simple-section-box">
                                  <div class="simple-section-title">${escapeHtml(t(ui.lang, 'simpleReviewSection'))}</div>
                                  <div class="form-pair">
                                    <div class="form-field" style="${reviewJuzNum === 0 ? 'grid-column: 1 / -1;' : ''}">
                                      <label for="simple-review-juz">${escapeHtml(t(ui.lang, 'selectJuzLabel'))}</label>
                                      <select id="simple-review-juz" class="select">
                                        <option value="0" ${reviewJuzNum === 0 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'noReviewOption'))}</option>
                                        ${JUZ_LIST.map((j) => `<option value="${j.num}" ${j.num === reviewJuzNum ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'juzLabel'))} ${j.num} — ${escapeHtml(ui.lang === 'ar' ? j.ar : j.en)}</option>`).join('')}
                                      </select>
                                    </div>
                                    ${
                                      reviewJuzNum > 0
                                        ? `<div class="form-field">
                                             <label for="simple-review-surah">${escapeHtml(t(ui.lang, 'selectSurahLabel'))}</label>
                                             <select id="simple-review-surah" class="select">
                                               ${reviewSurahs.map((s) => `<option value="${s.num}" ${s.num === activeReviewSurah ? 'selected' : ''}>${escapeHtml(ui.lang === 'ar' ? `${s.num}. ${s.ar} (${s.ayahCount} آية)` : `${s.num}. ${s.en} (${s.ayahCount})`)}</option>`).join('')}
                                             </select>
                                           </div>`
                                        : ''
                                    }
                                  </div>
                                  ${
                                    reviewJuzNum > 0 && reviewSurahObj
                                      ? `<div class="form-pair">
                                           <div class="form-field">
                                             <label for="simple-review-start-ayah">${escapeHtml(t(ui.lang, 'startAyah'))}</label>
                                             <select id="simple-review-start-ayah" class="select">${buildAyahOptions(1, reviewMaxAyah, reviewStartA)}</select>
                                           </div>
                                           <div class="form-field">
                                             <label for="simple-review-end-ayah">${escapeHtml(t(ui.lang, 'endAyah'))}</label>
                                             <select id="simple-review-end-ayah" class="select">${buildAyahOptions(reviewStartA, reviewMaxAyah, reviewEndA)}</select>
                                           </div>
                                         </div>
                                         <div class="simple-check-row" role="group" aria-label="${escapeHtml(t(ui.lang, 'simpleResultLabel'))}">
                                           <label class="simple-check-box ${reviewResult === 'itqan' ? 'is-itqan' : ''}" for="simple-review-itqan">
                                             <input type="checkbox" id="simple-review-itqan" data-simple-result-target="review" data-simple-result-val="itqan" ${reviewResult === 'itqan' ? 'checked' : ''} />
                                             <span>✅ ${escapeHtml(t(ui.lang, 'simpleCheckItqan'))}</span>
                                           </label>
                                           <label class="simple-check-box ${reviewResult === 'repeat' ? 'is-repeat' : ''}" for="simple-review-repeat">
                                             <input type="checkbox" id="simple-review-repeat" data-simple-result-target="review" data-simple-result-val="repeat" ${reviewResult === 'repeat' ? 'checked' : ''} />
                                             <span>🔁 ${escapeHtml(t(ui.lang, 'simpleCheckRepeat'))}</span>
                                           </label>
                                         </div>`
                                      : ''
                                  }
                                </div>

                                <button type="submit" class="btn btn-primary btn-block-mobile" id="save-simple-recite-btn">
                                  ${escapeHtml(t(ui.lang, 'saveSimpleBtn'))}
                                </button>
                              </form>`
                           : ''
                       }
                     </div>
                   `;
                 })
                 .join('')}
             </div>`
      }
    </div>
  `;
}

function renderTeacherView() {
  const scoped = getScope();
  const isTeacher = ui.authUser.role === 'teacher';
  const ownCircleIds = scoped.ownCircleIds || new Set();
  const allCircles = scoped.allCircles || state.circles;
  if (allCircles.length === 0) return renderEmptyStudentsCard();

  const activeCircles = scoped.circles;
  const activeCircleObj = activeCircles.length === 1 ? activeCircles[0] : null;
  const isReadOnlyOther = isTeacher && scoped.isReadOnlyView;
  const ownStudents = state.students.filter((s) => ownCircleIds.has(s.circleId));

  const qSearch = String(ui.teacherSearch || '').trim().toLowerCase();
  const visibleStudents = scoped.students.filter((st) => {
    if (ui.teacherStageFilter !== 'all' && (st.stage || 'primary') !== ui.teacherStageFilter) return false;
    if (qSearch) {
      const hay = `${st.nameAr || ''} ${st.nameEn || ''}`.toLowerCase();
      if (!hay.includes(qSearch)) return false;
    }
    return true;
  });

  const stageCounts = {
    all: scoped.students.length,
    primary: scoped.students.filter((s) => (s.stage || 'primary') === 'primary').length,
    intermediate: scoped.students.filter((s) => s.stage === 'intermediate').length,
    secondary_uni: scoped.students.filter((s) => s.stage === 'secondary_uni').length,
  };

  const todayAtt = getTodayAttendanceMap();
  const log = ui.logger;
  const loggerPool = isTeacher ? ownStudents : scoped.students;
  const selectedStudent = loggerPool.find((s) => s.id === log.studentId) || loggerPool[0] || null;
  const selectedCircle = selectedStudent ? getCircle(selectedStudent.circleId) : null;
  const selectedSubTeacher = selectedCircle && selectedStudent ? getSubgroupTeacher(selectedCircle, selectedStudent.stage || 'primary') : null;
  const isSubstituteMode = isTeacher && selectedStudent && selectedSubTeacher && selectedSubTeacher.id !== ui.authUser.id;
  const isSimpleMode = ui.teacherMode !== 'advanced';

  const activeSubTab =
    ui.teacherSubTab === 'logger' && (isReadOnlyOther || !selectedStudent)
      ? 'students'
      : ui.teacherSubTab || 'students';

  const draftWeighted = calcWeightedMistakes(log.mistakes);
  const draftDensity = calcErrorDensity(draftWeighted, log.pagesRecited);
  const draftMastery = calcMasteryScore(draftDensity);
  const draftBand = getMasteryBand(draftMastery);

  const hypotheticalSession = !isSimpleMode && selectedStudent && activeSubTab === 'logger' && ui.teacherShowLoggerCalc
    ? {
        id: '__draft__',
        studentId: selectedStudent.id,
        date: todayIso(),
        type: log.type,
        surahNum: Number(log.surahNum),
        startPage: Number(log.startPage),
        endPage: Number(log.endPage),
        pagesRecited: Number(log.pagesRecited),
        juz: pageToJuz(log.startPage),
        mistakes: { ...log.mistakes },
      }
    : null;
  const projected = hypotheticalSession
    ? calcStudentAnalytics(selectedStudent, [hypotheticalSession, ...state.sessions], state.attendance)
    : null;
  const estLabel =
    !projected
      ? '—'
      : projected.completionStatus === 'completed'
        ? t(ui.lang, 'juzCompletedLabel')
        : projected.estimatedCompletionDate
          ? `${formatDate(projected.estimatedCompletionDate, ui.lang)} (${t(ui.lang, 'daysRemaining', { days: projected.estimatedDaysRemaining })})`
          : t(ui.lang, 'insufficientData');

  const recentSessions = scoped.sessions
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 12);

  const scopedExams = (scoped.exams || [])
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const myRequests = getVisibleRequests();

  const orderedCircles = isTeacher
    ? [...allCircles.filter((c) => ownCircleIds.has(c.id)), ...allCircles.filter((c) => !ownCircleIds.has(c.id))]
    : allCircles;

  return `
    <section class="stack-md">
      <input type="file" id="teacher-import-file-input" accept=".xlsx,.csv,.tsv,.docx,.doc,.txt,.json" style="display:none;" />

      <!-- Compact Circle Header + Switcher -->
      <div class="card" style="padding: 14px 16px;">
        <div class="row-between" style="flex-wrap:wrap; gap:8px;">
          <div style="min-width:0;">
            <div class="row-wrap" style="gap:6px;">
              <h2 class="card-title" style="font-size:16px;">${escapeHtml(activeCircleObj ? getCircleName(activeCircleObj) : t(ui.lang, 'allCircles'))}</h2>
              ${activeCircleObj ? regionBadge(activeCircleObj.region) : ''}
              ${isReadOnlyOther ? `<span class="badge badge-needsReview">${escapeHtml(t(ui.lang, 'viewOnlyCircleTag'))}</span>` : ''}
            </div>
            <div class="muted" style="font-size:12px; margin-top:2px;">${escapeHtml(formatDate(todayIso(), ui.lang))} · ${scoped.students.length} ${escapeHtml(t(ui.lang, 'studentsCountUnit'))}</div>
          </div>
          <div class="row-wrap" style="gap:6px;">
            <select id="teacher-circle-filter" class="select" style="width:auto; max-width:210px; padding:6px 10px; font-size:12.5px; min-height:38px;" aria-label="${escapeHtml(t(ui.lang, 'switchCircleLabel'))}">
              ${orderedCircles
                .map((c) => {
                  const cnt = state.students.filter((s) => s.circleId === c.id).length;
                  const tag = isTeacher ? (ownCircleIds.has(c.id) ? '★ ' : '👁 ') : '';
                  return `<option value="${c.id}" ${ui.teacherCircleFilter === c.id ? 'selected' : ''}>${escapeHtml(tag + getCircleName(c))} (${cnt})</option>`;
                })
                .join('')}
              <option value="all" ${ui.teacherCircleFilter === 'all' ? 'selected' : ''}>${escapeHtml((isTeacher ? '👁 ' : '') + t(ui.lang, 'allCircles'))}</option>
            </select>
            ${
              !isReadOnlyOther
                ? `<button class="btn btn-primary btn-sm" id="teacher-add-student-btn" type="button">+ ${escapeHtml(t(ui.lang, 'addStudentBtn'))}</button>`
                : `<button class="btn btn-primary btn-sm" id="back-to-my-circle-btn" type="button">${escapeHtml(t(ui.lang, 'backToMyCircleBtn'))}</button>`
            }
          </div>
        </div>
      </div>

      <!-- 2-Option Teacher Interface Switcher: Simple vs Advanced -->
      <div class="mode-switch-bar no-print" role="tablist" aria-label="Teacher View Mode">
        <button type="button" class="mode-switch-btn ${isSimpleMode ? 'active' : ''}" data-teacher-mode="simple">
          ${escapeHtml(t(ui.lang, 'teacherModeSimple'))}
        </button>
        <button type="button" class="mode-switch-btn ${!isSimpleMode ? 'active' : ''}" data-teacher-mode="advanced">
          ${escapeHtml(t(ui.lang, 'teacherModeAdvanced'))}
        </button>
      </div>

      ${
        isReadOnlyOther
          ? `<div style="padding: 9px 12px; border-radius: 12px; border: 1px solid var(--gold); background: var(--gold-soft); font-size: 12.5px; font-weight: 600;">
               👁 ${escapeHtml(t(ui.lang, 'otherCircleBanner', { circle: activeCircleObj ? getCircleName(activeCircleObj) : t(ui.lang, 'allCircles') }))}
             </div>`
          : ''
      }

      ${
        isSimpleMode
          ? renderSimpleTeacherMode({ scoped, visibleStudents, stageCounts, todayAtt, activeCircles, ownCircleIds, isTeacher, isReadOnlyOther })
          : `
      <!-- ADVANCED MODE: 3-Tab Segmented Switcher -->
      <div class="app-seg-tabs no-print" role="tablist">
        <button type="button" class="app-seg-tab ${activeSubTab === 'students' ? 'active' : ''}" data-teacher-subtab="students">
          <span>👥 ${escapeHtml(t(ui.lang, 'tabStudents'))}</span>
          <span class="app-seg-badge">${scoped.students.length}</span>
        </button>
        ${
          !isReadOnlyOther && selectedStudent
            ? `<button type="button" class="app-seg-tab ${activeSubTab === 'logger' ? 'active' : ''}" data-teacher-subtab="logger">
                 <span>📝 ${escapeHtml(t(ui.lang, 'tabRecite'))}</span>
               </button>`
            : ''
        }
        <button type="button" class="app-seg-tab ${activeSubTab === 'more' ? 'active' : ''}" data-teacher-subtab="more">
          <span>⋯ ${escapeHtml(t(ui.lang, 'tabMoreTools'))}</span>
        </button>
      </div>

      ${
        activeSubTab === 'students'
          ? `
        <!-- TAB 1: CLEAN MINIMAL STUDENTS LIST -->
        <div class="stack-sm" id="teacher-roster-section">
          <div class="app-search-row">
            <input type="search" id="teacher-search-input" class="app-search-input" placeholder="🔍 ${escapeHtml(t(ui.lang, 'searchStudentsShort'))}" value="${escapeHtml(ui.teacherSearch || '')}" />
            <button class="btn btn-sm" id="toggle-card-details-btn" type="button" style="flex-shrink:0;">
              ${escapeHtml(ui.teacherShowCardDetails ? t(ui.lang, 'hideFullDetailsBtn') : t(ui.lang, 'showFullDetailsBtn'))}
            </button>
          </div>

          <div class="app-pill-strip">
            <button type="button" class="btn btn-sm ${ui.teacherStageFilter === 'all' ? 'btn-primary' : ''}" data-teacher-stage-btn="all">${escapeHtml(t(ui.lang, 'allStages'))} (${stageCounts.all})</button>
            ${STAGES.map(
              (sg) => `<button type="button" class="btn btn-sm ${ui.teacherStageFilter === sg.id ? 'btn-primary' : ''}" data-teacher-stage-btn="${sg.id}">${escapeHtml(stageText(sg.id))} (${stageCounts[sg.id]})</button>`
            ).join('')}
          </div>

          ${
            visibleStudents.length === 0
              ? `<div class="card" style="text-align:center; padding:28px 16px;"><p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noStudentsEmpty'))}</p></div>`
              : `<div class="student-clean-list">
                   ${visibleStudents
                     .map((st) => {
                       const status = todayAtt[st.id] || 'present';
                       const canEditCircle = !isTeacher || ownCircleIds.has(st.circleId);
                       const isSelectedInLogger = log.studentId === st.id;
                       const an = ui.teacherShowCardDetails ? calcStudentAnalytics(st, state.sessions, state.attendance) : null;
                       const stErrCount = ui.teacherShowCardDetails ? getStudentMistakePages(st).reduce((s, g) => s + g.count, 0) : 0;
                       const stCircle = activeCircles.length > 1 ? getCircle(st.circleId) : null;
                       const stName = getStudentName(st);
                       return `
                         <div class="student-clean-row ${isSelectedInLogger && canEditCircle ? 'is-selected' : ''}">
                           <div class="student-row-main">
                             <div class="student-avatar stage-${escapeHtml(st.stage || 'primary')}">${escapeHtml(getNameInitial(stName))}</div>
                             <div class="student-row-info">
                               <div class="student-row-name" title="${escapeHtml(stName)}">${escapeHtml(stName)}</div>
                               <div class="student-row-sub">
                                 ${stageBadge(st.stage)}
                                 ${stCircle ? `<span>${escapeHtml(getCircleName(stCircle))}</span>` : ''}
                                 ${
                                   ui.teacherShowCardDetails && an
                                     ? `<span>· ${escapeHtml(t(ui.lang, 'juzLabel'))} ${an.activeJuz.num} · ${an.overallMasteryScore}%${st.lastRecitationPage > 0 ? ` · ص ${st.lastRecitationPage}` : ''}${stErrCount > 0 ? ` · <strong style="color:var(--danger);">⚠ ${stErrCount}</strong>` : ''}</span>`
                                     : ''
                                 }
                               </div>
                             </div>
                             ${
                               canEditCircle
                                 ? `<button class="att-btn att-${status}" data-att-student="${st.id}" type="button">${escapeHtml(t(ui.lang, `attendanceStatus.${status}`))}</button>`
                                 : `<span class="att-btn att-${status}">${escapeHtml(t(ui.lang, `attendanceStatus.${status}`))}</span>`
                             }
                           </div>
                           <div class="student-row-actions">
                             ${
                               canEditCircle
                                 ? `<button class="btn btn-sm ${isSelectedInLogger ? 'btn-primary' : 'btn-primary'}" data-followup-student="${st.id}" type="button">📝 ${escapeHtml(t(ui.lang, 'followUpBtn'))}</button>
                                    <button class="btn btn-sm" data-open-student-record="${st.id}" type="button">${escapeHtml(t(ui.lang, 'studentPastRecordBtn'))}</button>`
                                 : `<button class="btn btn-sm" data-open-student-record="${st.id}" type="button">${escapeHtml(t(ui.lang, 'studentPastRecordBtn'))}</button>
                                    <button class="btn btn-sm" data-goto-student="${st.id}" type="button">${escapeHtml(t(ui.lang, 'viewMap'))}</button>`
                             }
                           </div>
                         </div>
                       `;
                     })
                     .join('')}
                 </div>`
          }
        </div>`
          : activeSubTab === 'logger' && !isReadOnlyOther && selectedStudent
            ? `
        <!-- TAB 2: FOCUSED THUMB-FRIENDLY RECITATION LOGGER -->
        <form class="card" id="recitation-form">
          <div class="logger-student-banner">
            <div style="min-width:0;">
              <div class="row-wrap" style="gap:6px;">
                <strong style="font-size:15px;">${escapeHtml(getStudentName(selectedStudent))}</strong>
                <span class="badge badge-${draftBand}">${draftMastery}%</span>
                ${isSubstituteMode ? `<span class="badge badge-needsReview">🤝 ${escapeHtml(t(ui.lang, 'substituteBadge'))}</span>` : ''}
              </div>
              <div class="muted" style="font-size:12px;">${escapeHtml(stageText(selectedStudent.stage))} · ${escapeHtml(t(ui.lang, 'juzLabel'))} ${selectedStudent.currentJuz}${selectedStudent.lastRecitationPage > 0 ? ` · 📖 ص ${selectedStudent.lastRecitationPage}` : ''}</div>
            </div>
            <div class="row-wrap" style="gap:6px; flex-shrink:0;">
              <button type="button" class="btn btn-sm" data-open-student-record="${selectedStudent.id}">📋</button>
              <button type="button" class="btn btn-sm" data-teacher-subtab="students">${escapeHtml(t(ui.lang, 'backToStudentsBtn'))}</button>
            </div>
          </div>

          <div class="form-grid">
            <div class="form-field">
              <label for="log-student">${escapeHtml(t(ui.lang, 'studentLabel'))}</label>
              <select id="log-student" class="select">
                ${loggerPool
                  .map(
                    (st) =>
                      `<option value="${st.id}" ${st.id === selectedStudent.id ? 'selected' : ''}>${escapeHtml(getStudentName(st))} (${escapeHtml(stageText(st.stage))})</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="log-type">${escapeHtml(t(ui.lang, 'sessionType'))}</label>
              <select id="log-type" class="select">
                ${['hifz', 'murajaah_near', 'murajaah_far'].map((tp) => `<option value="${tp}" ${tp === log.type ? 'selected' : ''}>${escapeHtml(t(ui.lang, `types.${tp}`))}</option>`).join('')}
              </select>
            </div>
            <div class="form-field full">
              <label for="log-surah">${escapeHtml(t(ui.lang, 'surahLabel'))}</label>
              <select id="log-surah" class="select">
                ${SURAHS.map(
                  (s) =>
                    `<option value="${s.num}" ${s.num === Number(log.surahNum) ? 'selected' : ''}>${escapeHtml(
                      ui.lang === 'ar'
                        ? `${s.num}. سورة ${s.ar} (ص ${s.startPage}–${s.endPage} · ج ${s.juz} · ${s.ayahCount} آية)`
                        : `${s.num}. Surah ${s.en} (p. ${s.startPage}–${s.endPage} · Juz ${s.juz} · ${s.ayahCount} Ayahs)`
                    )}</option>`
                ).join('')}
              </select>
            </div>
            ${(() => {
              const activeSurah = getSurah(log.surahNum);
              const maxAyah = activeSurah.ayahCount || 1;
              const startA = Math.max(1, Math.min(maxAyah, Number(log.startAyah) || 1));
              const endA = Math.max(startA, Math.min(maxAyah, Number(log.endAyah) || maxAyah));
              const selectedCount = endA - startA + 1;
              const ayahWord = t(ui.lang, 'ayahShort');
              let startOptions = '';
              for (let i = 1; i <= maxAyah; i++) {
                startOptions += `<option value="${i}" ${i === startA ? 'selected' : ''}>${ayahWord} ${i}</option>`;
              }
              let endOptions = '';
              for (let i = startA; i <= maxAyah; i++) {
                endOptions += `<option value="${i}" ${i === endA ? 'selected' : ''}>${ayahWord} ${i}</option>`;
              }
              return `
                <div class="form-pair">
                  <div class="form-field">
                    <label for="log-start-ayah">${escapeHtml(t(ui.lang, 'startAyah'))}</label>
                    <select id="log-start-ayah" class="select">${startOptions}</select>
                  </div>
                  <div class="form-field">
                    <label for="log-end-ayah">${escapeHtml(t(ui.lang, 'endAyah'))}</label>
                    <select id="log-end-ayah" class="select">${endOptions}</select>
                  </div>
                </div>
                <div class="form-field full" style="margin-top: -6px;">
                  <span class="muted" id="log-ayah-range-hint" style="font-size: 12px;">${escapeHtml(
                    t(ui.lang, 'surahAyahRangeHint', { total: maxAyah, selected: selectedCount })
                  )}</span>
                </div>
              `;
            })()}
            <div class="form-field full">
              <label for="log-pages">${escapeHtml(t(ui.lang, 'pagesRecited'))} (${escapeHtml(t(ui.lang, 'juzLabel'))} ${pageToJuz(log.startPage)})</label>
              ${(() => {
                const currentQ = Math.max(0.25, Math.min(25, Math.round((Number(log.pagesRecited) || 1) * 4) / 4));
                let pageOpts = '';
                for (let q = 1; q <= 100; q++) {
                  const val = q / 4;
                  pageOpts += `<option value="${val}" ${Math.abs(val - currentQ) < 0.001 ? 'selected' : ''}>${escapeHtml(formatQuarterPagesLabel(val, ui.lang))}</option>`;
                }
                return `
                  <div class="pages-stepper-row">
                    <button type="button" class="stepper-btn" data-pages-delta="-0.25" aria-label="-0.25">−</button>
                    <select id="log-pages" class="select">${pageOpts}</select>
                    <button type="button" class="stepper-btn" data-pages-delta="0.25" aria-label="+0.25">+</button>
                  </div>
                `;
              })()}
            </div>
          </div>

          <div style="margin-top: 14px;">
            <strong style="font-size: 13px;">${escapeHtml(t(ui.lang, 'weightedMistakesTitle'))}</strong>
            <div class="mistakes-grid">
              ${Object.entries(MISTAKE_WEIGHTS)
                .map(
                  ([key, weight]) => `
                <div class="mistake-box">
                  <div class="mistake-meta">
                    <div class="mistake-name">${escapeHtml(t(ui.lang, `mistakes.${key}`))}</div>
                    <div class="mistake-weight">${weight.toFixed(2)}</div>
                  </div>
                  <div class="stepper">
                    <button type="button" class="stepper-btn" data-mistake="${key}" data-delta="-1">−</button>
                    <span class="stepper-val" id="val-${key}">${log.mistakes[key]}</span>
                    <button type="button" class="stepper-btn" data-mistake="${key}" data-delta="1">+</button>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <!-- Compact On-Demand Logger Tools Strip (Wraps cleanly so all buttons stay visible on phones) -->
          <div class="row-wrap" style="margin-top: 12px; gap: 6px;">
            <button type="button" class="btn btn-sm btn-primary" id="open-voice-coach-logger-btn">${escapeHtml(t(ui.lang, 'reciteOpenCoachInLoggerBtn'))}</button>
            <button type="button" class="btn btn-sm btn-gold" id="toggle-logger-mushaf-btn">${escapeHtml(ui.showLoggerMushaf ? t(ui.lang, 'mushafHideInLogger') : t(ui.lang, 'mushafOpenInLogger'))}</button>
            ${
              selectedStudent.lastRecitationPage > 0
                ? `<button type="button" class="btn btn-sm" id="open-logger-last-page-btn" data-open-logger-page="${selectedStudent.lastRecitationPage}">📖 ص ${selectedStudent.lastRecitationPage}</button>`
                : ''
            }
            <button type="button" class="btn btn-sm" id="toggle-logger-calc-btn">${escapeHtml(ui.teacherShowLoggerCalc ? t(ui.lang, 'hideCalcDetailsBtn') : t(ui.lang, 'showCalcDetailsBtn'))} (${draftMastery}%)</button>
            <button type="button" class="btn btn-sm" id="toggle-logger-extras-btn">${escapeHtml(ui.teacherShowLoggerExtras ? t(ui.lang, 'hideExtraOptionsBtn') : t(ui.lang, 'showExtraOptionsBtn'))}</button>
          </div>

          ${
            ui.showLoggerMushaf
              ? (() => {
                  const savedPages = getStudentMistakePages(selectedStudent);
                  const currentPageErrors = savedPages.find((g) => g.page === Number(log.startPage))?.mistakes || [];
                  return `<div style="margin-top: 12px;" class="stack-sm">
                   ${renderQuranAudioBar(log.surahNum, true)}
                   ${renderVoiceRecitationCoach(log.startPage, 'logger')}
                   <div class="row-wrap" style="justify-content:space-between; background: var(--primary-soft); padding: 8px 10px; border-radius: 10px; gap: 8px;">
                     <div class="row-wrap" style="gap: 5px; align-items: center;">
                       <span style="font-size: 12px; font-weight: 700; color: var(--primary);">${escapeHtml(t(ui.lang, 'clickAyahActionLabel'))}</span>
                       <button type="button" class="btn btn-sm ${ui.loggerMushafClickMode === 'mark' ? 'btn-primary' : ''}" data-logger-click-mode="mark">${escapeHtml(t(ui.lang, 'clickActionMark'))}</button>
                       <button type="button" class="btn btn-sm ${ui.loggerMushafClickMode === 'listen' ? 'btn-primary' : ''}" data-logger-click-mode="listen">${escapeHtml(t(ui.lang, 'clickActionListen'))}</button>
                     </div>
                     <div class="row-wrap">
                       ${Object.entries(MISTAKE_WEIGHTS)
                         .map(([k, w]) => `<button type="button" class="btn btn-sm ${ui.activeMistakeBrush === k ? 'btn-primary' : ''}" data-brush="${k}">${escapeHtml(t(ui.lang, `mistakes.${k}`))} (${w.toFixed(2)})</button>`)
                         .join('')}
                       <button type="button" class="btn btn-sm ${ui.activeMistakeBrush === 'clear' ? 'btn-primary' : ''}" data-brush="clear">${escapeHtml(t(ui.lang, 'mistakeBrushClear'))}</button>
                       ${
                         currentPageErrors.length > 0 && canEditStudentProgress(state, ui.authUser, selectedStudent.id)
                           ? `<button type="button" class="btn btn-sm" style="color:var(--danger);" data-clear-page-mistakes="${selectedStudent.id}" data-page="${log.startPage}">
                                ${escapeHtml(t(ui.lang, 'clearPageMistakesBtn'))} (${currentPageErrors.length})
                              </button>`
                           : ''
                       }
                       ${Object.keys(ui.markedAyahs || {}).length > 0 ? `<button type="button" class="btn btn-sm" id="clear-marked-ayahs-btn">${escapeHtml(t(ui.lang, 'clearMarkedAyahsBtn'))}</button>` : ''}
                     </div>
                   </div>
                   <div id="mushaf-page-host" data-surface="logger" data-page="${log.startPage}">
                     ${renderMushafPageBlock(log.startPage, {
                       interactiveMark: ui.loggerMushafClickMode === 'mark',
                       interactivePlay: ui.loggerMushafClickMode === 'listen',
                       studentMistakesMap: selectedStudent?.mushafMistakes || null,
                       surface: 'logger',
                     })}
                   </div>
                   ${
                     savedPages.length > 0
                       ? `<div class="card-flat" style="padding: 10px 12px;">
                            <div class="row-between" style="flex-wrap: wrap; gap: 6px; margin-bottom: 6px;">
                              <strong style="font-size: 12px;">${escapeHtml(t(ui.lang, 'savedMistakePagesTitle'))}</strong>
                              <div class="row-wrap" style="gap: 4px;">
                                ${savedPages.map((g) => `<button type="button" class="btn btn-sm ${g.page === Number(log.startPage) ? 'btn-primary' : ''}" data-mushaf-nav="${g.page}" data-nav-surface="logger">ص ${g.page} (${g.count})</button>`).join('')}
                              </div>
                            </div>
                            ${
                              currentPageErrors.length > 0
                                ? `<div class="row-wrap" style="gap: 6px;">
                                     ${currentPageErrors
                                       .map(
                                         (err) => `<span class="badge badge-needsReview" style="gap: 6px;">
                                           ${escapeHtml(getSurahName(err.surahNum))} : ${err.ayahNum} (${escapeHtml(t(ui.lang, `mistakes.${err.type}`))})
                                           <button type="button" class="btn btn-sm" style="padding:1px 6px; font-size:11px;" data-clear-student-mistake="${selectedStudent.id}" data-page="${log.startPage}" data-ayah-key="${err.key}">${escapeHtml(t(ui.lang, 'clearMistakeBtn'))}</button>
                                         </span>`
                                       )
                                       .join('')}
                                   </div>`
                                : ''
                            }
                          </div>`
                       : ''
                   }
                 </div>`;
                })()
              : ''
          }

          ${
            ui.teacherShowLoggerCalc && projected
              ? `<div class="live-panel" style="margin-top: 10px;">
                   <div class="row-wrap" style="justify-content: space-between;">
                     <strong style="font-size: 13px; color: var(--primary);">${escapeHtml(t(ui.lang, 'liveCalculation'))}</strong>
                     <span class="muted">${escapeHtml(t(ui.lang, 'weightedTotal'))}: <strong>${draftWeighted.toFixed(2)}</strong></span>
                   </div>
                   <div class="live-metrics">
                     <div class="live-metric"><div class="lbl">${escapeHtml(t(ui.lang, 'masteryScore'))}</div><div class="val">${draftMastery}%</div></div>
                     <div class="live-metric"><div class="lbl">${escapeHtml(t(ui.lang, 'errorDensity'))}</div><div class="val">${draftDensity}</div></div>
                     <div class="live-metric"><div class="lbl">${escapeHtml(t(ui.lang, 'weeklyPace'))}</div><div class="val">${projected.weeklyPace}</div></div>
                   </div>
                   <div class="muted" style="margin-top: 8px;">
                     <strong>${escapeHtml(t(ui.lang, 'estJuzCompletion'))} (${escapeHtml(t(ui.lang, 'juzLabel'))} ${projected.activeJuz.num}):</strong>
                     ${escapeHtml(estLabel)} · ${escapeHtml(t(ui.lang, 'remainingPages'))}: ${projected.activeJuz.pagesRemaining}
                   </div>
                 </div>`
              : ''
          }

          ${
            ui.teacherShowLoggerExtras
              ? `<div style="margin-top: 12px;" class="stack-sm">
                   <div class="form-pair">
                     <div class="form-field">
                       <label for="log-start-page">${escapeHtml(t(ui.lang, 'startPage'))}</label>
                       <input id="log-start-page" class="input" type="number" min="1" max="604" value="${log.startPage}" />
                     </div>
                     <div class="form-field">
                       <label for="log-end-page">${escapeHtml(t(ui.lang, 'endPage'))}</label>
                       <input id="log-end-page" class="input" type="number" min="1" max="604" value="${log.endPage}" />
                     </div>
                   </div>
                   <div class="form-field">
                     <label for="log-notes">${escapeHtml(t(ui.lang, 'notesLabel'))}</label>
                     <textarea id="log-notes" class="textarea" rows="2" placeholder="${escapeHtml(t(ui.lang, 'notesPlaceholder'))}">${escapeHtml(log.notes)}</textarea>
                   </div>
                   <label style="display:flex; align-items:center; gap:8px; padding: 9px 11px; border-radius: 10px; background: var(--primary-soft); border: 1px solid var(--border); font-size: 12.5px; font-weight: 600; cursor: pointer;">
                     <input type="checkbox" id="log-complete-juz" ${log.markJuzComplete ? 'checked' : ''} />
                     <span>${escapeHtml(t(ui.lang, 'markJuzCompleteLabel', { juz: selectedStudent.currentJuz }))}</span>
                   </label>
                 </div>`
              : ''
          }

          <div style="margin-top: 16px;">
            <button type="submit" class="btn btn-primary btn-block-mobile" id="save-recitation-btn">${ICONS.check} ${escapeHtml(t(ui.lang, 'saveRecitation'))}</button>
          </div>
        </form>`
            : `
        <!-- TAB 3: TEACHER TOOLS, EXPORT/IMPORT & ON-DEMAND PAST RECORDS -->
        <div class="stack-md">
          <div class="card">
            <div class="card-header" style="margin-bottom: 10px;">
              <h2 class="card-title">🧰 ${escapeHtml(t(ui.lang, 'moreOptionsTitle'))}</h2>
            </div>
            <div class="app-tools-grid">
              <button class="app-tool-btn" id="teacher-export-excel-btn" type="button">📊 ${escapeHtml(t(ui.lang, 'teacherExportExcelBtn'))}</button>
              <button class="app-tool-btn" id="teacher-export-word-btn" type="button">📄 ${escapeHtml(t(ui.lang, 'teacherExportWordBtn'))}</button>
              ${
                !isReadOnlyOther
                  ? `<button class="app-tool-btn is-primary" id="teacher-import-file-btn" type="button">📥 ${escapeHtml(t(ui.lang, 'teacherImportExcelWordBtn'))}</button>
                     <button class="app-tool-btn" id="mark-all-present-btn" type="button">✓ ${escapeHtml(t(ui.lang, 'markAllPresent'))}</button>
                     <button class="app-tool-btn" id="open-add-exam-btn" type="button">🏅 ${escapeHtml(t(ui.lang, 'addExamBtn'))}</button>
                     <button class="app-tool-btn" id="toggle-subgroup-teachers-btn" type="button">${escapeHtml(ui.teacherShowSubgroupTeachers ? t(ui.lang, 'hideSubgroupTeachersBtn') : t(ui.lang, 'showSubgroupTeachersBtn'))}</button>`
                  : ''
              }
              ${isTeacher ? `<button class="app-tool-btn" id="open-send-request-btn" type="button">📨 ${escapeHtml(t(ui.lang, 'sendRequestBtn'))}</button>` : ''}
            </div>
          </div>

          ${
            !isReadOnlyOther && ui.teacherShowSubgroupTeachers
              ? `<div class="card">
                   <div class="card-header" style="margin-bottom: 10px;">
                     <h2 class="card-title">👥 ${escapeHtml(t(ui.lang, 'subgroupTeacherLabel'))}</h2>
                   </div>
                   <div class="stack-sm">
                     ${activeCircles
                       .filter((c) => !isTeacher || ownCircleIds.has(c.id))
                       .map((circle) => `
                         <div class="card-flat stack-sm">
                           <strong>${escapeHtml(getCircleName(circle))}</strong>
                           ${STAGES.map((sg) => {
                             const subTeacher = getSubgroupTeacher(circle, sg.id);
                             return `
                               <div class="row-between" style="gap:8px; flex-wrap:wrap;">
                                 ${stageBadge(sg.id)}
                                 <select class="select" style="width:auto; min-width:170px; padding:5px 9px; font-size:12.5px;" data-assign-subgroup-circle="${circle.id}" data-assign-subgroup-stage="${sg.id}">
                                   <option value="">${escapeHtml(t(ui.lang, 'unassigned'))}</option>
                                   ${state.teachers
                                     .map((tr) => `<option value="${tr.id}" ${(subTeacher?.id || '') === tr.id ? 'selected' : ''}>${escapeHtml(ui.lang === 'ar' ? tr.nameAr : tr.nameEn)}</option>`)
                                     .join('')}
                                 </select>
                               </div>
                             `;
                           }).join('')}
                         </div>
                       `).join('')}
                   </div>
                 </div>`
              : ''
          }

          <!-- On-Demand Past Records Selector -->
          <div class="card" id="teacher-past-records-bar">
            <div class="card-header" style="margin-bottom: 10px;">
              <h2 class="card-title">📋 ${escapeHtml(t(ui.lang, 'pastRecordsBarTitle'))}</h2>
            </div>
            <div class="app-pill-strip">
              <button type="button" class="btn btn-sm ${ui.teacherShowRecentLogs ? 'btn-primary' : ''}" data-toggle-teacher-panel="logs">
                ${escapeHtml(ui.teacherShowRecentLogs ? t(ui.lang, 'hidePastLogsBtn') : t(ui.lang, 'showPastLogsBtn'))} (${scoped.sessions.length})
              </button>
              <button type="button" class="btn btn-sm ${ui.teacherShowExams ? 'btn-primary' : ''}" data-toggle-teacher-panel="exams">
                ${escapeHtml(ui.teacherShowExams ? t(ui.lang, 'hideExamsBtn') : t(ui.lang, 'showExamsBtn'))} (${scopedExams.length})
              </button>
              ${
                isTeacher
                  ? `<button type="button" class="btn btn-sm ${ui.teacherShowRequests ? 'btn-primary' : ''}" data-toggle-teacher-panel="requests">
                       ${escapeHtml(ui.teacherShowRequests ? t(ui.lang, 'hideRequestsBtn') : t(ui.lang, 'showRequestsBtn'))} (${myRequests.length})
                     </button>`
                  : ''
              }
            </div>
          </div>

          ${
            ui.teacherShowRecentLogs
              ? `<div class="card" id="teacher-logs-section">
                   <div class="card-header">
                     <h2 class="card-title">📋 ${escapeHtml(t(ui.lang, 'recentLogs'))}</h2>
                     <span class="muted">${scoped.sessions.length} ${escapeHtml(t(ui.lang, 'sessionsLogged'))}</span>
                   </div>
                   <div class="stack-sm">
                     ${
                       recentSessions.length === 0
                         ? `<p class="muted">${escapeHtml(t(ui.lang, 'noLogs'))}</p>`
                         : recentSessions
                             .map((s) => {
                               const st = state.students.find((x) => x.id === s.studentId);
                               const m = calcSessionMetrics(s);
                               const band = getMasteryBand(m.masteryScore);
                               const canDel = !isReadOnlyOther && canEditStudentProgress(state, ui.authUser, s.studentId);
                               const errCount = (s.ayahErrors?.length) || Object.keys(s.markedAyahs || {}).length;
                               return `
                                 <div class="card-flat">
                                   <div class="row-between" style="margin-bottom: 4px; flex-wrap:wrap; gap:6px;">
                                     <strong>${st ? escapeHtml(getStudentName(st)) : ''}</strong>
                                     <span class="badge badge-${band}">${m.masteryScore}%</span>
                                   </div>
                                   <div class="muted">${escapeHtml(getSurahName(s.surahNum))}${escapeHtml(formatSessionAyahRange(s))} · ${escapeHtml(t(ui.lang, `types.${s.type}`))} · ص ${s.startPage}${s.endPage > s.startPage ? `–${s.endPage}` : ''} · ${escapeHtml(formatDate(s.date, ui.lang))}${errCount > 0 ? ` · <strong style="color:var(--danger);">⚠ ${errCount}</strong>` : ''}</div>
                                   ${s.notes ? `<div style="margin-top: 5px; font-size: 12.5px;">📝 ${escapeHtml(s.notes)}</div>` : ''}
                                   <div class="row-wrap" style="justify-content: flex-end; margin-top: 6px; gap: 6px;">
                                     <button type="button" class="btn btn-sm" data-open-session-mushaf="${s.id}">${escapeHtml(t(ui.lang, 'viewSessionMushafBtn'))}</button>
                                     ${canDel ? `<button type="button" class="btn-danger-ghost" data-delete-session="${s.id}">${escapeHtml(t(ui.lang, 'deleteSession'))}</button>` : ''}
                                   </div>
                                 </div>
                               `;
                             })
                             .join('')
                     }
                   </div>
                 </div>`
              : ''
          }

          ${
            ui.teacherShowExams
              ? `<div class="card" id="teacher-exams-section">
                   <div class="card-header">
                     <h2 class="card-title">🏅 ${escapeHtml(t(ui.lang, 'examsTitle'))} (${scopedExams.length})</h2>
                     ${!isReadOnlyOther && loggerPool.length > 0 ? `<button type="button" class="btn btn-primary btn-sm" id="open-add-exam-btn-2">${escapeHtml(t(ui.lang, 'addExamBtn'))}</button>` : ''}
                   </div>
                   ${
                     scopedExams.length === 0
                       ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noExams'))}</p>`
                       : `<div class="stack-sm">
                           ${scopedExams
                             .slice(0, 12)
                             .map((ex) => {
                               const st = state.students.find((x) => x.id === ex.studentId);
                               const canDel = canEditStudentProgress(state, ui.authUser, ex.studentId);
                               return `
                                 <div class="card-flat row-between" style="flex-wrap:wrap; gap:8px;">
                                   <div>
                                     <strong>${st ? escapeHtml(getStudentName(st)) : ''}</strong> — ${escapeHtml(ex.title)}
                                     <span class="badge ${ex.passed ? 'badge-excellent' : 'badge-needsReview'}">${ex.score}/${ex.maxScore}</span>
                                     <div class="muted" style="margin-top:2px;">${escapeHtml(t(ui.lang, 'juzLabel'))} ${ex.juz} · ${escapeHtml(formatDate(ex.date, ui.lang))}</div>
                                   </div>
                                   ${canDel ? `<button type="button" class="btn-danger-ghost" data-delete-exam="${ex.id}">${escapeHtml(t(ui.lang, 'deleteBtn'))}</button>` : ''}
                                 </div>
                               `;
                             })
                             .join('')}
                         </div>`
                   }
                 </div>`
              : ''
          }

          ${
            isTeacher && ui.teacherShowRequests
              ? `<div class="card" id="teacher-requests-section">
                   <div class="card-header">
                     <h2 class="card-title">📨 ${escapeHtml(t(ui.lang, 'requestsTitle'))} (${myRequests.length})</h2>
                     <button type="button" class="btn btn-primary btn-sm" id="open-send-request-btn-2">${escapeHtml(t(ui.lang, 'sendRequestBtn'))}</button>
                   </div>
                   ${
                     myRequests.length === 0
                       ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noRequests'))}</p>`
                       : `<div class="stack-sm">
                           ${myRequests
                             .map((rq) => {
                               const st = state.students.find((x) => x.id === rq.studentId);
                               const targetC = state.circles.find((x) => x.id === rq.targetCircleId);
                               const badgeCls = rq.status === 'approved' ? 'badge-excellent' : rq.status === 'rejected' ? 'badge-needsReview' : 'badge-good';
                               return `
                                 <div class="card-flat">
                                   <div class="row-between" style="flex-wrap:wrap;">
                                     <strong>${escapeHtml(t(ui.lang, `requestTypes.${rq.type || 'general'}`))}${st ? ` — ${escapeHtml(getStudentName(st))}` : ''}${targetC ? ` ➔ ${escapeHtml(getCircleName(targetC))}` : ''}</strong>
                                     <span class="badge ${badgeCls}">${escapeHtml(t(ui.lang, `requestStatus.${rq.status}`))}</span>
                                   </div>
                                   ${rq.message ? `<div style="font-size:12.5px; margin-top:4px;">${escapeHtml(rq.message)}</div>` : ''}
                                 </div>
                               `;
                             })
                             .join('')}
                         </div>`
                   }
                 </div>`
              : ''
          }
        </div>`
      }
      `
      }
    </section>
  `;
}

// ---------------- SUPERVISOR VIEW ----------------

function renderSupervisorView() {
  const isTop = isTopSupervisor(ui.authUser);
  const managedCircles = getSupervisorManagedCircles(state, ui.authUser);
  const managedCircleIds = new Set(managedCircles.map((c) => c.id));
  const managedStudents = state.students.filter((s) => managedCircleIds.has(s.circleId));
  const summary = calcCircleSummary(managedStudents, state.sessions, state.attendance);
  const maxWeighted = Math.max(1, summary.circleWeighted.memoryGap, summary.circleWeighted.linkage, summary.circleWeighted.tajweed, summary.circleWeighted.selfCorrection);

  const allowedRegions = isTop ? REGIONS : REGIONS.filter((r) => (ui.authUser.regions || []).includes(r.id));

  const visibleCircles = managedCircles.filter((c) => {
    if (ui.supervisorRegionFilter !== 'all' && normalizeRegion(c.region) !== ui.supervisorRegionFilter) return false;
    return true;
  });

  const filtered = summary.perStudent.filter(({ student, analytics }) => {
    const q = ui.supervisorSearch.trim().toLowerCase();
    const circle = getCircle(student.circleId);
    if (q && !student.nameAr.toLowerCase().includes(q) && !student.nameEn.toLowerCase().includes(q)) return false;
    if (ui.supervisorRegionFilter !== 'all' && normalizeRegion(circle.region) !== ui.supervisorRegionFilter) return false;
    if (ui.supervisorCircleFilter !== 'all' && student.circleId !== ui.supervisorCircleFilter) return false;
    if (ui.supervisorStageFilter !== 'all' && (student.stage || 'primary') !== ui.supervisorStageFilter) return false;
    if (ui.supervisorFilter === 'excelling') return analytics.overallMasteryScore >= 90;
    if (ui.supervisorFilter === 'at_risk') return analytics.isAtRisk;
    return true;
  });

  const barColors = { memoryGap: '#be123c', linkage: '#d97706', tajweed: '#0f6e56', selfCorrection: '#4f46e5' };
  const archived = state.archivedStudents || [];
  const visibleRequests = getVisibleRequests();
  const pendingReqCount = visibleRequests.filter((r) => r.status === 'pending').length;
  const activeTab = ui.supervisorSubTab || 'students';

  const showBackupBanner = isSuperiorUser(ui.authUser) && isEndOfDayBackupDue(state) && ui.eodBannerDismissedDate !== todayIso();

  return `
    <section class="stack-md">
      <input type="file" id="excel-file-input" accept=".xlsx,.csv,.tsv,.docx,.doc,.txt,.json" style="display:none;" />

      ${
        showBackupBanner
          ? `<div class="backup-due-banner">
               <div style="font-weight: 700; font-size: 13px;">${escapeHtml(t(ui.lang, 'backupDueBannerText'))} (${escapeHtml(state.backupSettings?.recipientEmail || '')})</div>
               <div class="row-wrap" style="gap: 6px;">
                 <button type="button" class="btn btn-primary btn-sm" id="banner-send-backup-now-btn">${escapeHtml(t(ui.lang, 'sendBackupNowBtn'))}</button>
                 <button type="button" class="btn btn-sm" id="banner-open-backup-modal-btn">${escapeHtml(t(ui.lang, 'dbBackupBtn'))}</button>
                 <button type="button" class="btn btn-sm" id="banner-dismiss-backup-btn">${escapeHtml(t(ui.lang, 'close'))}</button>
               </div>
             </div>`
          : ''
      }

      <!-- Compact 3-Metric App Strip (Fits cleanly on 1 phone row) -->
      <div class="kpi-strip-compact">
        <div class="kpi-mini">
          <span class="kpi-mini-lbl">${escapeHtml(t(ui.lang, 'totalStudents'))}</span>
          <span class="kpi-mini-val">${summary.studentsCount}</span>
        </div>
        <div class="kpi-mini">
          <span class="kpi-mini-lbl">${escapeHtml(t(ui.lang, 'avgMastery'))}</span>
          <span class="kpi-mini-val" style="color: var(--primary);">${summary.avgMastery}%</span>
        </div>
        <div class="kpi-mini">
          <span class="kpi-mini-lbl">${escapeHtml(t(ui.lang, 'atRiskStudents'))}</span>
          <span class="kpi-mini-val" style="color: ${summary.atRiskCount > 0 ? 'var(--danger)' : 'var(--success)'};">${summary.atRiskCount}</span>
        </div>
      </div>

      <!-- Compact Quick Actions & Region Strip -->
      <div class="card" style="padding: 12px 14px;">
        <div class="app-pill-strip" style="margin-bottom: 8px;">
          <button type="button" class="btn btn-primary btn-sm" id="open-add-user-btn">${escapeHtml(t(ui.lang, 'addUserBtn'))}</button>
          <button type="button" class="btn btn-gold btn-sm" id="open-add-circle-btn">+ ${escapeHtml(t(ui.lang, 'addCircleBtn'))}</button>
          <button type="button" class="btn btn-sm" id="open-add-student-btn">+ ${escapeHtml(t(ui.lang, 'addStudentBtn'))}</button>
          <button type="button" class="btn btn-sm" id="open-send-center-report-btn">${escapeHtml(t(ui.lang, 'sendReportBtn'))}</button>
        </div>
        <div class="app-pill-strip">
          <button type="button" class="btn btn-sm ${ui.supervisorRegionFilter === 'all' ? 'btn-primary' : ''}" data-sup-region="all">${escapeHtml(t(ui.lang, 'allRegions'))} (${managedCircles.length})</button>
          ${allowedRegions
            .map((r) => {
              const cnt = managedCircles.filter((c) => normalizeRegion(c.region) === r.id).length;
              return `<button type="button" class="btn btn-sm ${ui.supervisorRegionFilter === r.id ? 'btn-primary' : ''}" data-sup-region="${r.id}">${escapeHtml(regionText(r.id))} (${cnt})</button>`;
            })
            .join('')}
        </div>
      </div>

      <!-- Mobile-First 5-Tab Segmented Switcher -->
      <div class="app-seg-tabs no-print" role="tablist">
        <button type="button" class="app-seg-tab ${activeTab === 'students' ? 'active' : ''}" data-sup-subtab="students">
          <span>🎓 ${escapeHtml(t(ui.lang, 'tabStudents'))}</span>
          <span class="app-seg-badge">${filtered.length}</span>
        </button>
        <button type="button" class="app-seg-tab ${activeTab === 'circles' ? 'active' : ''}" data-sup-subtab="circles">
          <span>🕌 ${escapeHtml(t(ui.lang, 'tabCircles'))}</span>
          <span class="app-seg-badge">${visibleCircles.length}</span>
        </button>
        <button type="button" class="app-seg-tab ${activeTab === 'staff' ? 'active' : ''}" data-sup-subtab="staff">
          <span>👨‍🏫 ${escapeHtml(t(ui.lang, 'tabStaff'))}</span>
        </button>
        <button type="button" class="app-seg-tab ${activeTab === 'requests' ? 'active' : ''}" data-sup-subtab="requests">
          <span>📨 ${escapeHtml(t(ui.lang, 'tabRequests'))}</span>
          ${pendingReqCount > 0 ? `<span class="app-seg-badge is-alert">${pendingReqCount}</span>` : ''}
        </button>
        <button type="button" class="app-seg-tab ${activeTab === 'tools' ? 'active' : ''}" data-sup-subtab="tools">
          <span>📊 ${escapeHtml(t(ui.lang, 'tabReportsData'))}</span>
        </button>
      </div>

      ${
        activeTab === 'students'
          ? `
      <!-- SUBTAB 1: MINIMAL STUDENTS LIST (FULL DETAILS ON DEMAND) -->
      <div class="stack-sm">
        <div class="app-search-row">
          <input type="search" id="sup-search" class="app-search-input" placeholder="🔍 ${escapeHtml(t(ui.lang, 'searchStudentsShort'))}" value="${escapeHtml(ui.supervisorSearch)}" />
          <button type="button" class="btn btn-sm" id="sup-toggle-full-details-btn" style="flex-shrink:0;">
            ${escapeHtml(ui.supervisorShowFullDetails ? t(ui.lang, 'hideFullDetailsBtn') : t(ui.lang, 'showFullDetailsBtn'))}
          </button>
        </div>
        <div class="app-pill-strip">
          <select id="sup-circle-filter" class="select" style="width: auto; padding: 6px 10px; font-size: 12px; min-height: 36px;">
            <option value="all">${escapeHtml(t(ui.lang, 'allCircles'))}</option>
            ${managedCircles.map((c) => `<option value="${c.id}" ${ui.supervisorCircleFilter === c.id ? 'selected' : ''}>${escapeHtml(getCircleName(c))}</option>`).join('')}
          </select>
          <select id="sup-stage-filter" class="select" style="width: auto; padding: 6px 10px; font-size: 12px; min-height: 36px;">
            <option value="all">${escapeHtml(t(ui.lang, 'allStages'))}</option>
            ${STAGES.map((st) => `<option value="${st.id}" ${ui.supervisorStageFilter === st.id ? 'selected' : ''}>${escapeHtml(stageText(st.id))}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-sm ${ui.supervisorFilter === 'all' ? 'btn-primary' : ''}" data-sup-filter="all">${escapeHtml(t(ui.lang, 'filterAll'))}</button>
          <button type="button" class="btn btn-sm ${ui.supervisorFilter === 'excelling' ? 'btn-primary' : ''}" data-sup-filter="excelling">${escapeHtml(t(ui.lang, 'filterExcelling'))}</button>
          <button type="button" class="btn btn-sm ${ui.supervisorFilter === 'at_risk' ? 'btn-primary' : ''}" data-sup-filter="at_risk">${escapeHtml(t(ui.lang, 'filterAtRisk'))}</button>
        </div>

        ${
          !ui.supervisorShowFullDetails
            ? `<div class="student-clean-list">
                 ${
                   filtered.length === 0
                     ? `<div class="card" style="text-align:center; padding:28px 16px;"><p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noStudentsEmpty'))}</p></div>`
                     : filtered
                         .map(({ student, analytics }) => {
                           const circle = getCircle(student.circleId);
                           const stName = getStudentName(student);
                           return `
                             <div class="student-clean-row">
                               <div class="student-row-main">
                                 <div class="student-avatar stage-${escapeHtml(student.stage || 'primary')}">${escapeHtml(getNameInitial(stName))}</div>
                                 <div class="student-row-info">
                                   <div class="student-row-name" title="${escapeHtml(stName)}">${escapeHtml(stName)}</div>
                                   <div class="student-row-sub">
                                     <span>${escapeHtml(getCircleName(circle))}</span>
                                     ${stageBadge(student.stage)}
                                   </div>
                                 </div>
                                 <span class="badge badge-${analytics.masteryBand}">${analytics.overallMasteryScore}%</span>
                               </div>
                               <div class="student-row-actions">
                                 <button type="button" class="btn btn-primary btn-sm" data-open-student-record="${student.id}">${escapeHtml(t(ui.lang, 'studentDetailsBtn'))}</button>
                                 <button type="button" class="btn btn-sm" data-followup-student="${student.id}">📝 ${escapeHtml(t(ui.lang, 'followUpBtn'))}</button>
                               </div>
                             </div>
                           `;
                         })
                         .join('')
                 }
               </div>`
            : `<div class="card">
                 <div class="table-wrap desktop-student-table">
                   <table>
                     <thead>
                       <tr>
                         <th>${escapeHtml(t(ui.lang, 'colStudent'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'colCircle'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'stageLabel'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'colActiveJuz'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'colMastery'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'colDensity'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'colPace'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'colEstDate'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'colAttendance'))}</th>
                         <th>${escapeHtml(t(ui.lang, 'colActions'))}</th>
                       </tr>
                     </thead>
                     <tbody>
                       ${filtered
                         .map(({ student, analytics }) => {
                           const circle = getCircle(student.circleId);
                           const estText = analytics.completionStatus === 'completed' ? t(ui.lang, 'juzCompletedLabel') : analytics.estimatedCompletionDate ? formatDate(analytics.estimatedCompletionDate, ui.lang) : '—';
                           return `
                             <tr>
                               <td>
                                 <strong>${escapeHtml(getStudentName(student))}</strong>
                                 <div class="muted" style="font-family:monospace; font-size:11px;" dir="ltr">${escapeHtml(student.username)} / ${escapeHtml(student.password)}</div>
                               </td>
                               <td>
                                 <div class="muted">${escapeHtml(getCircleName(circle))}</div>
                                 ${regionBadge(circle.region)}
                               </td>
                               <td>${stageBadge(student.stage)}</td>
                               <td>${escapeHtml(t(ui.lang, 'juzLabel'))} ${analytics.activeJuz.num} (${analytics.activeJuz.percent}%)</td>
                               <td><span class="badge badge-${analytics.masteryBand}">${analytics.overallMasteryScore}%</span></td>
                               <td>${analytics.overallErrorDensity}</td>
                               <td>${analytics.weeklyPace} ${escapeHtml(t(ui.lang, 'pagesPerWeek'))}</td>
                               <td>${escapeHtml(estText)}</td>
                               <td>${analytics.attendanceRate}%</td>
                               <td>
                                 <div class="row-wrap">
                                   <button type="button" class="btn btn-primary btn-sm" data-open-student-record="${student.id}">📋</button>
                                   <button type="button" class="btn btn-sm" data-followup-student="${student.id}">${escapeHtml(t(ui.lang, 'followUpBtn'))}</button>
                                   <button type="button" class="btn btn-sm" data-move-circle-student="${student.id}">⇄</button>
                                   <button type="button" class="btn btn-sm" data-edit-student="${student.id}">${escapeHtml(t(ui.lang, 'editBtn'))}</button>
                                   <button type="button" class="btn-danger-ghost" data-del-student="${student.id}">${escapeHtml(t(ui.lang, 'deleteBtn'))}</button>
                                 </div>
                               </td>
                             </tr>
                           `;
                         })
                         .join('')}
                     </tbody>
                   </table>
                 </div>
                 <div class="mobile-student-cards">
                   ${filtered
                     .map(({ student, analytics }) => {
                       const circle = getCircle(student.circleId);
                       return `
                         <div class="mobile-student-card">
                           <div class="row-between">
                             <div>
                               <strong style="font-size:15px;">${escapeHtml(getStudentName(student))}</strong>
                               <div class="row-wrap" style="margin-top:4px; gap:5px;">${stageBadge(student.stage)} ${regionBadge(circle.region)}</div>
                             </div>
                             <span class="badge badge-${analytics.masteryBand}">${analytics.overallMasteryScore}%</span>
                           </div>
                           <div class="muted" style="font-size:12.5px;">
                             ${escapeHtml(getCircleName(circle))} · ${escapeHtml(t(ui.lang, 'juzLabel'))} ${analytics.activeJuz.num} (${analytics.activeJuz.percent}%) · ${escapeHtml(t(ui.lang, 'colAttendance'))}: ${analytics.attendanceRate}%
                           </div>
                           <div class="row-wrap" style="gap:6px;">
                             <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-open-student-record="${student.id}">${escapeHtml(t(ui.lang, 'studentDetailsBtn'))}</button>
                             <button type="button" class="btn btn-gold btn-sm" style="flex:1;" data-send-report-student="${student.id}">${escapeHtml(t(ui.lang, 'sendReportBtn'))}</button>
                           </div>
                           <div class="row-wrap" style="gap:6px;">
                             <button type="button" class="btn btn-sm" data-move-circle-student="${student.id}">⇄ ${escapeHtml(t(ui.lang, 'moveCircleBtn'))}</button>
                             <button type="button" class="btn btn-sm" data-edit-student="${student.id}">${escapeHtml(t(ui.lang, 'editBtn'))}</button>
                             <button type="button" class="btn-danger-ghost" data-del-student="${student.id}">${escapeHtml(t(ui.lang, 'deleteBtn'))}</button>
                           </div>
                         </div>
                       `;
                     })
                     .join('')}
                 </div>
               </div>`
        }
      </div>`
          : activeTab === 'circles'
            ? `
      <!-- SUBTAB 2: CIRCLES DIRECTORY -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">🕌 ${escapeHtml(t(ui.lang, 'circlesSection'))} (${visibleCircles.length})</h2>
          <button type="button" class="btn btn-primary btn-sm" id="open-add-circle-btn-2">+ ${escapeHtml(t(ui.lang, 'addCircleBtn'))}</button>
        </div>
        <div class="stack-sm">
          ${visibleCircles
            .map((c) => {
              const sts = state.students.filter((s) => s.circleId === c.id);
              const c1 = sts.filter((s) => (s.stage || 'primary') === 'primary').length;
              const c2 = sts.filter((s) => s.stage === 'intermediate').length;
              const c3 = sts.filter((s) => s.stage === 'secondary_uni').length;
              return `
                <div class="card-flat">
                  <div class="row-between" style="flex-wrap:wrap; gap:8px;">
                    <div style="min-width: 0;">
                      <div class="row-wrap" style="gap:6px;">
                        <strong style="font-size: 14px;">${escapeHtml(getCircleName(c))}</strong>
                        ${regionBadge(c.region)}
                      </div>
                      <div class="muted">${escapeHtml(getTeacherName(c))} · ${sts.length} ${escapeHtml(t(ui.lang, 'studentsCountUnit'))}</div>
                    </div>
                    <div class="row-wrap">
                      <button type="button" class="btn btn-sm" data-edit-circle="${c.id}">${escapeHtml(t(ui.lang, 'editBtn'))}</button>
                      ${isTop ? `<button type="button" class="btn-danger-ghost" data-del-circle="${c.id}">${escapeHtml(t(ui.lang, 'deleteBtn'))}</button>` : ''}
                    </div>
                  </div>
                  <div class="row-wrap" style="margin-top: 8px; gap: 6px;">
                    <span class="badge stage-pill-primary">${escapeHtml(stageText('primary'))}: ${c1}</span>
                    <span class="badge stage-pill-intermediate">${escapeHtml(stageText('intermediate'))}: ${c2}</span>
                    <span class="badge stage-pill-secondary_uni">${escapeHtml(stageText('secondary_uni'))}: ${c3}</span>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>`
            : activeTab === 'staff'
              ? `
      <!-- SUBTAB 3: TEACHERS & SUPERVISORS (CREDENTIALS HIDDEN UNTIL REQUESTED) -->
      <div class="stack-md">
        <div class="row-between" style="flex-wrap:wrap; gap:8px;">
          <button type="button" class="btn btn-sm" id="sup-toggle-creds-btn">
            ${escapeHtml(ui.supervisorShowCredentials ? t(ui.lang, 'hideLoginInfoBtn') : t(ui.lang, 'showLoginInfoBtn'))}
          </button>
          <div class="row-wrap" style="gap:6px;">
            <button type="button" class="btn btn-primary btn-sm" id="open-add-teacher-btn">+ ${escapeHtml(t(ui.lang, 'addTeacherBtn'))}</button>
            ${isTop ? `<button type="button" class="btn btn-gold btn-sm" id="open-add-user-btn-2">${escapeHtml(t(ui.lang, 'addUserBtn'))}</button>` : ''}
          </div>
        </div>

        <div class="card">
          <div class="card-header" style="margin-bottom: 10px;">
            <h2 class="card-title">👨‍🏫 ${escapeHtml(t(ui.lang, 'teachersSection'))} (${state.teachers.length})</h2>
          </div>
          <div class="stack-sm">
            ${state.teachers
              .map((tr) => {
                const cCount = state.circles.filter((c) => isTeacherInCircle(c, tr.id)).length;
                return `
                  <div class="card-flat row-between" style="flex-wrap:wrap; gap:8px;">
                    <div style="min-width: 0;">
                      <strong style="font-size: 13.5px;">${escapeHtml(ui.lang === 'ar' ? tr.nameAr : tr.nameEn)}</strong>
                      <div class="muted">${cCount} ${escapeHtml(t(ui.lang, 'circlesCountUnit'))}${tr.specialty ? ` · ${escapeHtml(tr.specialty)}` : ''}</div>
                      ${
                        ui.supervisorShowCredentials
                          ? `<div class="muted" style="font-family:monospace; font-size:11.5px; margin-top:2px;" dir="ltr">
                               🔑 ${escapeHtml(tr.username)} / ${escapeHtml(tr.password)}${tr.email ? ` · ✉ ${escapeHtml(tr.email)}` : ''}${tr.whatsapp ? ` · 💬 ${escapeHtml(tr.whatsapp)}` : ''}
                             </div>`
                          : ''
                      }
                    </div>
                    <div class="row-wrap">
                      <button type="button" class="btn btn-sm" data-send-report-user="tr:${tr.id}" title="${escapeHtml(t(ui.lang, 'sendReportBtn'))}">📤</button>
                      <button type="button" class="btn btn-sm" data-edit-teacher="${tr.id}">${escapeHtml(t(ui.lang, 'editBtn'))}</button>
                      ${isTop ? `<button type="button" class="btn-danger-ghost" data-del-teacher="${tr.id}">${escapeHtml(t(ui.lang, 'deleteBtn'))}</button>` : ''}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        ${
          isTop
            ? `<div class="card">
                <div class="card-header" style="margin-bottom: 10px;">
                  <h2 class="card-title">🏛️ ${escapeHtml(t(ui.lang, 'supervisorsSection'))} (${(state.supervisors || []).length})</h2>
                </div>
                <div class="stack-sm">
                  ${(state.supervisors || [])
                    .map((sp) => {
                      const isSup0 = Number(sp.level) === 0 || sp.isSuperior === true;
                      const canModify = !isSup0 || isSuperiorUser(ui.authUser);
                      return `
                        <div class="card-flat row-between" style="flex-wrap:wrap; gap:8px;">
                          <div style="min-width: 0;">
                            <div class="row-wrap" style="gap:6px;">
                              <strong style="font-size: 13.5px;">${escapeHtml(ui.lang === 'ar' ? sp.nameAr : sp.nameEn)}</strong>
                              ${renderUserCategoryBadge({ ...sp, role: 'supervisor' })}
                              ${Number(sp.level) === 2 ? (sp.regions || []).map((r) => regionBadge(r)).join('') : ''}
                            </div>
                            ${
                              ui.supervisorShowCredentials
                                ? `<div class="muted" style="font-family:monospace; font-size:11.5px; margin-top:3px;" dir="ltr">
                                     🔑 ${escapeHtml(sp.username)} / ${escapeHtml(sp.password)}${sp.email ? ` · ✉ ${escapeHtml(sp.email)}` : ''}${sp.whatsapp ? ` · 💬 ${escapeHtml(sp.whatsapp)}` : ''}
                                   </div>`
                                : ''
                            }
                          </div>
                          <div class="row-wrap">
                            <button type="button" class="btn btn-sm" data-send-report-user="sup:${sp.id}" title="${escapeHtml(t(ui.lang, 'sendReportBtn'))}">📤</button>
                            ${canModify ? `<button type="button" class="btn btn-sm" data-edit-supervisor="${sp.id}">${escapeHtml(t(ui.lang, 'editBtn'))}</button>` : ''}
                            ${!isSup0 ? `<button type="button" class="btn-danger-ghost" data-del-supervisor="${sp.id}">${escapeHtml(t(ui.lang, 'deleteBtn'))}</button>` : ''}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>`
            : ''
        }
      </div>`
              : activeTab === 'requests'
                ? `
      <!-- SUBTAB 4: TEACHER REQUESTS INBOX -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">📨 ${escapeHtml(t(ui.lang, 'requestsTitle'))} (${pendingReqCount} ${escapeHtml(t(ui.lang, 'requestStatus.pending'))})</h2>
        </div>
        ${
          visibleRequests.length === 0
            ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noRequests'))}</p>`
            : `<div class="stack-sm">
                ${visibleRequests
                  .map((rq) => {
                    const st = state.students.find((x) => x.id === rq.studentId);
                    const targetC = state.circles.find((x) => x.id === rq.targetCircleId);
                    const badgeCls = rq.status === 'approved' ? 'badge-excellent' : rq.status === 'rejected' ? 'badge-needsReview' : 'badge-good';
                    return `
                      <div class="card-flat row-between" style="flex-wrap:wrap; gap:10px;">
                        <div style="min-width:0; flex:1;">
                          <div class="row-wrap" style="gap:6px;">
                            <strong>${escapeHtml(t(ui.lang, `requestTypes.${rq.type || 'general'}`))}</strong>
                            ${regionBadge(rq.region)}
                            <span class="badge ${badgeCls}">${escapeHtml(t(ui.lang, `requestStatus.${rq.status}`))}</span>
                          </div>
                          <div class="muted" style="margin-top:3px;">
                            ${escapeHtml(ui.lang === 'ar' ? rq.fromTeacherNameAr : rq.fromTeacherNameEn)}
                            ${st ? ` · ${escapeHtml(getStudentName(st))}` : ''}
                            ${targetC ? ` ➔ ${escapeHtml(getCircleName(targetC))}` : ''}
                            · ${escapeHtml(formatDate((rq.createdAt || '').slice(0, 10), ui.lang))}
                          </div>
                          ${rq.message ? `<div style="margin-top:4px; font-size:12.5px;">${escapeHtml(rq.message)}</div>` : ''}
                        </div>
                        ${
                          rq.status === 'pending'
                            ? `<div class="row-wrap">
                                 <button type="button" class="btn btn-primary btn-sm" data-resolve-request="${rq.id}" data-decision="approved">${escapeHtml(t(ui.lang, 'approveBtn'))}</button>
                                 <button type="button" class="btn btn-sm" style="color:var(--danger);" data-resolve-request="${rq.id}" data-decision="rejected">${escapeHtml(t(ui.lang, 'rejectBtn'))}</button>
                               </div>`
                            : ''
                        }
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </div>`
                : `
      <!-- SUBTAB 5: ANALYTICS, EXCEL/WORD IMPORT-EXPORT & ARCHIVE -->
      <div class="stack-md">
        <div class="kpi-grid" style="margin-bottom:0;">
          <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'avgErrorDensity'))}</div><div class="kpi-value">${summary.avgErrorDensity}</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'perPage'))}</div></div>
          <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'avgPace'))}</div><div class="kpi-value">${summary.avgWeeklyPace}</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'pagesPerWeek'))}</div></div>
          <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'avgAttendance'))}</div><div class="kpi-value">${summary.avgAttendance}%</div><div class="kpi-sub">${managedCircles.length} ${escapeHtml(t(ui.lang, 'circlesCountUnit'))}</div></div>
        </div>

        <div class="card">
          <div class="card-header"><h2 class="card-title">${escapeHtml(t(ui.lang, 'mistakeDistribution'))}</h2></div>
          ${Object.keys(MISTAKE_WEIGHTS)
            .map((key) => {
              const wt = summary.circleWeighted[key], cnt = summary.circleMistakes[key], pct = Math.round((wt / maxWeighted) * 100);
              return `<div class="bar-row"><span style="font-size: 13px; font-weight: 600;">${escapeHtml(t(ui.lang, `mistakes.${key}`))}</span><div class="bar-track"><div class="bar-fill" style="width: ${pct}%; background: ${barColors[key]};"></div></div><span class="muted" style="text-align: end; font-variant-numeric: tabular-nums;">${wt.toFixed(2)} (${cnt})</span></div>`;
            })
            .join('')}
        </div>

        <div class="card">
          <div class="card-header" style="margin-bottom:10px;"><h2 class="card-title">📦 ${escapeHtml(t(ui.lang, 'tabReportsData'))}</h2></div>
          <div class="app-tools-grid">
            ${isSuperiorUser(ui.authUser) ? `<button type="button" class="app-tool-btn is-primary" id="sup-open-db-backup-btn">${escapeHtml(t(ui.lang, 'dbBackupBtn'))}</button>` : ''}
            <button type="button" class="app-tool-btn is-primary" id="export-excel-btn">↓ ${escapeHtml(t(ui.lang, 'exportExcelBtn'))}</button>
            <button type="button" class="app-tool-btn" id="export-word-btn">↓ ${escapeHtml(t(ui.lang, 'exportWordBtn'))}</button>
            <button type="button" class="app-tool-btn" id="import-excel-btn">↑ ${escapeHtml(t(ui.lang, 'importExcelBtn'))}</button>
            <button type="button" class="app-tool-btn" id="paste-import-btn">📋 ${escapeHtml(t(ui.lang, 'pasteImportBtn'))}</button>
            <button type="button" class="app-tool-btn" id="download-template-btn">📑 ${escapeHtml(t(ui.lang, 'downloadTemplateBtn'))}</button>
            <button type="button" class="app-tool-btn" id="export-backup-json-btn">↓ ${escapeHtml(t(ui.lang, 'exportBackupJsonBtn'))}</button>
            <button type="button" class="app-tool-btn" id="export-csv-btn">↓ ${escapeHtml(t(ui.lang, 'exportCsvBtn'))}</button>
            ${isTop ? `<button type="button" class="app-tool-btn" id="reset-demo-btn">↺ ${escapeHtml(t(ui.lang, 'resetDemoBtn'))}</button>` : ''}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">🗄️ ${escapeHtml(t(ui.lang, 'archiveSectionTitle'))} (${archived.length})</h2>
            ${archived.length > 0 ? `<div class="row-wrap"><button type="button" class="btn btn-sm" id="export-archive-excel-btn">↓ ${escapeHtml(t(ui.lang, 'exportArchiveExcelBtn'))}</button><button type="button" class="btn btn-sm" id="export-archive-json-btn">↓ ${escapeHtml(t(ui.lang, 'exportArchiveJsonBtn'))}</button></div>` : ''}
          </div>
          ${
            archived.length === 0
              ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'archiveEmpty'))}</p>`
              : `<div class="stack-sm">
                  ${archived
                    .map(
                      (arch) => `
                    <div class="card-flat row-between" style="flex-wrap:wrap; gap:10px;">
                      <div>
                        <strong>${escapeHtml(ui.lang === 'ar' ? arch.student.nameAr : arch.student.nameEn)}</strong>
                        ${stageBadge(arch.student.stage)}
                        <div class="muted" style="margin-top: 2px;">
                          ${escapeHtml(ui.lang === 'ar' ? arch.circleNameAr : arch.circleNameEn)} · ${(arch.sessions || []).length} ${escapeHtml(t(ui.lang, 'sessionsLogged'))}
                        </div>
                      </div>
                      <div class="row-wrap">
                        <button type="button" class="btn btn-sm" data-review-archive="${arch.archiveId}">${escapeHtml(t(ui.lang, 'reviewArchiveBtn'))}</button>
                        <button type="button" class="btn btn-primary btn-sm" data-restore-archive="${arch.archiveId}">${escapeHtml(t(ui.lang, 'restoreStudentBtn'))}</button>
                        ${isTop ? `<button type="button" class="btn-danger-ghost" data-purge-archive="${arch.archiveId}">${escapeHtml(t(ui.lang, 'permanentDeleteBtn'))}</button>` : ''}
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
          }
        </div>
      </div>`
      }
    </section>
  `;
}

// ---------------- ADMIN USERS, ROLES, PERMISSIONS & CATEGORY COLORS CONTROL CENTER ----------------

function renderAdminUsersView() {
  if (!isAdminUser(ui.authUser)) {
    return `<div class="card"><p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'devAccessDeniedToast'))}</p></div>`;
  }
  const isSupActor = isSuperiorUser(ui.authUser);
  const allUsers = getAllCategorizedUsers(state);
  const countsByCat = {};
  for (const catId of USER_CATEGORY_ORDER) countsByCat[catId] = 0;
  for (const u of allUsers) countsByCat[u.categoryId] = (countsByCat[u.categoryId] || 0) + 1;

  const q = String(ui.adminUserSearch || '').trim().toLowerCase();
  const filteredUsers = allUsers.filter((u) => {
    if (ui.adminCatFilter !== 'all' && u.categoryId !== ui.adminCatFilter) return false;
    if (q) {
      const hay = `${u.nameAr} ${u.nameEn} ${u.username} ${u.email} ${u.whatsapp}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeAdminTab =
    ui.adminSubTab === 'dev' && !isSupActor
      ? 'users'
      : ui.adminSubTab || 'users';

  return `
    <section class="stack-md">
      <!-- Compact Header & Add Buttons -->
      <div class="card" style="padding: 14px 16px;">
        <div class="row-between" style="flex-wrap:wrap; gap:8px;">
          <h2 class="card-title" style="font-size:16px;">🛡️ ${escapeHtml(t(ui.lang, 'adminPageTitle'))}</h2>
          <div class="row-wrap" style="gap:6px;">
            <button type="button" class="btn btn-primary btn-sm" id="open-add-user-btn">${escapeHtml(t(ui.lang, 'addUserBtn'))}</button>
            <button type="button" class="btn btn-gold btn-sm" id="open-add-student-btn">+ ${escapeHtml(t(ui.lang, 'addStudentBtn'))}</button>
          </div>
        </div>
      </div>

      <!-- Mobile-First Segmented Switcher -->
      <div class="app-seg-tabs no-print" role="tablist">
        <button type="button" class="app-seg-tab ${activeAdminTab === 'users' ? 'active' : ''}" data-admin-subtab="users">
          <span>👥 ${escapeHtml(t(ui.lang, 'tabUsersList'))}</span>
          <span class="app-seg-badge">${allUsers.length}</span>
        </button>
        <button type="button" class="app-seg-tab ${activeAdminTab === 'colors' ? 'active' : ''}" data-admin-subtab="colors">
          <span>🎨 ${escapeHtml(t(ui.lang, 'tabCategoryColors'))}</span>
        </button>
        ${
          isSupActor
            ? `<button type="button" class="app-seg-tab ${activeAdminTab === 'dev' ? 'active' : ''}" data-admin-subtab="dev">
                 <span>💻 ${escapeHtml(t(ui.lang, 'tabDevPortal'))}</span>
               </button>`
            : ''
        }
      </div>

      ${
        activeAdminTab === 'users'
          ? `
      <!-- SUBTAB 1: MINIMAL USERS LIST -->
      <div class="stack-sm">
        <div class="app-search-row">
          <input type="search" id="admin-user-search-input" class="app-search-input" placeholder="🔍 ${escapeHtml(t(ui.lang, 'adminSearchUsersPlaceholder'))}" value="${escapeHtml(ui.adminUserSearch || '')}" />
          <button type="button" class="btn btn-sm" id="admin-toggle-user-details-btn" style="flex-shrink:0;">
            ${escapeHtml(ui.adminShowUserDetails ? t(ui.lang, 'hideFullDetailsBtn') : t(ui.lang, 'showFullDetailsBtn'))}
          </button>
        </div>

        <div class="app-pill-strip">
          <button type="button" class="btn btn-sm ${ui.adminCatFilter === 'all' ? 'btn-primary' : ''}" data-admin-cat-filter="all">
            ${escapeHtml(t(ui.lang, 'allCategoriesTab'))} (${allUsers.length})
          </button>
          ${USER_CATEGORY_ORDER.map((catId) => {
            const cat = getUserCategory(state, catId);
            const active = ui.adminCatFilter === catId;
            const style = active
              ? `background:${cat.color}; color:#ffffff; border-color:${cat.color};`
              : `background:${cat.bgColor}; color:${cat.color}; border-color:${cat.color}44;`;
            return `
              <button type="button" class="btn btn-sm" style="${style}" data-admin-cat-filter="${catId}">
                ${escapeHtml(cat.icon || '')} ${escapeHtml(ui.lang === 'ar' ? cat.labelAr : cat.labelEn)} (${countsByCat[catId] || 0})
              </button>
            `;
          }).join('')}
        </div>

        <div class="admin-user-grid">
          ${filteredUsers
            .map((u) => {
              const cat = getUserCategory(state, u.categoryId);
              const enabledPerms = PERMISSION_KEYS.filter((k) => u.permissions?.[k]);
              const canManageTarget = !u.isSuperior || isSupActor;
              const circleObj = u.circleId ? state.circles.find((c) => c.id === u.circleId) : null;
              const editAttr =
                u.entityType === 'supervisor'
                  ? `data-edit-supervisor="${u.id}"`
                  : u.entityType === 'teacher'
                    ? `data-edit-teacher="${u.id}"`
                    : `data-edit-student="${u.id}"`;
              const delAttr =
                u.entityType === 'supervisor'
                  ? `data-del-supervisor="${u.id}"`
                  : u.entityType === 'teacher'
                    ? `data-del-teacher="${u.id}"`
                    : `data-del-student="${u.id}"`;

              return `
                <div class="admin-user-card ${u.active ? '' : 'is-suspended'}" style="border-inline-start: 4px solid ${escapeHtml(cat.color)};">
                  <div class="row-between" style="gap: 6px; flex-wrap: wrap;">
                    ${renderUserCategoryBadge(u)}
                    <span class="badge ${u.active ? 'badge-excellent' : 'badge-atRisk'}" style="font-size: 11px;">
                      ${escapeHtml(u.active ? t(ui.lang, 'accountActiveLabel') : t(ui.lang, 'accountSuspendedLabel'))}
                    </span>
                  </div>
                  <div>
                    <strong style="font-size: 14.5px;">${escapeHtml(ui.lang === 'ar' ? u.nameAr : u.nameEn)}</strong>
                    ${circleObj ? `<div class="muted" style="font-size: 12px;">${escapeHtml(getCircleName(circleObj))}</div>` : ''}
                  </div>
                  ${
                    ui.adminShowUserDetails
                      ? `<div class="muted" dir="ltr" style="font-family: monospace; font-size: 11.5px; word-break: break-all;">
                           🔑 ${escapeHtml(u.username)} / ${escapeHtml(u.password)}
                           ${u.email ? ` · ✉ ${escapeHtml(u.email)}` : ''}${u.whatsapp ? ` · 💬 ${escapeHtml(u.whatsapp)}` : ''}
                         </div>
                         <div class="row-wrap" style="gap: 5px;">
                           ${u.level === 2 ? (u.regions || []).map((r) => regionBadge(r)).join('') : ''}
                           ${u.stage ? stageBadge(u.stage) : ''}
                         </div>
                         <div class="perm-chips">
                           ${
                             enabledPerms.length === 0
                               ? `<span class="muted" style="font-size: 11px;">—</span>`
                               : enabledPerms
                                   .map((k) => `<span class="perm-chip ${k === 'canAccessDevTools' ? 'is-dev' : ''}">${escapeHtml(t(ui.lang, `perms.${k}`))}</span>`)
                                   .join('')
                           }
                         </div>`
                      : ''
                  }
                  <div class="row-wrap" style="gap: 6px; margin-top: auto; padding-top: 6px; border-top: 1px solid var(--border);">
                    ${
                      canManageTarget
                        ? `<button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-open-user-perms="${u.entityType}:${u.id}">${escapeHtml(t(ui.lang, 'editPermissionsBtn'))}</button>
                           <button type="button" class="btn btn-sm" ${editAttr}>${escapeHtml(t(ui.lang, 'editBtn'))}</button>
                           ${
                             ui.adminShowUserDetails && !u.isSuperior
                               ? `<button type="button" class="btn btn-sm" data-toggle-user-active="${u.entityType}:${u.id}" data-next-active="${!u.active}">
                                    ${escapeHtml(u.active ? t(ui.lang, 'suspendAccountBtn') : t(ui.lang, 'activateAccountBtn'))}
                                  </button>
                                  <button type="button" class="btn-danger-ghost" ${delAttr}>${escapeHtml(t(ui.lang, 'deleteBtn'))}</button>`
                               : ''
                           }`
                        : `<span class="muted" style="font-size: 11.5px;">🔒 ${escapeHtml(t(ui.lang, 'superiorProtectedHint'))}</span>`
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>`
          : activeAdminTab === 'colors'
            ? `
      <!-- SUBTAB 2: CATEGORY COLORS CUSTOMIZER -->
      <form class="card" id="admin-category-colors-form">
        <div class="card-header" style="margin-bottom: 10px;">
          <div>
            <h2 class="card-title">${escapeHtml(t(ui.lang, 'adminCatColorsTitle'))}</h2>
            <div class="muted" style="font-size: 12px; margin-top: 2px;">${escapeHtml(t(ui.lang, 'adminCatColorsHint'))}</div>
          </div>
          <div class="row-wrap" style="gap: 6px;">
            <button type="button" class="btn btn-sm" id="reset-category-colors-btn">${escapeHtml(t(ui.lang, 'resetCategoryColorsBtn'))}</button>
            <button type="submit" class="btn btn-primary btn-sm" id="save-category-colors-btn">${escapeHtml(t(ui.lang, 'saveCategoryColorsBtn'))}</button>
          </div>
        </div>
        <div class="admin-cat-grid">
          ${USER_CATEGORY_ORDER.map((catId) => {
            const cat = getUserCategory(state, catId);
            return `
              <div class="admin-cat-card" style="border-top: 3px solid ${escapeHtml(cat.color)};">
                <div class="row-between" style="gap: 6px;">
                  ${renderUserCategoryBadge(catId)}
                  <span class="muted" style="font-size: 11.5px; font-weight: 700;">L${cat.level} · ${countsByCat[catId] || 0}</span>
                </div>
                <div class="admin-color-pickers">
                  <label class="admin-color-field">
                    <span>${escapeHtml(t(ui.lang, 'catColorTextLabel'))}</span>
                    <input type="color" id="cat-color-${catId}" value="${escapeHtml(cat.color)}" />
                  </label>
                  <label class="admin-color-field">
                    <span>${escapeHtml(t(ui.lang, 'catColorBgLabel'))}</span>
                    <input type="color" id="cat-bg-${catId}" value="${escapeHtml(cat.bgColor)}" />
                  </label>
                </div>
                <div class="form-field">
                  <label for="cat-ar-${catId}">${escapeHtml(t(ui.lang, 'catNameArLabel'))}</label>
                  <input id="cat-ar-${catId}" class="input" value="${escapeHtml(cat.labelAr)}" style="padding: 6px 8px; font-size: 12.5px;" />
                </div>
                <div class="form-field">
                  <label for="cat-en-${catId}">${escapeHtml(t(ui.lang, 'catNameEnLabel'))}</label>
                  <input id="cat-en-${catId}" class="input" dir="ltr" value="${escapeHtml(cat.labelEn)}" style="padding: 6px 8px; font-size: 12.5px;" />
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </form>`
            : isSupActor
              ? `
      <!-- SUBTAB 3: EXCLUSIVE DEVELOPER PORTAL (SUPERIOR ONLY) -->
      <div class="card dev-portal-card" id="superior-dev-portal">
        <div class="card-header" style="margin-bottom: 10px;">
          <div>
            <h2 class="card-title">${escapeHtml(t(ui.lang, 'devPortalTitle'))}</h2>
            <div class="muted" style="font-size: 12px; margin-top: 2px;">${escapeHtml(t(ui.lang, 'devPortalSubtitle'))}</div>
          </div>
          ${renderUserCategoryBadge('superior')}
        </div>
        <div class="dev-link-grid" style="margin-bottom: 12px;">
          <a class="dev-link-tile" href="https://github.com/${escapeHtml(APP_CONFIG.repoOwner)}/${escapeHtml(APP_CONFIG.repoName)}" target="_blank" rel="noopener">
            <strong>🐙 ${escapeHtml(t(ui.lang, 'devLinkRepo'))} (${escapeHtml(APP_CONFIG.brandEn)})</strong>
            <span class="muted" dir="ltr" style="font-size:11px; font-family:monospace;">github.com/${escapeHtml(APP_CONFIG.repoOwner)}/${escapeHtml(APP_CONFIG.repoName)}</span>
          </a>
          <a class="dev-link-tile" href="${escapeHtml(APP_CONFIG.liveUrl)}" target="_blank" rel="noopener">
            <strong>🌐 ${escapeHtml(t(ui.lang, 'devLinkLiveApp'))} (${escapeHtml(APP_CONFIG.brandEn)})</strong>
            <span class="muted" dir="ltr" style="font-size:11px; font-family:monospace;">${escapeHtml(APP_CONFIG.liveUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</span>
          </a>
          ${
            APP_CONFIG.isDevEdition
              ? `<a class="dev-link-tile" href="${escapeHtml(APP_CONFIG.productionLiveUrl)}" target="_blank" rel="noopener">
                   <strong>🏛️ Itqan 1 (Production Live App)</strong>
                   <span class="muted" dir="ltr" style="font-size:11px; font-family:monospace;">calm999.github.io/itqan-halaqah</span>
                 </a>
                 <a class="dev-link-tile" href="https://github.com/${escapeHtml(APP_CONFIG.productionRepoOwner)}/${escapeHtml(APP_CONFIG.productionRepoName)}" target="_blank" rel="noopener">
                   <strong>📦 Itqan 1 (Production GitHub Repo)</strong>
                   <span class="muted" dir="ltr" style="font-size:11px; font-family:monospace;">github.com/${escapeHtml(APP_CONFIG.productionRepoOwner)}/${escapeHtml(APP_CONFIG.productionRepoName)}</span>
                 </a>`
              : ''
          }
          <a class="dev-link-tile" href="https://github.com/${escapeHtml(APP_CONFIG.repoOwner)}/${escapeHtml(APP_CONFIG.repoName)}/raw/main/docs/Itqan_System_Design_and_Specification.docx" target="_blank" rel="noopener">
            <strong>📄 ${escapeHtml(t(ui.lang, 'devLinkDesignDoc'))}</strong>
            <span class="muted" dir="ltr" style="font-size:11px; font-family:monospace;">docs/Itqan_System_Design_and_Specification.docx</span>
          </a>
          <a class="dev-link-tile" href="https://raw.githubusercontent.com/${escapeHtml(APP_CONFIG.repoOwner)}/${escapeHtml(APP_CONFIG.repoName)}/main/data/quran-pages.json" target="_blank" rel="noopener">
            <strong>📖 ${escapeHtml(t(ui.lang, 'devLinkQuranJson'))}</strong>
            <span class="muted" dir="ltr" style="font-size:10.5px; font-family:monospace; word-break:break-all;">SHA-256: ${EXPECTED_QURAN_SHA256.slice(0, 18)}…</span>
          </a>
          <a class="dev-link-tile" href="https://raw.githubusercontent.com/${escapeHtml(APP_CONFIG.repoOwner)}/${escapeHtml(APP_CONFIG.repoName)}/main/data/itqan-db.json" target="_blank" rel="noopener">
            <strong>🗄️ ${escapeHtml(t(ui.lang, 'devLinkLiveDb'))}</strong>
            <span class="muted" dir="ltr" style="font-size:11px; font-family:monospace;">data/itqan-db.json (rev ${state.revision || 1})</span>
          </a>
          <a class="dev-link-tile" href="https://suratmp3.com/quran/reciters/46#play" target="_blank" rel="noopener">
            <strong>🔊 ${escapeHtml(t(ui.lang, 'devLinkAudioSource'))}</strong>
            <span class="muted" dir="ltr" style="font-size:11px; font-family:monospace;">suratmp3.com/quran/reciters/46</span>
          </a>
        </div>
        <div class="app-tools-grid">
          <button type="button" class="app-tool-btn is-primary" id="dev-open-db-sync-btn">${escapeHtml(t(ui.lang, 'devActionDbSync'))}</button>
          <button type="button" class="app-tool-btn" id="dev-open-cloud-sync-btn">${escapeHtml(t(ui.lang, 'devActionCloudSync'))}</button>
          <button type="button" class="app-tool-btn" id="dev-toggle-offline-btn">${escapeHtml(t(ui.lang, 'devActionOfflineSim'))} (${ui.simulatedOffline ? 'ON' : 'OFF'})</button>
          <button type="button" class="app-tool-btn" id="dev-download-json-btn">${escapeHtml(t(ui.lang, 'devActionFullBackup'))}</button>
        </div>
      </div>`
              : ''
      }
    </section>
  `;
}

// ---------------- STUDENT & PARENT VIEWS ----------------

function renderStudentView() {
  const scoped = getScope();
  if (scoped.students.length === 0) return renderEmptyStudentsCard();
  const student = scoped.students.find((s) => s.id === ui.selectedStudentId) || scoped.students[0];
  const analytics = calcStudentAnalytics(student, state.sessions, state.attendance);
  const studentExams = (state.exams || []).filter((e) => e.studentId === student.id).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const estLabel =
    analytics.completionStatus === 'completed'
      ? t(ui.lang, 'juzCompletedLabel')
      : analytics.estimatedCompletionDate
        ? `${formatDate(analytics.estimatedCompletionDate, ui.lang)} (${t(ui.lang, 'daysRemaining', { days: analytics.estimatedDaysRemaining })})`
        : t(ui.lang, 'insufficientData');

  const activeJuzSurahs = getSurahsInJuz(analytics.activeJuz.num);
  const savedLastPage = Number(student.lastRecitationPage) || Number(analytics.sessions[0]?.endPage || analytics.sessions[0]?.startPage) || 0;
  const studentPage = Math.max(
    1,
    Math.min(
      604,
      Number(ui.studentMushafPage) ||
        (ui.studentAudioSurah ? getSurah(ui.studentAudioSurah).startPage : 0) ||
        savedLastPage ||
        activeJuzSurahs[0]?.startPage ||
        1
    )
  );
  const studentSurahNum = Number(ui.studentAudioSurah) || getSurahForPage(studentPage) || analytics.sessions[0]?.surahNum || activeJuzSurahs[0]?.num || 1;
  const savedMistakePages = getStudentMistakePages(student);
  const totalSavedErrs = savedMistakePages.reduce((s, g) => s + g.count, 0);
  const canClearMistakes = canEditStudentProgress(state, ui.authUser, student.id);
  const activeTab = ui.studentSubTab || 'mushaf';

  return `
    <section class="stack-md">
      <!-- Compact Mobile Student Hero Card -->
      <div class="student-hero-card">
        <div class="row-between" style="flex-wrap:wrap; gap:8px; margin-bottom: 10px;">
          <div style="min-width:0;">
            <h2 style="margin:0; font-size:18px; font-weight:800;">${escapeHtml(getStudentName(student))}</h2>
            <div class="muted" style="font-size:12px; margin-top:2px;">
              ${escapeHtml(getCircleName(getCircle(student.circleId)))} · ${escapeHtml(stageText(student.stage))}${savedLastPage > 0 ? ` · 📖 ص ${savedLastPage}` : ''}
            </div>
          </div>
          <div class="row-wrap" style="gap:6px;">
            <button type="button" class="btn btn-gold btn-sm" data-send-report-student="${student.id}">📤</button>
            ${
              scoped.students.length > 1
                ? `<select id="student-view-select" class="select" style="width:auto; max-width:170px; padding:5px 9px; font-size:12px; min-height:36px;">
                     ${scoped.students.map((st) => `<option value="${st.id}" ${st.id === student.id ? 'selected' : ''}>${escapeHtml(getStudentName(st))}</option>`).join('')}
                   </select>`
                : ''
            }
          </div>
        </div>
        <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:8px; background: rgba(255,255,255,0.14); border-radius:12px; padding:10px 12px;">
          <div>
            <div style="font-size:11px; opacity:0.85;">${escapeHtml(t(ui.lang, 'masteryScore'))}</div>
            <div style="font-size:19px; font-weight:800;">${analytics.overallMasteryScore}%</div>
          </div>
          <div>
            <div style="font-size:11px; opacity:0.85;">${escapeHtml(t(ui.lang, 'juzLabel'))} ${analytics.activeJuz.num}</div>
            <div style="font-size:19px; font-weight:800;">${analytics.activeJuz.percent}%</div>
          </div>
          <div>
            <div style="font-size:11px; opacity:0.85;">${escapeHtml(t(ui.lang, 'pointsLabel'))}</div>
            <div style="font-size:19px; font-weight:800;">${analytics.points.toLocaleString()}</div>
          </div>
        </div>
      </div>

      <!-- Mobile-First 3-Tab Switcher -->
      <div class="app-seg-tabs no-print" role="tablist">
        <button type="button" class="app-seg-tab ${activeTab === 'mushaf' ? 'active' : ''}" data-student-subtab="mushaf">
          <span>📖 ${escapeHtml(t(ui.lang, 'tabMushaf'))}</span>
        </button>
        <button type="button" class="app-seg-tab ${activeTab === 'map' ? 'active' : ''}" data-student-subtab="map">
          <span>🗺️ ${escapeHtml(t(ui.lang, 'tabJuzMap'))}</span>
          ${totalSavedErrs > 0 ? `<span class="app-seg-badge is-alert">${totalSavedErrs}</span>` : ''}
        </button>
        <button type="button" class="app-seg-tab ${activeTab === 'record' ? 'active' : ''}" data-student-subtab="record">
          <span>📋 ${escapeHtml(t(ui.lang, 'tabMyRecord'))}</span>
        </button>
      </div>

      ${
        activeTab === 'mushaf'
          ? `
      <!-- TAB 1: AUDIO & SYNCHRONIZED INTERACTIVE MUSHAF -->
      ${renderQuranAudioBar(studentSurahNum, false, true)}

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(t(ui.lang, 'studentMushafListenTitle'))}</h2>
            <p class="muted" style="margin: 2px 0 0;">${escapeHtml(t(ui.lang, 'clickAnyAyahToPlay'))}</p>
          </div>
          <div class="row-wrap">
            ${
              savedLastPage > 0
                ? `<button type="button" class="btn btn-gold btn-sm" data-mushaf-nav="${savedLastPage}" data-nav-surface="student">
                     ${escapeHtml(t(ui.lang, 'openLastStudentPageBtn'))} (${savedLastPage})
                   </button>`
                : ''
            }
            <button type="button" class="btn btn-sm" data-open-mushaf-page="${studentPage}">${escapeHtml(t(ui.lang, 'openMushafBtn'))}</button>
          </div>
        </div>
        ${renderVoiceRecitationCoach(studentPage, 'student')}
        <div id="mushaf-page-host" data-surface="student" data-page="${studentPage}" style="margin-top: 12px;">
          ${renderMushafPageBlock(studentPage, {
            interactiveMark: false,
            interactivePlay: true,
            studentMistakesMap: student.mushafMistakes || null,
            surface: 'student',
          })}
        </div>
      </div>`
          : activeTab === 'map'
            ? `
      <!-- TAB 2: 30-JUZ PROGRESS MAP & SAVED MISTAKES -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${escapeHtml(t(ui.lang, 'juzMapTitle'))}</h2>
          <span class="badge badge-good">${analytics.completedJuzCount} / 30</span>
        </div>
        <div class="juz-legend">
          <span class="legend-item"><span class="legend-swatch" style="background: var(--primary);"></span>${escapeHtml(t(ui.lang, 'juzStatus.mastered'))}</span>
          <span class="legend-item"><span class="legend-swatch" style="background: var(--gold);"></span>${escapeHtml(t(ui.lang, 'juzStatus.in_progress'))}</span>
          <span class="legend-item"><span class="legend-swatch" style="background: var(--warning);"></span>${escapeHtml(t(ui.lang, 'juzStatus.completed_review'))}</span>
          <span class="legend-item"><span class="legend-swatch" style="background: var(--border-strong);"></span>${escapeHtml(t(ui.lang, 'juzStatus.not_started'))}</span>
        </div>
        <div class="juz-grid">
          ${analytics.juzMap
            .map(
              (j) => `
            <button type="button" class="juz-tile status-${j.status}" data-open-juz="${j.num}">
              <div class="juz-num"><span>${escapeHtml(t(ui.lang, 'juzLabel'))} ${j.num}</span><span>${j.percent}%</span></div>
              <div class="juz-name">${escapeHtml(ui.lang === 'ar' ? j.ar : j.en)}</div>
              <div class="progress-bar"><div class="progress-fill" style="width: ${j.percent}%;"></div></div>
            </button>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${escapeHtml(t(ui.lang, 'savedMistakePagesTitle'))}</h2>
          <span class="badge ${savedMistakePages.length === 0 ? 'badge-excellent' : 'badge-needsReview'}">${totalSavedErrs}</span>
        </div>
        ${
          savedMistakePages.length === 0
            ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noSavedMistakePages'))}</p>`
            : `<div class="stack-sm">
                 ${savedMistakePages
                   .map(
                     (g) => `
                   <div class="card-flat">
                     <div class="row-between" style="flex-wrap:wrap; gap:8px; margin-bottom:6px;">
                       <strong>${escapeHtml(t(ui.lang, 'mushafPageLabel'))} ${g.page} · ${escapeHtml(t(ui.lang, 'juzLabel'))} ${pageToJuz(g.page)} (${g.count})</strong>
                       <button type="button" class="btn btn-primary btn-sm" data-mushaf-nav="${g.page}" data-nav-surface="student">${escapeHtml(t(ui.lang, 'loadMistakesIntoMushafBtn'))}</button>
                     </div>
                     <div class="row-wrap" style="gap:6px;">
                       ${g.mistakes
                         .map(
                           (err) => `<span class="badge badge-needsReview" style="gap:6px;">
                             ${escapeHtml(getSurahName(err.surahNum))} : ${err.ayahNum} — ${escapeHtml(t(ui.lang, `mistakes.${err.type}`))} (${err.count || 1}x)
                             ${canClearMistakes ? `<button type="button" class="btn btn-sm" style="padding:1px 6px; font-size:11px;" data-clear-student-mistake="${student.id}" data-page="${g.page}" data-ayah-key="${err.key}">${escapeHtml(t(ui.lang, 'clearMistakeBtn'))}</button>` : ''}
                           </span>`
                         )
                         .join('')}
                     </div>
                   </div>
                 `
                   )
                   .join('')}
               </div>`
        }
      </div>`
            : `
      <!-- TAB 3: DETAILED STATS, PAST RECITATIONS, EXAMS & BADGES (ON DEMAND) -->
      <div class="kpi-grid" style="margin-bottom:0;">
        <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'completedJuzLabel'))}</div><div class="kpi-value" style="color: var(--primary);">${analytics.completedJuzCount} / 30</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'juzLabel'))} ${analytics.activeJuz.num}: ${analytics.activeJuz.percent}%</div></div>
        <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'estJuzCompletion'))}</div><div class="kpi-value" style="font-size: 15px;">${escapeHtml(estLabel)}</div><div class="kpi-sub">${analytics.weeklyPace} ${escapeHtml(t(ui.lang, 'pagesPerWeek'))}</div></div>
        <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'streakLabel'))}</div><div class="kpi-value">${analytics.streak}</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'avgAttendance'))}: ${analytics.attendanceRate}%</div></div>
        <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'errorDensity'))}</div><div class="kpi-value">${analytics.overallErrorDensity}</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'perPage'))}</div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">📋 ${escapeHtml(t(ui.lang, 'recentLogs'))}</h2>
          <span class="muted">${analytics.sessions.length} ${escapeHtml(t(ui.lang, 'sessionsLogged'))}</span>
        </div>
        <div class="stack-sm">
          ${
            analytics.sessions.length === 0
              ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noLogs'))}</p>`
              : analytics.sessions
                  .slice(0, 10)
                  .map((s) => {
                    const m = calcSessionMetrics(s);
                    const band = getMasteryBand(m.masteryScore);
                    const errCount = (s.ayahErrors?.length) || Object.keys(s.markedAyahs || {}).length;
                    return `
                      <div class="card-flat">
                        <div class="row-between" style="margin-bottom: 4px; flex-wrap:wrap; gap:6px;">
                          <strong>${escapeHtml(getSurahName(s.surahNum))} (${s.pagesRecited} ${escapeHtml(t(ui.lang, 'pagesUnit'))})</strong>
                          <span class="badge badge-${band}">${m.masteryScore}%</span>
                        </div>
                        <div class="muted">${escapeHtml(formatDate(s.date, ui.lang))}${escapeHtml(formatSessionAyahRange(s))} · ${escapeHtml(t(ui.lang, `types.${s.type}`))} · ص ${s.startPage}${s.endPage > s.startPage ? `–${s.endPage}` : ''}${errCount > 0 ? ` · ⚠ ${errCount}` : ''}</div>
                        ${s.notes ? `<div style="margin-top: 5px; font-size: 12.5px;">📝 ${escapeHtml(s.notes)}</div>` : ''}
                        <div style="margin-top: 6px; display:flex; justify-content:flex-end;">
                          <button type="button" class="btn btn-sm" data-open-session-mushaf="${s.id}">${escapeHtml(t(ui.lang, 'viewSessionMushafBtn'))}</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">🏅 ${escapeHtml(t(ui.lang, 'examsTitle'))}</h2>
          <span class="muted">${studentExams.length}</span>
        </div>
        <div class="stack-sm">
          ${
            studentExams.length === 0
              ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noExams'))}</p>`
              : studentExams
                  .map(
                    (ex) => `
                  <div class="card-flat">
                    <div class="row-between" style="flex-wrap:wrap;">
                      <strong>${escapeHtml(ex.title)}</strong>
                      <span class="badge ${ex.passed ? 'badge-excellent' : 'badge-needsReview'}">${ex.score}/${ex.maxScore}</span>
                    </div>
                    <div class="muted">${escapeHtml(t(ui.lang, 'juzLabel'))} ${ex.juz} · ${escapeHtml(formatDate(ex.date, ui.lang))}</div>
                  </div>
                `
                  )
                  .join('')
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">🏆 ${escapeHtml(t(ui.lang, 'badgesTitle'))}</h2><span class="muted">${analytics.unlockedBadgesCount} / ${analytics.badges.length}</span></div>
        <div class="badges-grid">
          ${analytics.badges
            .map(
              (b) => `
            <div class="achievement-card ${b.unlocked ? 'unlocked' : ''}">
              <div class="ach-icon">${ICONS.award}</div>
              <div style="min-width: 0; flex: 1;">
                <div style="font-weight: 700; font-size: 13px;">${escapeHtml(t(ui.lang, `badges.${b.id}.name`))}</div>
                <div class="muted" style="font-size: 12px;">${escapeHtml(t(ui.lang, `badges.${b.id}.desc`))}</div>
                <div style="margin-top: 6px; font-size: 12px; font-weight: 600; color: ${b.unlocked ? 'var(--primary)' : 'var(--text-muted)'};">${b.unlocked ? escapeHtml(t(ui.lang, 'unlocked')) : `${b.progress}${b.unit || ''} / ${b.target}${b.unit || ''}`}</div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>`
      }
    </section>
  `;
}

function renderParentCardMarkup(snapshot, isStandaloneReadOnly) {
  const s = snapshot.s, m = snapshot.m;
  const studentName = ui.lang === 'ar' ? s.nAr : s.nEn;
  const circleName = ui.lang === 'ar' ? s.cAr : s.cEn;
  const teacherName = ui.lang === 'ar' ? s.tAr : s.tEn;
  const band = getMasteryBand(m.ms);
  const estLabel = m.cs === 'completed' ? t(ui.lang, 'juzCompletedLabel') : m.est ? `${formatDate(m.est, ui.lang)} (${t(ui.lang, 'daysRemaining', { days: m.edr })})` : t(ui.lang, 'insufficientData');
  const recList = snapshot.rec || [];

  return `
    <article class="parent-card-frame">
      <div class="parent-card-banner">
        <div>
          <span style="display:inline-block; font-size:12px; background: rgba(255,255,255,0.18); padding: 3px 10px; border-radius: 999px; margin-bottom: 6px;">${escapeHtml(t(ui.lang, 'readOnlyBadge'))}</span>
          <h2 style="margin: 0; font-size: 21px;">${escapeHtml(studentName)}</h2>
          <div style="font-size: 13px; opacity: 0.92; margin-top: 3px;">${escapeHtml(circleName)} · ${escapeHtml(t(ui.lang, 'teacherNameLabel'))}: ${escapeHtml(teacherName)}</div>
        </div>
        <div style="text-align: end;">
          <div style="font-size: 12px; opacity: 0.85;">${escapeHtml(t(ui.lang, 'generatedOn'))}</div>
          <div style="font-weight: 700;">${escapeHtml(formatDate(snapshot.g, ui.lang))}</div>
          ${
            isStandaloneReadOnly
              ? `<div class="row-wrap no-print" style="margin-top: 8px; justify-content: flex-end;">
                   <button type="button" class="btn btn-sm" id="lang-toggle-btn">${escapeHtml(t(ui.lang, 'langToggle'))}</button>
                   <button type="button" class="btn btn-sm" id="print-card-btn">${ICONS.printer} ${escapeHtml(t(ui.lang, 'printCard'))}</button>
                   <button type="button" class="btn btn-gold btn-sm" id="exit-readonly-btn">${escapeHtml(t(ui.lang, 'backToApp'))}</button>
                 </div>`
              : ''
          }
        </div>
      </div>

      <div class="parent-card-body stack-md">
        <div class="kpi-grid" style="margin-bottom: 0;">
          <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'masteryScore'))}</div><div class="kpi-value" style="color: var(--primary);">${m.ms}%</div><div class="kpi-sub"><span class="badge badge-${band}">${escapeHtml(t(ui.lang, `statusBands.${band}`))}</span></div></div>
          <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'estJuzCompletion'))}</div><div class="kpi-value" style="font-size: 15px;">${escapeHtml(estLabel)}</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'juzLabel'))} ${s.cj} (${s.cp}/${s.ct} ${escapeHtml(t(ui.lang, 'pagesUnit'))})</div></div>
          <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'weeklyPace'))}</div><div class="kpi-value">${m.wp}</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'pagesPerWeek'))}</div></div>
          <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'avgAttendance'))}</div><div class="kpi-value">${m.ar}%</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'errorDensity'))}: ${m.ed}</div></div>
        </div>
        <div style="background: var(--gold-soft); border: 1px solid var(--border-strong); border-radius: 12px; padding: 13px 15px;">
          <strong style="font-size: 13px; color: var(--gold);">${escapeHtml(t(ui.lang, 'parentGuidanceTitle'))}</strong>
          <p style="margin: 4px 0 0; font-size: 13px;">${escapeHtml(t(ui.lang, `guidance.${m.tm || 'none'}`))}</p>
        </div>
        <div>
          <div class="row-wrap" style="justify-content: space-between; margin-bottom: 8px;">
            <strong style="font-size: 14px;">${escapeHtml(t(ui.lang, 'juzOverviewParent'))}</strong>
            <span class="muted">${m.cjc}/30 ${escapeHtml(t(ui.lang, 'completedJuzLabel'))} · ${m.pts.toLocaleString()} ${escapeHtml(t(ui.lang, 'pointsLabel'))}</span>
          </div>
          <div class="mini-juz-strip">${snapshot.jm.split('').map((code, idx) => `<div class="mini-juz-cell ${code}" title="${escapeHtml(t(ui.lang, 'juzLabel'))} ${idx + 1} — ${escapeHtml(ui.lang === 'ar' ? JUZ_LIST[idx].ar : JUZ_LIST[idx].en)}">${idx + 1}</div>`).join('')}</div>
        </div>
        ${snapshot.bd && snapshot.bd.length > 0 ? `<div><strong style="font-size: 14px; display: block; margin-bottom: 8px;">${escapeHtml(t(ui.lang, 'badgesTitle'))}</strong><div class="row-wrap">${snapshot.bd.map((id) => `<span class="badge" style="background: var(--gold-soft); color: var(--gold); border: 1px solid var(--border-strong);">${ICONS.award} ${escapeHtml(t(ui.lang, `badges.${id}.name`))}</span>`).join('')}</div></div>` : ''}
        ${
          recList.length > 0
            ? `<div>
                 <button type="button" class="btn btn-sm no-print" id="toggle-parent-history-btn">
                   ${escapeHtml(ui.parentShowRecitations ? t(ui.lang, 'hideParentHistoryBtn') : t(ui.lang, 'showParentHistoryBtn'))} (${recList.length})
                 </button>
                 <div class="${ui.parentShowRecitations ? '' : 'print-only-block'}" style="margin-top: 10px;">
                   <strong style="font-size: 14px; display: block; margin-bottom: 8px;">${escapeHtml(t(ui.lang, 'recentRecitationsParent'))}</strong>
                   <div class="stack-sm">
                     ${recList.map((r) => `<div class="card-flat"><div class="row-between"><strong>${escapeHtml(getSurahName(r.su))} (${r.p} ${escapeHtml(t(ui.lang, 'pagesUnit'))})</strong><span class="badge badge-${getMasteryBand(r.ms)}">${r.ms}%</span></div><div class="muted" style="margin-top: 2px;">${escapeHtml(formatDate(r.d, ui.lang))} · ${escapeHtml(t(ui.lang, `types.${r.ty}`))} · ${escapeHtml(t(ui.lang, 'errorDensity'))}: ${r.ed}</div>${r.nt ? `<div style="margin-top: 4px; font-size: 12.5px;">“${escapeHtml(r.nt)}”</div>` : ''}</div>`).join('')}
                   </div>
                 </div>
               </div>`
            : ''
        }
      </div>
    </article>
  `;
}

function renderParentView() {
  const scoped = getScope();
  if (scoped.students.length === 0) return renderEmptyStudentsCard();
  const { url, snapshot } = getParentShareUrl(ui.parentStudentId);
  return `
    <section class="stack-md">
      <div class="card no-print">
        <div class="card-header">
          <div><h2 class="card-title">${escapeHtml(t(ui.lang, 'shareableLinkTitle'))}</h2><p class="muted" style="margin: 3px 0 0;">${escapeHtml(t(ui.lang, 'shareableLinkDesc'))}</p></div>
          <select id="parent-student-select" class="select" style="width: auto; min-width: 210px;">
            ${scoped.students.map((st) => `<option value="${st.id}" ${st.id === ui.parentStudentId ? 'selected' : ''}>${escapeHtml(getStudentName(st))}</option>`).join('')}
          </select>
        </div>
        <div class="row-wrap">
          <input id="share-url-input" class="input" type="text" readonly value="${escapeHtml(url)}" style="flex: 1; min-width: 220px; font-family: monospace; font-size: 12px;" dir="ltr" />
          <button type="button" class="btn btn-primary" data-send-report-student="${escapeHtml(ui.parentStudentId)}">${escapeHtml(t(ui.lang, 'sendReportBtn'))}</button>
          <button type="button" class="btn" id="copy-parent-link-btn">${ICONS.copy} ${escapeHtml(t(ui.lang, 'copyLink'))}</button>
          <button type="button" class="btn btn-gold" id="preview-readonly-btn">${ICONS.link} ${escapeHtml(t(ui.lang, 'previewReadOnly'))}</button>
          <button type="button" class="btn" id="print-card-btn">${ICONS.printer} ${escapeHtml(t(ui.lang, 'printCard'))}</button>
        </div>
      </div>
      ${renderParentCardMarkup(snapshot, false)}
    </section>
  `;
}

// ---------------- MODALS ----------------

function renderModals() {
  if (ui.modalJuzNum) {
    const scoped = getScope();
    const student = scoped.students.find((s) => s.id === ui.selectedStudentId) || scoped.students[0];
    if (!student) return '';
    const analytics = calcStudentAnalytics(student, state.sessions, state.attendance);
    const j = analytics.juzMap.find((x) => x.num === ui.modalJuzNum);
    const surahs = getSurahsInJuz(j.num);

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true">
          <div class="card-header">
            <h3 class="card-title">${escapeHtml(t(ui.lang, 'juzDetailTitle'))} ${j.num} — ${escapeHtml(ui.lang === 'ar' ? j.ar : j.en)}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'close'))}</button>
          </div>
          <div class="stack-sm">
            <div class="row-wrap" style="justify-content: space-between;"><span class="muted">${escapeHtml(t(ui.lang, 'pagesProgress'))}</span><strong>${j.pagesCompleted} / ${j.totalPages} (${j.percent}%)</strong></div>
            <div class="progress-bar"><div class="progress-fill" style="width:${j.percent}%;"></div></div>
            <div class="row-wrap" style="justify-content: space-between;"><span class="muted">${escapeHtml(t(ui.lang, 'masteryScore'))}</span><strong>${j.masteryScore !== null ? `${j.masteryScore}%` : '—'}</strong></div>
            <div class="row-wrap" style="justify-content: space-between;"><span class="muted">${escapeHtml(t(ui.lang, 'sessionsLogged'))}</span><strong>${j.sessionsCount}</strong></div>
            <div style="margin-top: 6px;">
              <strong style="font-size: 13px;">${escapeHtml(t(ui.lang, 'surahsInJuz'))} (${j.startPage}–${j.endPage}):</strong>
              <div class="stack-sm" style="margin-top: 8px;">${surahs.map((s) => `<div class="row-between card-flat" style="padding: 6px 10px;"><strong>${escapeHtml(ui.lang === 'ar' ? `${s.num}. سورة ${s.ar}` : `${s.num}. ${s.en}`)} <span class="muted">(ص ${s.startPage})</span></strong><div class="row-wrap" style="gap:6px;"><button type="button" class="btn btn-primary btn-sm" data-play-student-surah="${s.num}">${escapeHtml(t(ui.lang, 'listenSurahBtn'))}</button><button type="button" class="btn btn-sm" data-open-mushaf-page="${s.startPage}">${escapeHtml(t(ui.lang, 'openMushafBtn'))}</button></div></div>`).join('')}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  const m = ui.modal;
  if (!m) return '';

  if (m.type === 'addUser') {
    const isTop = isTopSupervisor(ui.authUser);
    const lvl = isTop ? Number(ui.addUserLevel || 2) : 3;
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <form class="modal-card" id="entity-add-user-form" role="dialog" aria-modal="true" style="max-width:540px;">
          <div class="card-header">
            <h3 class="card-title">${escapeHtml(t(ui.lang, 'addUserModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button>
          </div>
          <div class="stack-sm">
            <div class="form-field">
              <label for="u-level">${escapeHtml(t(ui.lang, 'userLevelLabel'))}</label>
              <select id="u-level" class="select">
                ${isTop ? `<option value="1" ${lvl === 1 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'userLevels.1'))}</option>` : ''}
                ${isTop ? `<option value="2" ${lvl === 2 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'userLevels.2'))}</option>` : ''}
                <option value="3" ${lvl === 3 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'userLevels.3'))}</option>
              </select>
            </div>
            ${
              lvl === 2
                ? `<div class="form-field">
                     <label>${escapeHtml(t(ui.lang, 'assignedRegionsLabel'))}</label>
                     <div class="row-wrap" style="gap:10px; padding:8px 10px; border:1px solid var(--border); border-radius:9px; background:var(--surface-subtle);">
                       ${REGIONS.map(
                         (r, idx) => `
                           <label style="display:inline-flex; align-items:center; gap:5px; font-size:13px; font-weight:600; cursor:pointer;">
                             <input type="checkbox" name="u-region" value="${r.id}" ${idx === 0 ? 'checked' : ''} />
                             <span>${escapeHtml(regionText(r.id))}</span>
                           </label>`
                       ).join('')}
                     </div>
                   </div>`
                : ''
            }
            <div class="form-grid">
              <div class="form-field"><label for="u-ar">${escapeHtml(t(ui.lang, 'nameArLabel'))}</label><input id="u-ar" class="input" required placeholder="مثال: مشرف الشمال" /></div>
              <div class="form-field"><label for="u-en">${escapeHtml(t(ui.lang, 'nameEnLabel'))}</label><input id="u-en" class="input" required placeholder="e.g. North Supervisor" /></div>
            </div>
            <div class="form-grid">
              <div class="form-field"><label for="u-user">${escapeHtml(t(ui.lang, 'usernameLabel'))}</label><input id="u-user" class="input" required dir="ltr" placeholder="north_sup" /></div>
              <div class="form-field"><label for="u-pass">${escapeHtml(t(ui.lang, 'passwordLabel'))}</label><input id="u-pass" class="input" required dir="ltr" value="${lvl === 3 ? '123' : '777'}" /></div>
            </div>
            <div class="form-grid">
              <div class="form-field"><label for="u-email">${escapeHtml(t(ui.lang, 'emailLabel'))}</label><input id="u-email" class="input" type="email" dir="ltr" placeholder="user@itqan.org" /></div>
              <div class="form-field"><label for="u-whatsapp">${escapeHtml(t(ui.lang, 'whatsappLabel'))}</label><input id="u-whatsapp" class="input" type="tel" dir="ltr" placeholder="+9665XXXXXXXX" /></div>
            </div>
            ${
              lvl === 3
                ? `<div class="form-field"><label for="u-spec">${escapeHtml(t(ui.lang, 'specialtyLabel'))}</label><input id="u-spec" class="input" placeholder="مثال: إجازة برواية حفص" /></div>`
                : ''
            }
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;">
              <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button>
              <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'save'))}</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  if (m.type === 'editSupervisor') {
    const existing = (state.supervisors || []).find((s) => s.id === m.id);
    if (!existing) return '';
    const regSet = new Set((existing.regions || []).map(normalizeRegion));
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <form class="modal-card" id="entity-supervisor-form" role="dialog" aria-modal="true" style="max-width:540px;">
          <div class="card-header">
            <h3 class="card-title">${escapeHtml(t(ui.lang, 'editSupervisorModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button>
          </div>
          <div class="stack-sm">
            <div class="form-field">
              <label for="sup-level">${escapeHtml(t(ui.lang, 'userLevelLabel'))}</label>
              <select id="sup-level" class="select">
                <option value="1" ${Number(existing.level) === 1 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'userLevels.1'))}</option>
                <option value="2" ${Number(existing.level) === 2 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'userLevels.2'))}</option>
              </select>
            </div>
            <div class="form-field">
              <label>${escapeHtml(t(ui.lang, 'assignedRegionsLabel'))}</label>
              <div class="row-wrap" style="gap:10px; padding:8px 10px; border:1px solid var(--border); border-radius:9px; background:var(--surface-subtle);">
                ${REGIONS.map(
                  (r) => `
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:13px; font-weight:600; cursor:pointer;">
                      <input type="checkbox" name="sup-region" value="${r.id}" ${regSet.has(r.id) ? 'checked' : ''} />
                      <span>${escapeHtml(regionText(r.id))}</span>
                    </label>`
                ).join('')}
              </div>
            </div>
            <div class="form-grid">
              <div class="form-field"><label for="sup-ar">${escapeHtml(t(ui.lang, 'nameArLabel'))}</label><input id="sup-ar" class="input" required value="${escapeHtml(existing.nameAr)}" /></div>
              <div class="form-field"><label for="sup-en">${escapeHtml(t(ui.lang, 'nameEnLabel'))}</label><input id="sup-en" class="input" required value="${escapeHtml(existing.nameEn)}" /></div>
            </div>
            <div class="form-grid">
              <div class="form-field"><label for="sup-user">${escapeHtml(t(ui.lang, 'usernameLabel'))}</label><input id="sup-user" class="input" required dir="ltr" value="${escapeHtml(existing.username)}" /></div>
              <div class="form-field"><label for="sup-pass">${escapeHtml(t(ui.lang, 'passwordLabel'))}</label><input id="sup-pass" class="input" required dir="ltr" value="${escapeHtml(existing.password)}" /></div>
            </div>
            <div class="form-grid">
              <div class="form-field"><label for="sup-email">${escapeHtml(t(ui.lang, 'emailLabel'))}</label><input id="sup-email" class="input" type="email" dir="ltr" value="${escapeHtml(existing.email || '')}" /></div>
              <div class="form-field"><label for="sup-whatsapp">${escapeHtml(t(ui.lang, 'whatsappLabel'))}</label><input id="sup-whatsapp" class="input" type="tel" dir="ltr" value="${escapeHtml(existing.whatsapp || '')}" /></div>
            </div>
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;">
              <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button>
              <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'save'))}</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  if (m.type === 'exam') {
    const scoped = getScope();
    const pool = ui.authUser?.role === 'teacher'
      ? state.students.filter((s) => scoped.ownCircleIds?.has(s.circleId))
      : scoped.students;
    const defSt = pool.find((s) => s.id === (m.studentId || ui.logger.studentId)) || pool[0];
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <form class="modal-card" id="entity-exam-form" role="dialog" aria-modal="true">
          <div class="card-header">
            <h3 class="card-title">🏅 ${escapeHtml(t(ui.lang, 'examModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button>
          </div>
          <div class="stack-sm">
            <div class="form-field">
              <label for="ex-student">${escapeHtml(t(ui.lang, 'studentLabel'))}</label>
              <select id="ex-student" class="select">
                ${pool.map((st) => `<option value="${st.id}" ${st.id === defSt?.id ? 'selected' : ''}>${escapeHtml(getStudentName(st))} (${escapeHtml(stageText(st.stage))})</option>`).join('')}
              </select>
            </div>
            <div class="form-field"><label for="ex-title">${escapeHtml(t(ui.lang, 'examTitleLabel'))}</label><input id="ex-title" class="input" required value="${escapeHtml(ui.lang === 'ar' ? `اختبار الجزء ${defSt?.currentJuz || 30}` : `Juz ${defSt?.currentJuz || 30} Exam`)}" /></div>
            <div class="form-grid">
              <div class="form-field">
                <label for="ex-type">${escapeHtml(t(ui.lang, 'examTypeLabel'))}</label>
                <select id="ex-type" class="select">
                  ${['juz_exam', 'surah_exam', 'cumulative'].map((tp) => `<option value="${tp}">${escapeHtml(t(ui.lang, `examTypes.${tp}`))}</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label for="ex-juz">${escapeHtml(t(ui.lang, 'juzLabel'))}</label>
                <select id="ex-juz" class="select">
                  ${JUZ_LIST.slice().reverse().map((j) => `<option value="${j.num}" ${j.num === (defSt?.currentJuz || 30) ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'juzLabel'))} ${j.num} — ${escapeHtml(ui.lang === 'ar' ? j.ar : j.en)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="form-field"><label for="ex-score">${escapeHtml(t(ui.lang, 'examScoreLabel'))}</label><input id="ex-score" class="input" type="number" min="0" max="100" required value="95" /></div>
            <div class="form-field"><label for="ex-notes">${escapeHtml(t(ui.lang, 'notesLabel'))}</label><textarea id="ex-notes" class="textarea" rows="2" placeholder="${escapeHtml(t(ui.lang, 'notesPlaceholder'))}"></textarea></div>
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;">
              <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button>
              <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'save'))}</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  if (m.type === 'moveCircle') {
    const st = state.students.find((s) => s.id === m.studentId);
    if (!st) return '';
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <form class="modal-card" id="entity-move-circle-form" role="dialog" aria-modal="true">
          <div class="card-header">
            <h3 class="card-title">⇄ ${escapeHtml(t(ui.lang, 'moveCircleModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button>
          </div>
          <div class="stack-sm">
            <div class="muted"><strong>${escapeHtml(getStudentName(st))}</strong> — ${escapeHtml(getCircleName(getCircle(st.circleId)))}</div>
            <div class="form-field">
              <label for="mc-target">${escapeHtml(t(ui.lang, 'targetCircleLabel'))}</label>
              <select id="mc-target" class="select">
                ${state.circles.map((c) => `<option value="${c.id}" ${c.id === st.circleId ? 'selected' : ''}>${escapeHtml(getCircleName(c))} [${escapeHtml(regionText(c.region))}]</option>`).join('')}
              </select>
            </div>
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;">
              <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button>
              <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'save'))}</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  if (m.type === 'request') {
    const scoped = getScope();
    const ownStudents = state.students.filter((s) => scoped.ownCircleIds?.has(s.circleId));
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <form class="modal-card" id="entity-request-form" role="dialog" aria-modal="true">
          <div class="card-header">
            <h3 class="card-title">📨 ${escapeHtml(t(ui.lang, 'requestModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button>
          </div>
          <div class="stack-sm">
            <div class="form-field">
              <label for="rq-type">${escapeHtml(t(ui.lang, 'requestTypeLabel'))}</label>
              <select id="rq-type" class="select">
                ${['transfer_student', 'new_circle', 'archive_student', 'general'].map((tp) => `<option value="${tp}">${escapeHtml(t(ui.lang, `requestTypes.${tp}`))}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="rq-student">${escapeHtml(t(ui.lang, 'studentLabel'))}</label>
              <select id="rq-student" class="select">
                <option value="">—</option>
                ${ownStudents.map((st) => `<option value="${st.id}">${escapeHtml(getStudentName(st))}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="rq-target-circle">${escapeHtml(t(ui.lang, 'targetCircleLabel'))}</label>
              <select id="rq-target-circle" class="select">
                <option value="">—</option>
                ${state.circles.map((c) => `<option value="${c.id}">${escapeHtml(getCircleName(c))} [${escapeHtml(regionText(c.region))}]</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="rq-msg">${escapeHtml(t(ui.lang, 'requestMessageLabel'))}</label>
              <textarea id="rq-msg" class="textarea" rows="3" required placeholder="${escapeHtml(t(ui.lang, 'requestMessagePlaceholder'))}"></textarea>
            </div>
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;">
              <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button>
              <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'sendRequestBtn'))}</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  if (m.type === 'sendReport') {
    const st = m.studentId ? state.students.find((s) => s.id === m.studentId) : null;
    const allUsers = getAllUsersForReport();
    const recType = m.recipientType || (st ? 'parent' : 'user');
    const selectedUserObj = allUsers.find((u) => u.id === m.recipientUserId) || allUsers[0] || null;
    const initialEmail =
      m.email !== undefined
        ? m.email
        : recType === 'parent'
          ? st?.parentEmail || ''
          : recType === 'student'
            ? st?.email || ''
            : selectedUserObj?.email || '';
    const initialWhatsapp =
      m.whatsapp !== undefined
        ? m.whatsapp
        : recType === 'parent'
          ? st?.parentWhatsapp || ''
          : recType === 'student'
            ? st?.whatsapp || ''
            : selectedUserObj?.whatsapp || '';
    const reportBody = m.reportText !== undefined ? m.reportText : st ? buildStudentReportText(st) : buildCenterReportText();
    const subject = st
      ? ui.lang === 'ar'
        ? `تقرير متابعة الطالب: ${st.nameAr}`
        : `Student Progress Report: ${st.nameEn}`
      : ui.lang === 'ar'
        ? 'تقرير ملخص الحلقات — منصة إتقان'
        : 'Halaqah Summary Report — Itqan';
    const waHref = buildWhatsAppUrl(initialWhatsapp, reportBody);
    const mailHref = buildMailtoUrl(initialEmail, subject, reportBody);

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width:560px;">
          <div class="card-header">
            <h3 class="card-title">${escapeHtml(t(ui.lang, 'sendReportModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'close'))}</button>
          </div>
          <div class="stack-sm">
            ${
              st
                ? `<div class="row-wrap" style="gap:6px;">
                     <span class="muted" style="font-size:12px; font-weight:700;">${escapeHtml(t(ui.lang, 'recipientTypeLabel'))}:</span>
                     <button type="button" class="btn btn-sm ${recType === 'parent' ? 'btn-primary' : ''}" data-report-rec-type="parent">${escapeHtml(t(ui.lang, 'recipientParent'))}</button>
                     <button type="button" class="btn btn-sm ${recType === 'student' ? 'btn-primary' : ''}" data-report-rec-type="student">${escapeHtml(t(ui.lang, 'recipientStudent'))}</button>
                     <button type="button" class="btn btn-sm ${recType === 'user' ? 'btn-primary' : ''}" data-report-rec-type="user">${escapeHtml(t(ui.lang, 'recipientUser'))}</button>
                   </div>`
                : ''
            }
            ${
              recType === 'user'
                ? `<div class="form-field">
                     <label for="rep-user-select">${escapeHtml(t(ui.lang, 'selectUserRecipient'))}</label>
                     <select id="rep-user-select" class="select">
                       ${allUsers.map((u) => `<option value="${escapeHtml(u.id)}" ${u.id === selectedUserObj?.id ? 'selected' : ''}>${escapeHtml(u.label)}</option>`).join('')}
                     </select>
                   </div>`
                : ''
            }
            <div class="form-grid">
              <div class="form-field">
                <label for="rep-whatsapp">${escapeHtml(t(ui.lang, 'whatsappLabel'))}</label>
                <input id="rep-whatsapp" class="input" type="tel" dir="ltr" value="${escapeHtml(initialWhatsapp)}" placeholder="+9665XXXXXXXX" />
              </div>
              <div class="form-field">
                <label for="rep-email">${escapeHtml(t(ui.lang, 'emailLabel'))}</label>
                <input id="rep-email" class="input" type="email" dir="ltr" value="${escapeHtml(initialEmail)}" placeholder="name@example.com" />
              </div>
            </div>
            <div class="form-field">
              <label for="rep-body">${escapeHtml(t(ui.lang, 'reportPreviewLabel'))}</label>
              <textarea id="rep-body" class="textarea" rows="6">${escapeHtml(reportBody)}</textarea>
            </div>
            <div class="row-wrap" style="margin-top: 6px; gap: 8px;">
              <a id="rep-whatsapp-link" href="${escapeHtml(waHref)}" target="_blank" rel="noopener" class="btn btn-primary" style="text-decoration:none; flex:1;">${escapeHtml(t(ui.lang, 'sendViaWhatsappBtn'))}</a>
              <a id="rep-email-link" href="${escapeHtml(mailHref)}" class="btn btn-gold" style="text-decoration:none; flex:1;">${escapeHtml(t(ui.lang, 'sendViaEmailBtn'))}</a>
              <button type="button" class="btn" id="rep-copy-btn">${escapeHtml(t(ui.lang, 'copyReportTextBtn'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (m.type === 'student') {
    const existing = m.mode === 'edit' ? state.students.find((s) => s.id === m.id) : null;
    const allowedCircles =
      ui.authUser?.role === 'teacher'
        ? state.circles.filter((c) => isTeacherInCircle(c, ui.authUser.id))
        : ui.authUser?.role === 'supervisor'
          ? getSupervisorManagedCircles(state, ui.authUser)
          : state.circles;
    const circleOptions = allowedCircles.length > 0 ? allowedCircles : state.circles;
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <form class="modal-card" id="entity-student-form" role="dialog" aria-modal="true">
          <div class="card-header">
            <h3 class="card-title">${escapeHtml(t(ui.lang, existing ? 'editStudentModalTitle' : 'addStudentModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button>
          </div>
          <div class="stack-sm">
            <div class="form-field"><label for="st-ar">${escapeHtml(t(ui.lang, 'nameArLabel'))}</label><input id="st-ar" class="input" required value="${escapeHtml(existing?.nameAr || '')}" placeholder="مثال: بلال سعيد العمري" /></div>
            <div class="form-field"><label for="st-en">${escapeHtml(t(ui.lang, 'nameEnLabel'))}</label><input id="st-en" class="input" required value="${escapeHtml(existing?.nameEn || '')}" placeholder="e.g. Bilal Saeed Al-Amri" /></div>
            <div class="form-grid">
              <div class="form-field"><label for="st-user">${escapeHtml(t(ui.lang, 'usernameLabel'))}</label><input id="st-user" class="input" dir="ltr" value="${escapeHtml(existing?.username || '')}" placeholder="bilal" /></div>
              <div class="form-field"><label for="st-pass">${escapeHtml(t(ui.lang, 'passwordLabel'))}</label><input id="st-pass" class="input" dir="ltr" value="${escapeHtml(existing?.password || '123')}" placeholder="123" /></div>
            </div>
            <div class="form-grid">
              <div class="form-field"><label for="st-email">${escapeHtml(t(ui.lang, 'emailLabel'))}</label><input id="st-email" class="input" type="email" dir="ltr" value="${escapeHtml(existing?.email || '')}" placeholder="student@itqan.org" /></div>
              <div class="form-field"><label for="st-whatsapp">${escapeHtml(t(ui.lang, 'whatsappLabel'))}</label><input id="st-whatsapp" class="input" type="tel" dir="ltr" value="${escapeHtml(existing?.whatsapp || '')}" placeholder="+9665XXXXXXXX" /></div>
            </div>
            <div class="form-grid">
              <div class="form-field"><label for="st-p-email">${escapeHtml(t(ui.lang, 'parentEmailLabel'))}</label><input id="st-p-email" class="input" type="email" dir="ltr" value="${escapeHtml(existing?.parentEmail || '')}" placeholder="parent@itqan.org" /></div>
              <div class="form-field"><label for="st-p-whatsapp">${escapeHtml(t(ui.lang, 'parentWhatsappLabel'))}</label><input id="st-p-whatsapp" class="input" type="tel" dir="ltr" value="${escapeHtml(existing?.parentWhatsapp || '')}" placeholder="+9665XXXXXXXX" /></div>
            </div>
            <div class="form-field"><label for="st-circle">${escapeHtml(t(ui.lang, 'circleLabel'))}</label><select id="st-circle" class="select">${circleOptions.map((c) => `<option value="${c.id}" ${c.id === (existing?.circleId || m.defaultCircleId || circleOptions[0]?.id) ? 'selected' : ''}>${escapeHtml(getCircleName(c))} [${escapeHtml(regionText(c.region))}]</option>`).join('')}</select></div>
            <div class="form-field"><label for="st-stage">${escapeHtml(t(ui.lang, 'stageLabel'))}</label><select id="st-stage" class="select">${STAGES.map((st) => `<option value="${st.id}" ${st.id === (existing?.stage || 'primary') ? 'selected' : ''}>${escapeHtml(stageText(st.id))}</option>`).join('')}</select></div>
            <div class="form-field"><label for="st-juz">${escapeHtml(t(ui.lang, 'startingJuzLabel'))}</label><select id="st-juz" class="select">${JUZ_LIST.slice().reverse().map((j) => `<option value="${j.num}" ${j.num === (existing?.currentJuz || 30) ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'juzLabel'))} ${j.num} — ${escapeHtml(ui.lang === 'ar' ? j.ar : j.en)}</option>`).join('')}</select></div>
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;">
              <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button>
              <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'save'))}</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  if (m.type === 'circle') {
    const existing = m.mode === 'edit' ? state.circles.find((c) => c.id === m.id) : null;
    const allowedRegions = isTopSupervisor(ui.authUser)
      ? REGIONS
      : REGIONS.filter((r) => (ui.authUser?.regions || []).includes(r.id));
    const regionChoices = allowedRegions.length > 0 ? allowedRegions : REGIONS;
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <form class="modal-card" id="entity-circle-form" role="dialog" aria-modal="true">
          <div class="card-header"><h3 class="card-title">${escapeHtml(t(ui.lang, existing ? 'editCircleModalTitle' : 'addCircleModalTitle'))}</h3><button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button></div>
          <div class="stack-sm">
            <div class="form-field"><label for="c-ar">${escapeHtml(t(ui.lang, 'circleNameArLabel'))}</label><input id="c-ar" class="input" required value="${escapeHtml(existing?.nameAr || '')}" placeholder="مثال: حلقة عثمان بن عفان" /></div>
            <div class="form-field"><label for="c-en">${escapeHtml(t(ui.lang, 'circleNameEnLabel'))}</label><input id="c-en" class="input" required value="${escapeHtml(existing?.nameEn || '')}" placeholder="e.g. Uthman ibn Affan Circle" /></div>
            <div class="form-field"><label for="c-region">${escapeHtml(t(ui.lang, 'regionLabel'))}</label><select id="c-region" class="select">${regionChoices.map((r) => `<option value="${r.id}" ${r.id === (existing?.region || regionChoices[0].id) ? 'selected' : ''}>${escapeHtml(regionText(r.id))}</option>`).join('')}</select></div>
            <div class="form-field"><label for="c-teacher">${escapeHtml(t(ui.lang, 'assignTeacherLabel'))}</label><select id="c-teacher" class="select"><option value="">${escapeHtml(t(ui.lang, 'unassigned'))}</option>${state.teachers.map((tr) => `<option value="${tr.id}" ${tr.id === (existing?.teacherId || '') ? 'selected' : ''}>${escapeHtml(ui.lang === 'ar' ? tr.nameAr : tr.nameEn)}</option>`).join('')}</select></div>
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;"><button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button><button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'save'))}</button></div>
          </div>
        </form>
      </div>
    `;
  }

  if (m.type === 'teacher') {
    const existing = m.mode === 'edit' ? state.teachers.find((tr) => tr.id === m.id) : null;
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <form class="modal-card" id="entity-teacher-form" role="dialog" aria-modal="true">
          <div class="card-header"><h3 class="card-title">${escapeHtml(t(ui.lang, existing ? 'editTeacherModalTitle' : 'addTeacherModalTitle'))}</h3><button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button></div>
          <div class="stack-sm">
            <div class="form-field"><label for="tr-ar">${escapeHtml(t(ui.lang, 'nameArLabel'))}</label><input id="tr-ar" class="input" required value="${escapeHtml(existing?.nameAr || '')}" placeholder="مثال: الشيخ سعيد العمري" /></div>
            <div class="form-field"><label for="tr-en">${escapeHtml(t(ui.lang, 'nameEnLabel'))}</label><input id="tr-en" class="input" required value="${escapeHtml(existing?.nameEn || '')}" placeholder="e.g. Sheikh Saeed Al-Amri" /></div>
            <div class="form-grid">
              <div class="form-field"><label for="tr-user">${escapeHtml(t(ui.lang, 'usernameLabel'))}</label><input id="tr-user" class="input" required dir="ltr" value="${escapeHtml(existing?.username || '')}" placeholder="saeed" /></div>
              <div class="form-field"><label for="tr-pass">${escapeHtml(t(ui.lang, 'passwordLabel'))}</label><input id="tr-pass" class="input" required dir="ltr" value="${escapeHtml(existing?.password || '123')}" placeholder="123" /></div>
            </div>
            <div class="form-grid">
              <div class="form-field"><label for="tr-email">${escapeHtml(t(ui.lang, 'emailLabel'))}</label><input id="tr-email" class="input" type="email" dir="ltr" value="${escapeHtml(existing?.email || '')}" placeholder="teacher@itqan.org" /></div>
              <div class="form-field"><label for="tr-whatsapp">${escapeHtml(t(ui.lang, 'whatsappLabel'))}</label><input id="tr-whatsapp" class="input" type="tel" dir="ltr" value="${escapeHtml(existing?.whatsapp || '')}" placeholder="+9665XXXXXXXX" /></div>
            </div>
            <div class="form-field"><label for="tr-spec">${escapeHtml(t(ui.lang, 'specialtyLabel'))}</label><input id="tr-spec" class="input" value="${escapeHtml(existing?.specialty || '')}" placeholder="مثال: إجازة برواية حفص" /></div>
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;"><button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button><button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'save'))}</button></div>
          </div>
        </form>
      </div>
    `;
  }

  if (m.type === 'reviewArchive') {
    const arch = (state.archivedStudents || []).find((a) => a.archiveId === m.id);
    if (!arch) return '';
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 600px;">
          <div class="card-header"><h3 class="card-title">${escapeHtml(t(ui.lang, 'archiveModalTitle'))}</h3><button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'close'))}</button></div>
          <div class="stack-sm">
            <div style="border:1px solid var(--border); border-radius:10px; padding:12px; background: var(--surface-subtle);">
              <strong style="font-size:15px;">${escapeHtml(ui.lang === 'ar' ? arch.student.nameAr : arch.student.nameEn)}</strong> ${stageBadge(arch.student.stage)}
              <div class="muted" style="margin-top:3px;">${escapeHtml(ui.lang === 'ar' ? arch.circleNameAr : arch.circleNameEn)} · ${escapeHtml(t(ui.lang, 'archivedOnLabel'))}: ${escapeHtml(formatDate((arch.archivedAt || '').slice(0, 10), ui.lang))}${arch.reason ? ` · ${escapeHtml(t(ui.lang, 'archiveReasonCol'))}: ${escapeHtml(arch.reason)}` : ''}</div>
              <div class="row-wrap" style="margin-top:8px;">
                <span class="badge badge-good">${escapeHtml(t(ui.lang, 'masteryScore'))}: ${arch.summary?.overallMasteryScore ?? 0}%</span>
                <span class="badge badge-synced">${escapeHtml(t(ui.lang, 'completedJuzLabel'))}: ${(arch.student.completedJuz || []).length}</span>
                <span class="badge badge-synced">${escapeHtml(t(ui.lang, 'sessionsLogged'))}: ${(arch.sessions || []).length}</span>
                <span class="badge badge-synced">${escapeHtml(t(ui.lang, 'colAttendance'))}: ${(arch.attendance || []).length}</span>
              </div>
            </div>
            <strong style="font-size:13px;">${escapeHtml(t(ui.lang, 'recentLogs'))} (${(arch.sessions || []).length})</strong>
            <div class="stack-sm" style="max-height: 240px; overflow-y: auto;">
              ${(arch.sessions || []).length === 0 ? `<p class="muted">${escapeHtml(t(ui.lang, 'noLogs'))}</p>` : (arch.sessions || []).map((s) => { const met = calcSessionMetrics(s); return `<div style="border:1px solid var(--border); border-radius:8px; padding:8px 10px; font-size:12px;"><div class="row-wrap" style="justify-content:space-between;"><strong>${escapeHtml(getSurahName(s.surahNum))} (${s.pagesRecited} ${escapeHtml(t(ui.lang, 'pagesUnit'))})</strong><span class="badge badge-${getMasteryBand(met.masteryScore)}">${met.masteryScore}%</span></div><div class="muted">${escapeHtml(formatDate(s.date, ui.lang))} · ${escapeHtml(t(ui.lang, `types.${s.type}`))} ${s.notes ? `· ${escapeHtml(s.notes)}` : ''}</div></div>`; }).join('')}
            </div>
            <div class="row-wrap" style="justify-content: flex-end; margin-top: 6px;"><button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'close'))}</button><button type="button" class="btn btn-primary" data-restore-archive="${arch.archiveId}">${escapeHtml(t(ui.lang, 'restoreStudentBtn'))}</button></div>
          </div>
        </div>
      </div>
    `;
  }

  if (m.type === 'confirmDelete') {
    const hintKey = m.entity === 'student' ? 'confirmDeleteStudentHint' : m.entity === 'circle' ? 'confirmDeleteCircleHint' : m.entity === 'teacher' ? 'confirmDeleteTeacherHint' : null;
    const msg = m.entity === 'reset' ? t(ui.lang, 'resetDemoConfirm') : m.entity === 'purgeArchive' ? t(ui.lang, 'confirmPurgeMsg', { name: m.name }) : t(ui.lang, 'confirmDeleteMsg', { name: m.name });
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true">
          <div class="card-header"><h3 class="card-title">${escapeHtml(t(ui.lang, m.entity === 'reset' ? 'resetDemoBtn' : 'confirmDeleteTitle'))}</h3><button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button></div>
          <p style="margin: 0 0 8px; font-weight: 600;">${escapeHtml(msg)}</p>
          ${hintKey ? `<p class="muted" style="margin: 0 0 12px;">${escapeHtml(t(ui.lang, hintKey))}</p>` : ''}
          ${m.entity === 'student' ? `<div class="form-field" style="margin-bottom: 14px;"><label for="archive-reason-input">${escapeHtml(t(ui.lang, 'archiveReasonLabel'))}</label><input id="archive-reason-input" class="input" placeholder="${escapeHtml(t(ui.lang, 'archiveReasonPlaceholder'))}" /></div>` : ''}
          <div class="row-wrap" style="justify-content: flex-end;"><button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button><button type="button" class="btn" id="confirm-delete-btn" style="background: var(--danger); border-color: var(--danger); color: #fff;">${escapeHtml(t(ui.lang, m.entity === 'reset' ? 'resetDemoBtn' : m.entity === 'purgeArchive' ? 'permanentDeleteBtn' : 'deleteBtn'))}</button></div>
        </div>
      </div>
    `;
  }
  if (m.type === 'exportReady') {
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 600px;">
          <div class="card-header">
            <h3 class="card-title">↓ ${escapeHtml(t(ui.lang, 'exportReadyTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'close'))}</button>
          </div>
          <p class="muted" style="margin: 0 0 10px;">${escapeHtml(t(ui.lang, 'exportReadySubtitle'))}</p>
          <div class="card-flat" style="margin-bottom: 12px;">
            <div style="font-weight: 700; direction: ltr; text-align: start; word-break: break-all;">${escapeHtml(m.filename)} <span class="muted">(${m.sizeKb} KB)</span></div>
            <div class="row-wrap" style="margin-top: 10px;">
              <a href="${escapeHtml(m.blobUrl)}" download="${escapeHtml(m.filename)}" class="btn btn-primary btn-sm" style="text-decoration:none;">↓ ${escapeHtml(t(ui.lang, 'directDownloadBtn'))}</a>
              ${m.dataUri ? `<a href="${escapeHtml(m.dataUri)}" download="${escapeHtml(m.filename)}" class="btn btn-gold btn-sm" style="text-decoration:none;">↓ ${escapeHtml(t(ui.lang, 'altDownloadBtn'))}</a>` : ''}
            </div>
          </div>
          ${m.sheets && m.sheets.length > 0 ? `
            <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px;">
              ${m.sheets.map((sh, idx) => `
                <div class="row-between card-flat" style="padding: 8px 10px;">
                  <div><strong>${escapeHtml(sh.name)}</strong> <span class="muted">(${Math.max(0, (sh.rows?.length || 1) - 1)})</span></div>
                  <button type="button" class="btn btn-sm" data-copy-export-sheet="${idx}">📋 ${escapeHtml(t(ui.lang, 'copySheetExcelBtn'))}</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
          ${m.rawText ? `
            <div style="margin-bottom: 12px;">
              <textarea id="export-raw-text" class="input" rows="5" readonly dir="ltr" style="font-family: monospace; font-size: 11px;">${escapeHtml(m.rawText)}</textarea>
              <button type="button" class="btn btn-sm" id="copy-export-raw-btn" style="margin-top: 6px;">📋 ${escapeHtml(t(ui.lang, 'copyLink'))}</button>
            </div>
          ` : ''}
          <div class="row-wrap" style="justify-content: flex-end;">
            <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'close'))}</button>
          </div>
        </div>
      </div>
    `;
  }

  if (m.type === 'pasteImport') {
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 600px;">
          <div class="card-header">
            <h3 class="card-title">📋 ${escapeHtml(t(ui.lang, 'pasteImportTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'cancel'))}</button>
          </div>
          <p class="muted" style="margin: 0 0 8px;">${escapeHtml(t(ui.lang, 'pasteImportHint'))}</p>
          <form id="paste-import-form" style="display:flex; flex-direction:column; gap:10px;">
            <textarea id="paste-import-textarea" class="input" rows="8" placeholder="${escapeHtml(t(ui.lang, 'pasteImportPlaceholder'))}" required></textarea>
            <div class="row-wrap" style="justify-content: flex-end;">
              <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button>
              <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'pasteImportSubmit'))}</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  if (m.type === 'cloudSync') {
    if (!isSuperiorUser(ui.authUser)) return '';
    const saved = loadCloudConfig() || { url: '', anonKey: '', roomId: APP_CONFIG.defaultRoomId };
    const isLive = ui.cloudStatus.status === 'connected';
    const shareUrl = saved.url && saved.anonKey ? encodeCloudSyncLink(saved, `${window.location.origin}${window.location.pathname}`) : '';
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 620px;">
          <div class="card-header">
            <h3 class="card-title">☁️ ${escapeHtml(t(ui.lang, 'cloudModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'close'))}</button>
          </div>
          <p class="muted" style="margin: 0 0 12px;">${escapeHtml(t(ui.lang, 'cloudModalDesc'))}</p>
          <div class="row-wrap" style="margin-bottom: 12px; justify-content: space-between;">
            <span class="badge ${isLive ? 'badge-excellent' : ui.cloudStatus.status === 'error' ? 'badge-atRisk' : 'badge-good'}" style="white-space:normal; word-break:break-word; line-height:1.45; max-width:100%;">
              ${escapeHtml(isLive ? t(ui.lang, 'cloudConnected') : ui.cloudStatus.status === 'error' ? `${t(ui.lang, 'cloudError')}: ${ui.cloudStatus.lastError}` : t(ui.lang, 'cloudDisconnected'))}
            </span>
            ${
              isLive
                ? `<div class="row-wrap">
                     <button type="button" class="btn btn-sm" id="cloud-pull-now-btn">↓ ${escapeHtml(t(ui.lang, 'cloudPullNowBtn'))}</button>
                     <button type="button" class="btn btn-sm" id="cloud-push-now-btn">↑ ${escapeHtml(t(ui.lang, 'cloudPushNowBtn'))}</button>
                     <button type="button" class="btn btn-sm" id="cloud-disconnect-btn" style="color: var(--danger);">${escapeHtml(t(ui.lang, 'cloudDisconnectBtn'))}</button>
                   </div>`
                : ''
            }
          </div>
          <form id="cloud-sync-form" class="stack-sm" style="margin-bottom: 14px;">
            <div class="form-field">
              <label for="cloud-url-input">${escapeHtml(t(ui.lang, 'cloudUrlLabel'))}</label>
              <input id="cloud-url-input" class="input" dir="ltr" placeholder="https://xxxxx.supabase.co" value="${escapeHtml(saved.url || '')}" required />
            </div>
            <div class="form-field">
              <label for="cloud-key-input">${escapeHtml(t(ui.lang, 'cloudKeyLabel'))}</label>
              <input id="cloud-key-input" class="input" dir="ltr" placeholder="eyJhbGciOi... / sb_publishable_..." value="${escapeHtml(saved.anonKey || '')}" required />
            </div>
            <div class="form-field">
              <label for="cloud-room-input">${escapeHtml(t(ui.lang, 'cloudRoomLabel'))}</label>
              <input id="cloud-room-input" class="input" dir="ltr" placeholder="${escapeHtml(APP_CONFIG.defaultRoomId)}" value="${escapeHtml(saved.roomId || APP_CONFIG.defaultRoomId)}" required />
            </div>
            <div class="row-wrap" style="justify-content: flex-end;">
              <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'cloudConnectBtn'))}</button>
            </div>
          </form>
          ${
            shareUrl
              ? `<div class="card-flat" style="margin-bottom: 12px;">
                   <div style="font-weight: 700; font-size: 12.5px; margin-bottom: 4px;">${escapeHtml(t(ui.lang, 'cloudShareLinkTitle'))}</div>
                   <p class="muted" style="margin: 0 0 8px; font-size: 12px;">${escapeHtml(t(ui.lang, 'cloudShareLinkDesc'))}</p>
                   <div class="row-wrap">
                     <input id="cloud-share-url-input" class="input" dir="ltr" readonly value="${escapeHtml(shareUrl)}" style="flex:1; min-width: 180px; font-size: 11px;" />
                     <button type="button" class="btn btn-gold btn-sm" id="copy-cloud-link-btn">${escapeHtml(t(ui.lang, 'cloudCopyLinkBtn'))}</button>
                   </div>
                 </div>`
              : ''
          }
          <div class="card-flat">
            <div class="row-between" style="margin-bottom: 6px;">
              <strong style="font-size: 12px;">${escapeHtml(t(ui.lang, 'cloudSqlTitle'))}</strong>
              <button type="button" class="btn btn-sm" id="copy-cloud-sql-btn">${escapeHtml(t(ui.lang, 'cloudCopySqlBtn'))}</button>
            </div>
            <textarea id="cloud-sql-box" class="input" rows="5" readonly dir="ltr" style="font-family: monospace; font-size: 11px;">${escapeHtml(SUPABASE_SETUP_SQL)}</textarea>
          </div>
        </div>
      </div>
    `;
  }

  if (m.type === 'sessionMushaf') {
    const sess = (state.sessions || []).find((s) => s.id === m.sessionId);
    if (!sess) return '';
    const st = (state.students || []).find((x) => x.id === sess.studentId);
    const activePage = Math.max(1, Math.min(604, Number(m.page) || Number(sess.startPage) || 1));
    const pageSpan = [];
    for (let pg = Number(sess.startPage) || activePage; pg <= Math.min(604, (Number(sess.endPage) || activePage)); pg++) {
      pageSpan.push(pg);
    }
    const errList = Array.isArray(sess.ayahErrors) && sess.ayahErrors.length > 0
      ? sess.ayahErrors
      : Object.entries(sess.markedAyahs || {}).map(([key, type]) => {
          const [sStr, aStr] = String(key).split(':');
          return { key, surahNum: Number(sStr) || sess.surahNum, ayahNum: Number(aStr) || 1, page: activePage, type };
        });
    const canClear = st ? canEditStudentProgress(state, ui.authUser, st.id) : false;

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 780px;">
          <div class="card-header">
            <div>
              <h3 class="card-title">📖 ${escapeHtml(t(ui.lang, 'sessionMushafModalTitle'))}</h3>
              <div class="muted" style="font-size: 12px; margin-top: 2px;">
                ${st ? escapeHtml(getStudentName(st)) : ''} · ${escapeHtml(getSurahName(sess.surahNum))} · ص ${sess.startPage}${sess.endPage > sess.startPage ? `–${sess.endPage}` : ''} · ${escapeHtml(formatDate(sess.date, ui.lang))}
              </div>
            </div>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'close'))}</button>
          </div>
          ${
            pageSpan.length > 1
              ? `<div class="row-wrap" style="margin-bottom: 10px; gap: 5px;">
                   ${pageSpan.map((pg) => `<button type="button" class="btn btn-sm ${pg === activePage ? 'btn-primary' : ''}" data-mushaf-nav="${pg}" data-nav-surface="modal">ص ${pg}</button>`).join('')}
                 </div>`
              : ''
          }
          ${
            errList.length > 0
              ? `<div class="card-flat" style="margin-bottom: 12px; padding: 10px 12px;">
                   <div style="font-weight: 700; font-size: 12.5px; margin-bottom: 6px;">${escapeHtml(t(ui.lang, 'ayahErrorsSavedLabel'))} (${errList.length})</div>
                   <div class="row-wrap" style="gap: 6px;">
                     ${errList
                       .map((err) => {
                         const stillActiveOnStudent = st?.mushafMistakes?.[String(err.page || activePage)]?.[err.key];
                         return `<span class="badge badge-needsReview" style="gap: 6px;">
                           <button type="button" class="btn btn-sm" style="padding:1px 6px; font-size:11px;" data-mushaf-nav="${err.page || activePage}" data-nav-surface="modal">${escapeHtml(getSurahName(err.surahNum))} : ${err.ayahNum}</button>
                           <span>${escapeHtml(t(ui.lang, `mistakes.${err.type}`))}</span>
                           ${canClear && stillActiveOnStudent ? `<button type="button" class="btn btn-sm" style="padding:1px 6px; font-size:11px;" data-clear-student-mistake="${st.id}" data-page="${err.page || activePage}" data-ayah-key="${err.key}">${escapeHtml(t(ui.lang, 'clearMistakeBtn'))}</button>` : ''}
                         </span>`;
                       })
                       .join('')}
                   </div>
                 </div>`
              : ''
          }
          <div id="mushaf-page-host" data-surface="modal" data-page="${activePage}">
            ${renderMushafPageBlock(activePage, {
              surface: 'modal',
              highlightSessionMap: sess.markedAyahs || {},
              studentMistakesMap: st?.mushafMistakes || null,
              interactivePlay: true,
              disablePlayHighlight: false,
            })}
          </div>
        </div>
      </div>
    `;
  }

  if (m.type === 'dbBackup') {
    if (!isSuperiorUser(ui.authUser)) return '';
    const bak = state.backupSettings || {};
    const gh = loadGithubDbConfig();
    const snaps = ui.backupModalSnapshots || [];
    const logs = state.backupLogs || [];
    const fsSupported = isFileSystemAccessSupported();
    const usageMb = ui.storageStatus.usage ? (ui.storageStatus.usage / (1024 * 1024)).toFixed(2) : '0.00';

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 720px;">
          <div class="card-header">
            <h3 class="card-title">💾 ${escapeHtml(t(ui.lang, 'dbBackupModalTitle'))}</h3>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'close'))}</button>
          </div>

          <div class="stack-md">
            <!-- 1. Browser Persistent Storage (IndexedDB v2) -->
            <div class="card-flat">
              <div class="row-between" style="flex-wrap:wrap; gap:8px;">
                <div>
                  <strong style="font-size: 13px;">${escapeHtml(t(ui.lang, 'permanentStorageTitle'))}</strong>
                  <div class="muted" style="font-size: 12px; margin-top: 2px;">
                    [${APP_VERSION}] · DB v${state.version || 6} · rev ${state.revision || 1} · ${usageMb} MB · ${escapeHtml((state.updatedAt || '').replace('T', ' ').slice(0, 19))}
                  </div>
                </div>
                <div class="row-wrap">
                  <span class="badge ${ui.storageStatus.persisted ? 'badge-excellent' : 'badge-good'}">
                    ${escapeHtml(ui.storageStatus.persisted ? t(ui.lang, 'storagePersistedYes') : t(ui.lang, 'storagePersistedNo'))}
                  </span>
                  ${!ui.storageStatus.persisted ? `<button type="button" class="btn btn-primary btn-sm" id="request-persist-storage-btn">${escapeHtml(t(ui.lang, 'enablePersistStorageBtn'))}</button>` : ''}
                </div>
              </div>
            </div>

            <!-- 2. Linked Permanent Local File + JSON Restore -->
            <div class="card-flat">
              <strong style="font-size: 13px;">${escapeHtml(t(ui.lang, 'linkedFileTitle'))}</strong>
              <p class="muted" style="margin: 3px 0 8px; font-size: 12px;">${escapeHtml(t(ui.lang, 'linkedFileHint'))}</p>
              <div class="muted" style="font-size: 12px; margin-bottom: 8px;">
                ${
                  ui.linkedFileName
                    ? `<span class="badge badge-excellent">${escapeHtml(t(ui.lang, 'linkedFileActive'))} ${escapeHtml(ui.linkedFileName)}</span>`
                    : escapeHtml(t(ui.lang, 'noLinkedFile'))
                }
              </div>
              <div class="row-wrap" style="gap: 6px;">
                ${
                  fsSupported
                    ? `<button type="button" class="btn btn-primary btn-sm" id="link-new-db-file-btn">${escapeHtml(t(ui.lang, 'linkNewDbFileBtn'))}</button>
                       <button type="button" class="btn btn-sm" id="open-linked-db-file-btn">${escapeHtml(t(ui.lang, 'openLinkedDbFileBtn'))}</button>
                       ${ui.linkedFileNeedsPermission ? `<button type="button" class="btn btn-gold btn-sm" id="regrant-file-perm-btn">🔓 Permission</button>` : ''}
                       ${ui.linkedFileHandle ? `<button type="button" class="btn btn-sm" id="unlink-db-file-btn" style="color:var(--danger);">${escapeHtml(t(ui.lang, 'unlinkDbFileBtn'))}</button>` : ''}`
                    : ''
                }
                <input type="file" id="import-db-json-input" accept=".json" style="display:none;" />
                <button type="button" class="btn btn-gold btn-sm" id="import-db-json-file-btn">${escapeHtml(t(ui.lang, 'openLinkedDbFileBtn'))} (JSON)</button>
                <button type="button" class="btn btn-sm" id="download-daily-backup-now-btn">${escapeHtml(t(ui.lang, 'downloadBackupJsonBtn'))}</button>
              </div>
            </div>

            <!-- 3. Automated End-of-Day Email Backup -->
            <form class="card-flat stack-sm" id="backup-settings-form">
              <div class="row-between" style="flex-wrap:wrap; gap:6px;">
                <strong style="font-size: 13px;">${escapeHtml(t(ui.lang, 'dailyEmailBackupTitle'))}</strong>
                ${bak.lastBackupSentAt ? `<span class="badge badge-good">${escapeHtml(bak.lastBackupDate || '')} (${escapeHtml(bak.lastBackupStatus || 'sent')})</span>` : ''}
              </div>
              <label style="display:flex; align-items:center; gap:8px; font-size:12.5px; font-weight:600; cursor:pointer;">
                <input type="checkbox" id="bak-auto-eod" ${bak.autoEodEnabled !== false ? 'checked' : ''} />
                <span>${escapeHtml(t(ui.lang, 'autoEodEnabledLabel'))}</span>
              </label>
              <div class="form-grid">
                <div class="form-field">
                  <label for="bak-eod-time">${escapeHtml(t(ui.lang, 'eodTimeLabel'))}</label>
                  <input id="bak-eod-time" type="time" class="input" dir="ltr" value="${escapeHtml(bak.eodTime || '21:00')}" />
                </div>
                <div class="form-field">
                  <label for="bak-email">${escapeHtml(t(ui.lang, 'backupRecipientEmailLabel'))}</label>
                  <input id="bak-email" type="email" class="input" dir="ltr" placeholder="supervisor@example.com" value="${escapeHtml(bak.recipientEmail || '')}" />
                </div>
                <div class="form-field full">
                  <label for="bak-method">${escapeHtml(t(ui.lang, 'deliveryMethodLabel'))}</label>
                  <select id="bak-method" class="select">
                    <option value="mailto" ${(bak.deliveryMethod || 'mailto') === 'mailto' ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'deliveryMailto'))}</option>
                    <option value="webhook" ${bak.deliveryMethod === 'webhook' ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'deliveryWebhook'))}</option>
                    <option value="emailjs" ${bak.deliveryMethod === 'emailjs' ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'deliveryEmailjs'))}</option>
                  </select>
                </div>
                <div class="form-field full">
                  <label for="bak-webhook-url">${escapeHtml(t(ui.lang, 'webhookUrlLabel'))}</label>
                  <input id="bak-webhook-url" type="url" class="input" dir="ltr" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(bak.webhookUrl || '')}" />
                </div>
                <div class="form-field">
                  <label for="bak-emailjs-service">EmailJS Service ID</label>
                  <input id="bak-emailjs-service" class="input" dir="ltr" value="${escapeHtml(bak.emailJsServiceId || '')}" />
                </div>
                <div class="form-field">
                  <label for="bak-emailjs-template">EmailJS Template / Public Key</label>
                  <div class="row-wrap" style="gap: 4px;">
                    <input id="bak-emailjs-template" class="input" dir="ltr" placeholder="template_id" value="${escapeHtml(bak.emailJsTemplateId || '')}" style="flex:1; min-width:90px;" />
                    <input id="bak-emailjs-key" class="input" dir="ltr" placeholder="public_key" value="${escapeHtml(bak.emailJsPublicKey || '')}" style="flex:1; min-width:90px;" />
                  </div>
                </div>
              </div>
              <div class="row-wrap" style="justify-content: flex-end; gap: 8px;">
                <button type="button" class="btn btn-gold btn-sm" id="send-daily-backup-now-btn">${escapeHtml(t(ui.lang, 'sendBackupNowBtn'))}</button>
                <button type="submit" class="btn btn-primary btn-sm" id="save-backup-settings-btn">${escapeHtml(t(ui.lang, 'saveBtn'))}</button>
              </div>
            </form>

            <!-- 4. GitHub Repository DB Auto-Commit -->
            <form class="card-flat stack-sm" id="github-db-form">
              <div class="row-between" style="flex-wrap:wrap; gap:6px;">
                <strong style="font-size: 13px;">${escapeHtml(t(ui.lang, 'githubDbTitle'))}</strong>
                ${
                  gh.token && gh.autoPush
                    ? `<span class="badge ${ui.githubSyncStatus === 'error' ? 'badge-atRisk' : 'badge-excellent'}">${escapeHtml(ui.githubSyncStatus === 'error' ? `⚠ ${ui.githubLastError || 'Error'}` : t(ui.lang, 'dbSavedGithubBadge'))}</span>`
                    : ''
                }
              </div>
              <p class="muted" style="margin: 0; font-size: 12px;">${escapeHtml(t(ui.lang, 'githubPublicAutoLoadHint'))}</p>
              <div class="form-grid">
                <div class="form-field">
                  <label for="gh-db-owner">GitHub Owner</label>
                  <input id="gh-db-owner" class="input" dir="ltr" value="${escapeHtml(gh.owner || APP_CONFIG.repoOwner)}" />
                </div>
                <div class="form-field">
                  <label for="gh-db-repo">Repository</label>
                  <input id="gh-db-repo" class="input" dir="ltr" value="${escapeHtml(gh.repo || APP_CONFIG.repoName)}" />
                </div>
                <div class="form-field">
                  <label for="gh-db-branch">${escapeHtml(t(ui.lang, 'githubBranchLabel'))}</label>
                  <div class="row-wrap" style="gap: 4px;">
                    <input id="gh-db-branch" class="input" dir="ltr" value="${escapeHtml(gh.branch || 'main')}" style="width: 90px;" />
                    <input id="gh-db-path" class="input" dir="ltr" value="${escapeHtml(gh.path || 'data/itqan-db.json')}" style="flex:1; min-width:120px;" />
                  </div>
                </div>
                <div class="form-field">
                  <label for="gh-db-token">${escapeHtml(t(ui.lang, 'githubTokenLabel'))}</label>
                  <input id="gh-db-token" type="password" autocomplete="new-password" spellcheck="false" class="input" dir="ltr" placeholder="github_pat_..." value="${escapeHtml(gh.token || '')}" />
                </div>
              </div>
              <label style="display:flex; align-items:center; gap:8px; font-size:12px; font-weight:600; cursor:pointer;">
                <input type="checkbox" id="gh-db-auto-push" ${gh.token ? (gh.autoPush ? 'checked' : '') : 'checked'} />
                <span>${escapeHtml(t(ui.lang, 'githubAutoPushLabel'))}</span>
              </label>
              <div class="row-wrap" style="justify-content: flex-end; gap: 6px;">
                <button type="button" class="btn btn-sm" id="github-pull-now-btn">${escapeHtml(t(ui.lang, 'githubPullNowBtn'))}</button>
                <button type="button" class="btn btn-sm" id="github-push-now-btn">${escapeHtml(t(ui.lang, 'githubPushNowBtn'))}</button>
                <button type="submit" class="btn btn-primary btn-sm">${escapeHtml(t(ui.lang, 'saveBtn'))}</button>
              </div>
            </form>

            <!-- 5. Rolling 14-Day IndexedDB Snapshots -->
            <div class="card-flat">
              <strong style="font-size: 13px;">${escapeHtml(t(ui.lang, 'rollingSnapshotsTitle'))} (${snaps.length})</strong>
              <div class="stack-sm" style="margin-top: 8px; max-height: 180px; overflow-y: auto;">
                ${
                  snaps.length === 0
                    ? `<div class="muted" style="font-size: 12px;">—</div>`
                    : snaps
                        .map(
                          (sn) => `
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding:6px 8px; border:1px solid var(--border); border-radius:8px; background:var(--surface);">
                          <div style="font-size: 12px;">
                            <strong>${escapeHtml(sn.date)}</strong> · rev ${sn.revision} · ${sn.studentsCount} ${escapeHtml(t(ui.lang, 'studentsCountUnit'))} · ${sn.sessionsCount} ${escapeHtml(t(ui.lang, 'sessionsLogged'))}
                          </div>
                          <button type="button" class="btn btn-gold btn-sm" data-restore-snapshot="${escapeHtml(sn.date)}">${escapeHtml(t(ui.lang, 'restoreSnapshotBtn'))}</button>
                        </div>
                      `
                        )
                        .join('')
                }
              </div>
            </div>

            <!-- 6. Dispatch Logs & GitHub Actions Cron YAML -->
            <div class="card-flat">
              <strong style="font-size: 13px;">${escapeHtml(t(ui.lang, 'backupLogTitle'))} (${logs.length})</strong>
              ${
                logs.length > 0
                  ? `<div class="stack-sm" style="margin-top: 6px; max-height: 120px; overflow-y: auto;">
                       ${logs.slice(0, 8).map((l) => `<div class="muted" style="font-size:11.5px;">${escapeHtml(l.date)} · ${escapeHtml(l.method)} · ${escapeHtml(l.recipientEmail)} · <strong>${escapeHtml(l.status)}</strong></div>`).join('')}
                     </div>`
                  : `<div class="muted" style="font-size: 12px; margin-top: 4px;">—</div>`
              }
              <details style="margin-top: 8px;">
                <summary style="cursor: pointer; font-size: 12px; font-weight: 700; color: var(--primary);">${escapeHtml(t(ui.lang, 'githubActionsCronHint'))}</summary>
                <div style="margin-top: 6px;">
                  <button type="button" class="btn btn-sm" id="copy-backup-workflow-btn" style="margin-bottom: 6px;">📋 Copy Workflow YAML</button>
                  <textarea id="gh-workflow-yaml-box" class="input" rows="5" readonly dir="ltr" style="font-family: monospace; font-size: 11px;">${escapeHtml(GITHUB_BACKUP_WORKFLOW_YAML)}</textarea>
                </div>
              </details>
            </div>
          </div>
        </div>
      </div>
    `;
  }
  if (m.type === 'userPermissions') {
    if (!isAdminUser(ui.authUser)) return '';
    const target = getAllCategorizedUsers(state).find((u) => u.entityType === m.entityType && u.id === m.id);
    if (!target) return '';
    const isSupTarget = target.isSuperior;
    const isActorSuperior = isSuperiorUser(ui.authUser);
    const canChangeLevel = !isSupTarget && (target.entityType === 'supervisor' || target.entityType === 'teacher');
    const currentRegions = new Set((target.regions || []).map(normalizeRegion));
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 600px;">
          <div class="card-header">
            <div>
              <h3 class="card-title">🔐 ${escapeHtml(t(ui.lang, 'permissionsModalTitle'))}</h3>
              <div class="row-wrap" style="margin-top:4px; gap:6px;">
                <strong>${escapeHtml(ui.lang === 'ar' ? target.nameAr : target.nameEn)}</strong>
                ${renderUserCategoryBadge(target)}
                <span class="muted" dir="ltr" style="font-family:monospace; font-size:12px;">(${escapeHtml(target.username)})</span>
              </div>
            </div>
            <button type="button" class="btn btn-sm" id="close-modal-btn">${escapeHtml(t(ui.lang, 'close'))}</button>
          </div>
          ${
            isSupTarget && !isActorSuperior
              ? `<p class="muted" style="margin:0 0 12px;">${escapeHtml(t(ui.lang, 'superiorProtectedHint'))}</p>`
              : `<form id="user-permissions-form" class="stack-sm">
                  ${
                    canChangeLevel
                      ? `<div class="form-field">
                           <label for="perm-target-level">${escapeHtml(t(ui.lang, 'targetRoleLevelLabel'))}</label>
                           <select id="perm-target-level" class="select">
                             <option value="1" ${target.level === 1 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'userLevels.1'))}</option>
                             <option value="2" ${target.level === 2 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'userLevels.2'))}</option>
                             <option value="3" ${target.level === 3 ? 'selected' : ''}>${escapeHtml(t(ui.lang, 'userLevels.3'))}</option>
                           </select>
                         </div>`
                      : ''
                  }
                  <div class="form-field" id="perm-regions-wrap" style="${target.level === 2 ? '' : 'display:none;'}">
                    <label>${escapeHtml(t(ui.lang, 'assignedRegionsLabel'))}</label>
                    <div class="row-wrap" style="gap: 8px;">
                      ${REGIONS.map(
                        (r) => `
                          <label style="display:inline-flex; align-items:center; gap:5px; font-size:12.5px; cursor:pointer; padding:4px 8px; border:1px solid var(--border); border-radius:8px; background:var(--surface-subtle);">
                            <input type="checkbox" name="perm-region" value="${r.id}" ${currentRegions.has(r.id) ? 'checked' : ''} />
                            <span>${escapeHtml(ui.lang === 'ar' ? r.ar : r.en)}</span>
                          </label>
                        `
                      ).join('')}
                    </div>
                  </div>
                  <div class="form-field" id="perm-circle-wrap" style="${target.level === 3 || target.level === 4 ? '' : 'display:none;'}">
                    <label for="perm-circle-select">${escapeHtml(t(ui.lang, 'circleLabel'))}</label>
                    <select id="perm-circle-select" class="select">
                      <option value="">${escapeHtml(t(ui.lang, 'unassigned'))}</option>
                      ${(state.circles || [])
                        .map((c) => `<option value="${c.id}" ${target.circleId === c.id ? 'selected' : ''}>${escapeHtml(getCircleName(c))} (${escapeHtml(regionText(c.region))})</option>`)
                        .join('')}
                    </select>
                  </div>
                  ${
                    !isSupTarget
                      ? `<label class="perm-checkbox-row" style="margin-top:4px;">
                           <input type="checkbox" id="perm-account-active" ${target.active ? 'checked' : ''} />
                           <span><strong>${escapeHtml(t(ui.lang, 'accountStatusLabel'))}</strong></span>
                         </label>`
                      : ''
                  }
                  <div>
                    <div style="font-weight:700; font-size:13px; margin:6px 0;">${escapeHtml(t(ui.lang, 'permissionsChecklistTitle'))}</div>
                    <div class="perm-checkbox-list">
                      ${PERMISSION_KEYS.map((k) => {
                        const isDevKey = k === 'canAccessDevTools';
                        const checked = isDevKey ? isSupTarget : Boolean(target.permissions?.[k]);
                        const disabled = isDevKey || isSupTarget;
                        return `
                          <label class="perm-checkbox-row ${disabled ? 'is-locked' : ''}">
                            <input type="checkbox" id="perm-chk-${k}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
                            <span>
                              <span>${escapeHtml(t(ui.lang, `perms.${k}`))}</span>
                              ${isDevKey ? `<span class="muted" style="display:block; font-size:11px;">${escapeHtml(t(ui.lang, 'devToolsSuperiorOnlyNote'))}</span>` : ''}
                            </span>
                          </label>
                        `;
                      }).join('')}
                    </div>
                  </div>
                  <div class="row-wrap" style="justify-content: flex-end; margin-top: 8px;">
                    <button type="button" class="btn" id="close-modal-btn-2">${escapeHtml(t(ui.lang, 'cancel'))}</button>
                    <button type="submit" class="btn btn-primary">${escapeHtml(t(ui.lang, 'save'))}</button>
                  </div>
                </form>`
          }
        </div>
      </div>
    `;
  }
  if (m.type === 'studentRecord') {
    const st = (state.students || []).find((x) => x.id === m.studentId);
    if (!st) return '';
    const circle = getCircle(st.circleId);
    const analytics = calcStudentAnalytics(st, state.sessions, state.attendance);
    const savedPages = getStudentMistakePages(st);
    const totalSavedErrs = savedPages.reduce((s, g) => s + g.count, 0);
    const stSessions = (state.sessions || [])
      .filter((s) => s.studentId === st.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const stExams = (state.exams || [])
      .filter((e) => e.studentId === st.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const stAtt = (state.attendance || [])
      .filter((a) => a.studentId === st.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 14);
    const canEdit = canEditStudentProgress(state, ui.authUser, st.id);
    const isSup = ui.authUser?.role === 'supervisor';
    const rTab = ui.studentRecordTab || 'overview';
    const estLabel =
      analytics.completionStatus === 'completed'
        ? t(ui.lang, 'juzCompletedLabel')
        : analytics.estimatedCompletionDate
          ? `${formatDate(analytics.estimatedCompletionDate, ui.lang)} (${t(ui.lang, 'daysRemaining', { days: analytics.estimatedDaysRemaining })})`
          : t(ui.lang, 'insufficientData');

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="max-width: 720px;">
          <div class="modal-handle"></div>
          <div class="modal-sticky-head">
            <div class="row-between" style="gap:8px; align-items:flex-start;">
              <div style="min-width:0;">
                <h3 class="card-title" style="font-size:16px;">${escapeHtml(getStudentName(st))}</h3>
                <div class="row-wrap" style="margin-top:4px; gap:5px;">
                  <span class="muted" style="font-size:12px;">${escapeHtml(getCircleName(circle))}</span>
                  ${stageBadge(st.stage)}
                  <span class="badge badge-${analytics.masteryBand}">${analytics.overallMasteryScore}%</span>
                  ${st.lastRecitationPage > 0 ? `<span class="badge badge-good">📖 ص ${st.lastRecitationPage}</span>` : ''}
                </div>
              </div>
              <button type="button" class="btn btn-sm" id="close-modal-btn">✕</button>
            </div>

            <!-- Compact Quick Actions Strip -->
            <div class="app-pill-strip" style="margin-top: 10px;">
              ${canEdit ? `<button type="button" class="btn btn-primary btn-sm" data-followup-student="${st.id}">📝 ${escapeHtml(t(ui.lang, 'followUpBtn'))}</button>` : ''}
              <button type="button" class="btn btn-gold btn-sm" data-send-report-student="${st.id}">${escapeHtml(t(ui.lang, 'sendReportBtn'))}</button>
              <button type="button" class="btn btn-sm" data-goto-student="${st.id}">${escapeHtml(t(ui.lang, 'viewMap'))}</button>
              <button type="button" class="btn btn-sm" data-goto-parent="${st.id}">${escapeHtml(t(ui.lang, 'openParentCard'))}</button>
              ${
                canEdit && !isSup
                  ? `<select class="select" style="width:auto; padding:4px 8px; font-size:12px; min-height:36px;" title="${escapeHtml(t(ui.lang, 'moveSubgroupLabel'))}" data-move-subgroup-student="${st.id}">
                       ${STAGES.map((opt) => `<option value="${opt.id}" ${(st.stage || 'primary') === opt.id ? 'selected' : ''}>${escapeHtml(stageText(opt.id))}</option>`).join('')}
                     </select>`
                  : ''
              }
              ${
                isSup
                  ? `<button type="button" class="btn btn-sm" data-move-circle-student="${st.id}">⇄ ${escapeHtml(t(ui.lang, 'moveCircleBtn'))}</button>
                     <button type="button" class="btn btn-sm" data-edit-student="${st.id}">${escapeHtml(t(ui.lang, 'editBtn'))}</button>
                     <button type="button" class="btn-danger-ghost" data-del-student="${st.id}">${escapeHtml(t(ui.lang, 'deleteBtn'))}</button>`
                  : ''
              }
            </div>

            <!-- 4-Tab Record Switcher -->
            <div class="app-seg-tabs" style="margin-top: 10px;">
              <button type="button" class="app-seg-tab ${rTab === 'overview' ? 'active' : ''}" data-record-tab="overview">📊 ${escapeHtml(t(ui.lang, 'recordTabOverview'))}</button>
              <button type="button" class="app-seg-tab ${rTab === 'sessions' ? 'active' : ''}" data-record-tab="sessions">📖 ${escapeHtml(t(ui.lang, 'recordTabSessions'))} (${stSessions.length})</button>
              <button type="button" class="app-seg-tab ${rTab === 'mistakes' ? 'active' : ''}" data-record-tab="mistakes">⚠️ ${escapeHtml(t(ui.lang, 'recordTabMistakes'))} (${totalSavedErrs})</button>
              <button type="button" class="app-seg-tab ${rTab === 'exams' ? 'active' : ''}" data-record-tab="exams">🏅 ${escapeHtml(t(ui.lang, 'recordTabExams'))} (${stExams.length})</button>
            </div>
          </div>

          <div class="stack-md">
            ${
              rTab === 'overview'
                ? `
              <div class="kpi-grid" style="grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom:0;">
                <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'masteryScore'))}</div><div class="kpi-value" style="font-size:20px; color:var(--primary);">${analytics.overallMasteryScore}%</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'errorDensity'))}: ${analytics.overallErrorDensity}</div></div>
                <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'colActiveJuz'))}</div><div class="kpi-value" style="font-size:20px;">${escapeHtml(t(ui.lang, 'juzLabel'))} ${analytics.activeJuz.num}</div><div class="kpi-sub">${analytics.activeJuz.percent}%</div></div>
                <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'weeklyPace'))}</div><div class="kpi-value" style="font-size:20px;">${analytics.weeklyPace}</div><div class="kpi-sub">${escapeHtml(t(ui.lang, 'pagesPerWeek'))}</div></div>
                <div class="kpi-card"><div class="kpi-label">${escapeHtml(t(ui.lang, 'colAttendance'))}</div><div class="kpi-value" style="font-size:20px;">${analytics.attendanceRate}%</div><div class="kpi-sub">${escapeHtml(estLabel)}</div></div>
              </div>

              <div class="card-flat">
                <strong style="font-size:13px; display:block; margin-bottom:6px;">📅 ${escapeHtml(t(ui.lang, 'pastAttendanceTitle'))} (${stAtt.length})</strong>
                ${
                  stAtt.length === 0
                    ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noAttendanceYet'))}</p>`
                    : `<div class="row-wrap" style="gap:6px;">
                         ${stAtt.map((a) => `<span class="att-btn att-${a.status}" style="font-size:11.5px;">${escapeHtml(formatDate(a.date, ui.lang))}: ${escapeHtml(t(ui.lang, `attendanceStatus.${a.status}`))}</span>`).join('')}
                       </div>`
                }
              </div>

              <div>
                <button type="button" class="btn btn-sm" id="toggle-record-login-btn">
                  ${escapeHtml(ui.studentRecordShowLogin ? t(ui.lang, 'hideLoginInfoBtn') : t(ui.lang, 'showLoginInfoBtn'))}
                </button>
                ${
                  ui.studentRecordShowLogin
                    ? `<div class="card-flat" style="margin-top:8px; font-family:monospace; font-size:12px;" dir="ltr">
                         🔑 ${escapeHtml(st.username || '—')} / ${escapeHtml(st.password || '—')}
                         ${st.parentWhatsapp || st.whatsapp ? `<br/>💬 ${escapeHtml(st.parentWhatsapp || st.whatsapp)}` : ''}
                         ${st.parentEmail || st.email ? `<br/>✉ ${escapeHtml(st.parentEmail || st.email)}` : ''}
                       </div>`
                    : ''
                }
              </div>`
                : rTab === 'sessions'
                  ? `
              ${
                stSessions.length === 0
                  ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noLogs'))}</p>`
                  : `<div class="stack-sm">
                       ${stSessions
                         .map((s) => {
                           const mInfo = calcSessionMetrics(s);
                           const band = getMasteryBand(mInfo.masteryScore);
                           const errCount = s.ayahErrors?.length || Object.keys(s.markedAyahs || {}).length;
                           return `
                             <div class="card-flat">
                               <div class="row-between" style="flex-wrap:wrap; gap:6px;">
                                 <strong>${escapeHtml(getSurahName(s.surahNum))}${escapeHtml(formatSessionAyahRange(s))} · ${escapeHtml(t(ui.lang, `types.${s.type}`))} · ص ${s.startPage}${s.endPage > s.startPage ? `–${s.endPage}` : ''}</strong>
                                 <div class="row-wrap" style="gap:5px;">
                                   <span class="badge badge-${band}">${mInfo.masteryScore}%</span>
                                   <button type="button" class="btn btn-sm" data-open-session-mushaf="${s.id}">${escapeHtml(t(ui.lang, 'viewSessionMushafBtn'))}</button>
                                 </div>
                               </div>
                               <div class="muted" style="font-size:11.5px; margin-top:2px;">
                                 ${escapeHtml(formatDate(s.date, ui.lang))} · ${s.pagesRecited} ${escapeHtml(t(ui.lang, 'pagesUnit'))} · ${escapeHtml(t(ui.lang, 'errorDensity'))}: ${mInfo.errorDensity}${errCount > 0 ? ` · ⚠ ${errCount}` : ''}
                               </div>
                               ${s.notes ? `<div style="margin-top:4px; font-size:12px;">📝 ${escapeHtml(s.notes)}</div>` : ''}
                             </div>
                           `;
                         })
                         .join('')}
                     </div>`
              }`
                  : rTab === 'mistakes'
                    ? `
              ${
                savedPages.length === 0
                  ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noSavedMistakePages'))}</p>`
                  : `<div class="stack-sm">
                       ${savedPages
                         .map(
                           (g) => `
                         <div class="card-flat">
                           <div class="row-between" style="margin-bottom:6px;">
                             <strong>${escapeHtml(t(ui.lang, 'mushafPageLabel'))} ${g.page} · ${escapeHtml(t(ui.lang, 'juzLabel'))} ${pageToJuz(g.page)}</strong>
                             <span class="badge badge-needsReview">${g.count}</span>
                           </div>
                           <div class="row-wrap" style="gap:6px;">
                             ${g.mistakes
                               .map(
                                 (err) => `<span class="badge badge-needsReview" style="gap:5px;">
                                   ${escapeHtml(getSurahName(err.surahNum))} : ${err.ayahNum} (${escapeHtml(t(ui.lang, `mistakes.${err.type}`))})
                                   ${canEdit ? `<button type="button" class="btn btn-sm" style="padding:1px 6px; font-size:11px;" data-clear-student-mistake="${st.id}" data-page="${g.page}" data-ayah-key="${err.key}">${escapeHtml(t(ui.lang, 'clearMistakeBtn'))}</button>` : ''}
                                 </span>`
                               )
                               .join('')}
                           </div>
                         </div>
                       `
                         )
                         .join('')}
                     </div>`
              }`
                    : `
              ${
                stExams.length === 0
                  ? `<p class="muted" style="margin:0;">${escapeHtml(t(ui.lang, 'noExams'))}</p>`
                  : `<div class="stack-sm">
                       ${stExams
                         .map(
                           (ex) => `
                         <div class="card-flat row-between" style="flex-wrap:wrap; gap:6px;">
                           <div>
                             <strong>${escapeHtml(ex.title)}</strong>
                             <div class="muted" style="font-size:11.5px;">${escapeHtml(t(ui.lang, 'juzLabel'))} ${ex.juz} · ${escapeHtml(formatDate(ex.date, ui.lang))}</div>
                           </div>
                           <span class="badge ${ex.passed ? 'badge-excellent' : 'badge-needsReview'}">${ex.score}/${ex.maxScore}</span>
                         </div>
                       `
                         )
                         .join('')}
                     </div>`
              }`
            }
          </div>
        </div>
      </div>
    `;
  }
  return '';
}

function render() {
  applyThemeAndDirection();
  const root = document.getElementById('app');

  if (ui.sharedParentSnapshot) {
    root.innerHTML = `<main style="padding-top: 8px;">${renderParentCardMarkup(ui.sharedParentSnapshot, true)}</main>`;
    bindEvents();
    return;
  }

  if (!ui.authUser) {
    root.innerHTML = renderLoginScreen();
    bindEvents();
    return;
  }

  syncValidSelections();

  let body = '';
  if (ui.role === 'teacher') body = renderTeacherView();
  else if (ui.role === 'supervisor') body = renderSupervisorView();
  else if (ui.role === 'adminUsers') body = renderAdminUsersView();
  else if (ui.role === 'student') body = renderStudentView();
  else if (ui.role === 'parent') body = renderParentView();
  else if (ui.role === 'mushaf') body = renderMushafView();

  root.innerHTML = `${renderHeader()}${renderRoleNav()}<main>${body}</main>${renderModals()}`;
  bindEvents();
}

function exportSupervisorCsv() {
  const summary = calcCircleSummary(state.students, state.sessions, state.attendance);
  const rows = [['Student (AR)', 'Student (EN)', 'Circle', 'Stage', 'Active Juz', 'Mastery %', 'Error Density', 'Weekly Pace (pg/wk)', 'Est Juz Completion', 'Attendance %', 'Points']];
  for (const { student, analytics } of summary.perStudent) {
    rows.push([student.nameAr, student.nameEn, getCircle(student.circleId).nameEn, getStageLabel(student.stage, ui.lang), String(analytics.activeJuz.num), String(analytics.overallMasteryScore), String(analytics.overallErrorDensity), String(analytics.weeklyPace), analytics.estimatedCompletionDate || analytics.completionStatus, String(analytics.attendanceRate), String(analytics.points)]);
  }
  const csv = '\uFEFF' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const bytes = new TextEncoder().encode(csv);
  triggerDownload(new Blob([bytes], { type: 'text/csv;charset=utf-8;' }), `itqan-halaqah-report-${todayIso()}.csv`, { bytes, sheets: [{ name: 'CSV', rows }], rawText: csv });
}

function exportFullExcel() {
  const summary = calcCircleSummary(state.students, state.sessions, state.attendance);
  const sheets = buildFullSheets(state, summary, getCircle, getTeacherName, getSurahName, ui.lang);
  const bytes = buildWorkbookXlsx(sheets);
  triggerDownload(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `itqan-halaqah-${todayIso()}.xlsx`, { bytes, sheets });
}

function exportFullWord() {
  const summary = calcCircleSummary(state.students, state.sessions, state.attendance);
  const sheets = buildFullSheets(state, summary, getCircle, getTeacherName, getSurahName, ui.lang);
  const bytes = buildTeacherStudentsWordDocx({
    title: ui.lang === 'ar' ? 'تقرير الحلقات والطلاب الشامل — منصة إتقان' : 'Complete Halaqah & Students Report — Itqan',
    subtitle: `${todayIso()} · ${state.students.length} ${t(ui.lang, 'studentsCountUnit')}`,
    sheets: sheets.slice(2, 5), // Students, Recitations, Attendance
    lang: ui.lang,
  });
  triggerDownload(
    new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
    `itqan-students-${todayIso()}.docx`,
    { bytes, sheets: sheets.slice(2, 5) }
  );
}

function exportTeacherStudentsExcel() {
  const scoped = getScope();
  const sheets = buildTeacherStudentSheets(scoped.students, scoped.sessions, scoped.attendance, calcStudentAnalytics, getCircle, getSurahName, ui.lang);
  const bytes = buildWorkbookXlsx(sheets);
  triggerDownload(
    new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `itqan-my-students-${todayIso()}.xlsx`,
    { bytes, sheets }
  );
}

function exportTeacherStudentsWord() {
  const scoped = getScope();
  const circleLabel = scoped.circles.length === 1 ? getCircleName(scoped.circles[0]) : t(ui.lang, 'allCircles');
  const sheets = buildTeacherStudentSheets(scoped.students, scoped.sessions, scoped.attendance, calcStudentAnalytics, getCircle, getSurahName, ui.lang);
  const bytes = buildTeacherStudentsWordDocx({
    title: ui.lang === 'ar' ? `بيانات طلاب الحلقة — ${circleLabel}` : `Circle Students Data — ${circleLabel}`,
    subtitle: `${todayIso()} · ${scoped.students.length} ${t(ui.lang, 'studentsCountUnit')}`,
    sheets,
    lang: ui.lang,
  });
  triggerDownload(
    new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
    `itqan-my-students-${todayIso()}.docx`,
    { bytes, sheets }
  );
}

function exportFullBackupJson() {
  const json = serializeDatabaseJson(state);
  const bytes = new TextEncoder().encode(json);
  triggerDownload(new Blob([bytes], { type: 'application/json;charset=utf-8;' }), `itqan-full-backup-${todayIso()}.json`, { bytes, rawText: json });
}

function exportArchiveExcel() {
  const isAr = ui.lang === 'ar';
  const rows = [isAr ? ['الاسم بالعربية', 'الاسم بالإنجليزية', 'الحلقة السابقة', 'المرحلة', 'تاريخ الأرشفة', 'السبب', 'الجلسات المحفوظة', 'الإتقان %', 'الأجزاء المكتملة', 'النقاط'] : ['Student (AR)', 'Student (EN)', 'Previous Circle', 'Stage', 'Archived Date', 'Reason', 'Saved Sessions', 'Mastery %', 'Completed Juz', 'Points']];
  for (const arch of state.archivedStudents || []) {
    rows.push([arch.student.nameAr, arch.student.nameEn, isAr ? arch.circleNameAr : arch.circleNameEn, getStageLabel(arch.student.stage, ui.lang), (arch.archivedAt || '').slice(0, 10), arch.reason || '', (arch.sessions || []).length, arch.summary?.overallMasteryScore ?? 0, (arch.student.completedJuz || []).join(', '), arch.summary?.points ?? 0]);
  }
  const sheets = [{ name: isAr ? 'أرشيف الطلاب' : 'Archived Students', rows, rtl: isAr }];
  const bytes = buildWorkbookXlsx(sheets);
  triggerDownload(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `itqan-archive-${todayIso()}.xlsx`, { bytes, sheets });
}

function exportArchiveJson() {
  const json = JSON.stringify({ exportedAt: new Date().toISOString(), archivedStudents: state.archivedStudents || [] }, null, 2);
  const bytes = new TextEncoder().encode(json);
  triggerDownload(new Blob([bytes], { type: 'application/json;charset=utf-8;' }), `itqan-archive-${todayIso()}.json`, { bytes, rawText: json });
}

function bindEvents() {
  document.getElementById('lang-toggle-btn')?.addEventListener('click', () => {
    ui.lang = ui.lang === 'ar' ? 'en' : 'ar';
    localStorage.setItem(APP_CONFIG.langKey, ui.lang);
    render();
  });

  document.getElementById('force-update-app-btn')?.addEventListener('click', async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
      }
      if (typeof caches !== 'undefined' && caches.keys) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
      }
    } catch {}
    const cleanUrl = `${window.location.origin}${window.location.pathname}?v=${Date.now()}${window.location.hash || ''}`;
    window.location.replace(cleanUrl);
  });

  document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.theme = btn.dataset.themePick;
      localStorage.setItem(APP_CONFIG.themeKey, ui.theme);
      render();
    });
  });

  // Login screen bindings
  document.querySelectorAll('[data-quick-login]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const u = document.getElementById('login-username');
      const p = document.getElementById('login-password');
      if (u && p) {
        u.value = btn.dataset.quickLogin;
        p.value = btn.dataset.quickPass;
      }
    });
  });

  document.getElementById('login-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const u = document.getElementById('login-username')?.value || '';
    const p = document.getElementById('login-password')?.value || '';
    const user = authenticateUser(state, u, p);
    if (!user) {
      ui.loginError = t(ui.lang, 'loginError');
      render();
      return;
    }
    ui.authUser = user;
    ui.loginError = '';
    ui.teacherCircleFilter = '';
    ui.teacherStageFilter = 'all';
    ui.role = user.role === 'supervisor' ? 'supervisor' : user.role === 'teacher' ? 'teacher' : 'student';
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(user)); } catch {}
    render();
  });

  document.getElementById('logout-btn')?.addEventListener('click', () => {
    ui.authUser = null;
    ui.loginError = '';
    try { localStorage.removeItem(AUTH_KEY); } catch {}
    render();
  });

  document.getElementById('exit-readonly-btn')?.addEventListener('click', () => {
    ui.sharedParentSnapshot = null;
    history.replaceState(null, '', window.location.pathname + window.location.search);
    if (ui.authUser) ui.role = 'parent';
    render();
  });

  document.getElementById('print-card-btn')?.addEventListener('click', () => window.print());

  document.getElementById('toggle-offline-btn')?.addEventListener('click', async () => {
    ui.simulatedOffline = !ui.simulatedOffline;
    if (!isOffline() && (state.syncQueue || []).length > 0) {
      const synced = flushSyncQueue(state);
      await saveState(state);
      showToast(t(ui.lang, 'syncedToast', { count: synced }));
    }
    render();
  });

  document.getElementById('sync-now-btn')?.addEventListener('click', async () => {
    const synced = flushSyncQueue(state);
    await saveState(state);
    showToast(t(ui.lang, 'syncedToast', { count: synced }));
    render();
  });

  document.getElementById('mobile-menu-toggle-btn')?.addEventListener('click', () => {
    ui.mobileMenuOpen = !ui.mobileMenuOpen;
    render();
  });

  document.querySelectorAll('[data-scroll-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.scrollTarget;
      let needsRender = false;
      if (targetId === 'teacher-exams-section' && !ui.teacherShowExams) { ui.teacherShowExams = true; needsRender = true; }
      if (targetId === 'teacher-requests-section' && !ui.teacherShowRequests) { ui.teacherShowRequests = true; needsRender = true; }
      if (targetId === 'teacher-logs-section' && !ui.teacherShowRecentLogs) { ui.teacherShowRecentLogs = true; needsRender = true; }
      if (needsRender) {
        render();
        setTimeout(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
      } else {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  document.querySelectorAll('[data-role]').forEach((btn) => {
    btn.addEventListener('click', () => { ui.role = btn.dataset.role; ui.mobileMenuOpen = false; render(); });
  });

  // Mushaf controls & Synchronized Surah + Ayah Playback
  document.getElementById('mushaf-surah-jump')?.addEventListener('change', (e) => {
    ui.mushafPage = Number(e.target.value) || 1;
    ui.activePlayingAyah = null;
    ui.activePlayingSurah = null;
    ui.isAudioPlaying = false;
    render();
  });
  document.getElementById('mushaf-juz-jump')?.addEventListener('change', (e) => {
    ui.mushafPage = Number(e.target.value) || 1;
    ui.activePlayingAyah = null;
    ui.activePlayingSurah = null;
    ui.isAudioPlaying = false;
    render();
  });
  document.getElementById('mushaf-page-input')?.addEventListener('change', (e) => {
    ui.mushafPage = Math.max(1, Math.min(604, Number(e.target.value) || 1));
    ui.activePlayingAyah = null;
    ui.activePlayingSurah = null;
    ui.isAudioPlaying = false;
    render();
  });
  document.getElementById('mushaf-font-dec')?.addEventListener('click', () => { ui.mushafFontSize = Math.max(16, ui.mushafFontSize - 2); render(); });
  document.getElementById('mushaf-font-inc')?.addEventListener('click', () => { ui.mushafFontSize = Math.min(38, ui.mushafFontSize + 2); render(); });

  const handleAudioToggleOrStart = () => {
    const audioEl = document.getElementById('quran-audio-player');
    if (audioEl && !audioEl.paused) {
      audioEl.pause();
      return;
    }
    if (ui.syncedAyahPlayMode && ui.audioReciter !== 'local') {
      const page = getActiveListeningPage(1);
      const currentTarget = (ui.activePlayingAyah && Number(ui.activePlayingAyah.page) === page)
        ? ui.activePlayingAyah
        : resolveDefaultAyahForContext(page, ui.activePlayingSurah);
      playSyncedAyah(currentTarget, { autoplay: true });
      return;
    }
    if (audioEl) {
      const sNum = Number(audioEl.dataset.surahNum) || getSurahForPage(getActiveListeningPage(1));
      highlightSurahInDom(sNum);
      audioEl.play().catch(() => {});
    }
  };

  const playSurahFromPage = (targetSurahNum) => {
    const sNum = Number(targetSurahNum);
    if (!sNum) return;
    const audioEl = document.getElementById('quran-audio-player');
    const currentPage = getActiveListeningPage(1);
    const activeSNum = Number(ui.activePlayingAyah?.surahNum || ui.activePlayingSurah || 0);
    if (audioEl && !audioEl.paused && activeSNum === sNum) {
      audioEl.pause();
      return;
    }
    const pageAyahs = ui.mushaf ? getPageAyahs(ui.mushaf, currentPage) : [];
    const firstOnPage = pageAyahs.find(([s]) => Number(s) === sNum);
    const ayahNum = firstOnPage ? Number(firstOnPage[1]) : 1;
    const key = `${sNum}:${ayahNum}`;

    if (ui.syncedAyahPlayMode && ui.audioReciter !== 'local') {
      playSyncedAyah({ surahNum: sNum, ayahNum, page: currentPage, key }, { autoplay: true });
      return;
    }

    if (audioEl) {
      const src = getSurahAudioSource(sNum, ui.audioReciter, ui.localAudioMap);
      audioEl.dataset.surahNum = String(sNum);
      audioEl.dataset.ayahNum = String(ayahNum);
      audioEl.dataset.pageNum = String(currentPage);
      if (src?.url && audioEl.src !== src.url) {
        audioEl.src = src.url;
        audioEl.dataset.fallbackSrc = src.fallbackUrl || '';
        audioEl.load();
      }
      const srcLabel = document.getElementById('audio-source-label');
      if (srcLabel && src) srcLabel.textContent = `${src.isLocal ? '📁 Local Offline:' : '🌐 Stream:'} ${src.label}`;
      ui.pendingSeekAyah = ayahNum > 1 ? { surahNum: sNum, ayahNum } : null;
      ui.isAudioPlaying = true;
      highlightAyahInDom({ surahNum: sNum, ayahNum, page: currentPage, key });
      audioEl.play().catch(() => {
        ui.isAudioPlaying = false;
        updateInlinePlayButtonUi();
      });
    }
  };

  const bindMushafPageHostEvents = (scopeRoot = document) => {
    scopeRoot.querySelectorAll('[data-mushaf-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = Math.max(1, Math.min(604, Number(btn.dataset.mushafNav) || 1));
        const surface = btn.dataset.navSurface || '';
        ui.activePlayingAyah = null;
        ui.activePlayingSurah = null;
        ui.isAudioPlaying = false;
        if (surface === 'modal' && ui.modal?.type === 'sessionMushaf') {
          ui.modal.page = p;
        } else if (surface === 'student' || (ui.role === 'student' && !surface)) {
          ui.studentMushafPage = p;
          ui.studentSubTab = 'mushaf';
          ui.studentAudioSurah = getSurahForPage(p);
        } else if (surface === 'logger' || (ui.role === 'teacher' && ui.showLoggerMushaf && !surface)) {
          ui.logger.startPage = p;
          if (ui.logger.endPage < p) ui.logger.endPage = p;
        } else {
          ui.mushafPage = p;
        }
        render();
      });
    });

    scopeRoot.querySelectorAll('[data-mark-ayah]').forEach((el) => {
      el.addEventListener('click', async () => {
        const key = el.dataset.markAyah;
        const pageNum = Number(el.dataset.pageNum) || null;
        const brush = ui.activeMistakeBrush;
        const prev = ui.markedAyahs[key];
        if (prev) {
          ui.logger.mistakes[prev] = Math.max(0, (ui.logger.mistakes[prev] || 0) - 1);
        }
        if (brush === 'clear' || prev === brush) {
          delete ui.markedAyahs[key];
          if (brush === 'clear') {
            const targetSid = ui.logger.studentId || ui.selectedStudentId;
            if (targetSid && canEditStudentProgress(state, ui.authUser, targetSid)) {
              const removed =
                clearStudentMushafMistake(state, targetSid, pageNum, key) ||
                clearStudentMushafMistake(state, targetSid, null, key);
              if (removed) {
                await saveState(state);
                showToast(t(ui.lang, 'mistakeClearedToast'));
              }
            }
          }
        } else {
          ui.markedAyahs[key] = brush;
          ui.logger.mistakes[brush] = (ui.logger.mistakes[brush] || 0) + 1;
          showToast(t(ui.lang, 'mushafMarkedToast', {
            type: t(ui.lang, `mistakes.${brush}`),
            surah: getSurahName(el.dataset.surahNum),
            ayah: el.dataset.ayahNum,
          }));
        }
        render();
      });
    });

    scopeRoot.querySelectorAll('[data-play-ayah]').forEach((el) => {
      el.addEventListener('click', () => {
        const sNum = Number(el.dataset.surahNum);
        const aNum = Number(el.dataset.ayahNum);
        const pNum = Number(el.dataset.pageNum) || getActiveListeningPage(1);
        const key = el.dataset.playAyah;
        const audioEl = document.getElementById('quran-audio-player');

        if ((!ui.syncedAyahPlayMode || ui.audioReciter === 'local') && audioEl) {
          const loadedSurah = Number(audioEl.dataset.surahNum) || 0;
          if (loadedSurah === sNum) {
            if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
              audioEl.currentTime = estimateProgressForAyah(ui.mushaf, sNum, aNum) * audioEl.duration;
            } else {
              ui.pendingSeekAyah = { surahNum: sNum, ayahNum: aNum };
            }
            ui.isAudioPlaying = true;
            highlightAyahInDom({ surahNum: sNum, ayahNum: aNum, page: pNum, key });
            audioEl.play().catch(() => {
              ui.isAudioPlaying = false;
              updateInlinePlayButtonUi();
            });
          } else {
            playSurahFromPage(sNum);
            ui.pendingSeekAyah = { surahNum: sNum, ayahNum: aNum };
            highlightAyahInDom({ surahNum: sNum, ayahNum: aNum, page: pNum, key });
          }
          return;
        }

        playSyncedAyah({ surahNum: sNum, ayahNum: aNum, page: pNum, key }, { autoplay: true });
      });
    });

    scopeRoot.querySelectorAll('[data-play-surah-inline]').forEach((btn) => {
      btn.addEventListener('click', () => playSurahFromPage(btn.dataset.playSurahInline));
    });

    scopeRoot.querySelectorAll('[data-step-ayah]').forEach((btn) => {
      btn.addEventListener('click', () => stepSyncedAyah(Number(btn.dataset.stepAyah) || 1));
    });

    scopeRoot.querySelector('#mushaf-inline-play-btn')?.addEventListener('click', handleAudioToggleOrStart);
  };

  window.__bindMushafHostEvents = bindMushafPageHostEvents;
  bindMushafPageHostEvents(document);

  document.querySelectorAll('[data-open-mushaf-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.mushafPage = Number(btn.dataset.openMushafPage) || 1;
      ui.modalJuzNum = null;
      ui.modal = null;
      ui.activePlayingAyah = null;
      ui.activePlayingSurah = null;
      ui.isAudioPlaying = false;
      ui.role = 'mushaf';
      render();
    });
  });

  document.getElementById('open-logger-last-page-btn')?.addEventListener('click', (e) => {
    const p = Math.max(1, Math.min(604, Number(e.currentTarget.dataset.openLoggerPage) || 1));
    ui.showLoggerMushaf = true;
    ui.logger.startPage = p;
    if (ui.logger.endPage < p) ui.logger.endPage = p;
    render();
  });

  document.querySelectorAll('[data-open-session-mushaf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sess = (state.sessions || []).find((s) => s.id === btn.dataset.openSessionMushaf);
      if (!sess) return;
      ui.modal = { type: 'sessionMushaf', sessionId: sess.id, page: Number(sess.startPage) || 1 };
      render();
    });
  });

  document.querySelectorAll('[data-clear-student-mistake]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const studentId = btn.dataset.clearStudentMistake;
      if (!canEditStudentProgress(state, ui.authUser, studentId)) {
        showToast(t(ui.lang, 'differentCircleBlockedToast'));
        return;
      }
      clearStudentMushafMistake(state, studentId, btn.dataset.page, btn.dataset.ayahKey);
      await saveState(state);
      showToast(t(ui.lang, 'mistakeClearedToast'));
      render();
    });
  });

  document.getElementById('mushaf-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    ui.mushafSearch = document.getElementById('mushaf-search-input')?.value || '';
    ui.mushafResults = searchQuranAyahs(ui.mushaf, ui.mushafSearch, 30);
    render();
  });

  document.querySelectorAll('[data-mushaf-click-mode]').forEach((btn) => {
    btn.addEventListener('click', () => { ui.mushafClickMode = btn.dataset.mushafClickMode; render(); });
  });
  document.querySelectorAll('[data-logger-click-mode]').forEach((btn) => {
    btn.addEventListener('click', () => { ui.loggerMushafClickMode = btn.dataset.loggerClickMode; render(); });
  });

  document.querySelectorAll('[data-brush]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.activeMistakeBrush = btn.dataset.brush;
      if (ui.role === 'teacher') ui.loggerMushafClickMode = 'mark';
      else if (ui.role === 'mushaf') ui.mushafClickMode = 'mark';
      render();
    });
  });

  document.querySelectorAll('[data-clear-page-mistakes]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const studentId = btn.dataset.clearPageMistakes;
      const pageNum = btn.dataset.page;
      if (!studentId || !pageNum) return;
      if (!canEditStudentProgress(state, ui.authUser, studentId)) {
        showToast(t(ui.lang, 'differentCircleBlockedToast'));
        return;
      }
      const st = state.students.find((x) => x.id === studentId);
      const pKey = String(pageNum);
      if (st?.mushafMistakes?.[pKey]) {
        delete st.mushafMistakes[pKey];
        await saveState(state);
        showToast(t(ui.lang, 'pageMistakesClearedToast'));
        render();
      }
    });
  });

  document.getElementById('clear-marked-ayahs-btn')?.addEventListener('click', () => {
    ui.markedAyahs = {};
    ui.logger.mistakes = { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 };
    render();
  });

  document.getElementById('toggle-logger-mushaf-btn')?.addEventListener('click', () => {
    ui.showLoggerMushaf = !ui.showLoggerMushaf;
    render();
  });

  document.getElementById('upload-quran-btn')?.addEventListener('click', () => document.getElementById('quran-file-input')?.click());
  document.getElementById('quran-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await verifyAndParseUploadedQuran(await file.arrayBuffer());
      ui.shaStatus = { sha256: res.sha256, matched: res.matchesExpected };
      if (res.loaded && res.mushaf) {
        setCustomMushafData(res.mushaf);
        ui.mushaf = res.mushaf;
        showToast(res.matchesExpected ? t(ui.lang, 'mushafShaMatched') : t(ui.lang, 'mushafShaMismatch', { hash: res.sha256.slice(0, 16) + '…' }));
      } else {
        showToast(t(ui.lang, 'mushafInvalidFile'));
      }
      render();
    } catch {
      showToast(t(ui.lang, 'mushafInvalidFile'));
    } finally {
      e.target.value = '';
    }
  });

  // Quran Audio Player, Synchronized Surah+Ayah Mode & Local Folder Linking
  document.querySelectorAll('[data-audio-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.audioMode;
      const wasPlaying = ui.isAudioPlaying;
      ui.syncedAyahPlayMode = mode === 'ayah';
      if (ui.syncedAyahPlayMode) {
        const page = getActiveListeningPage(1);
        const target = (ui.activePlayingAyah && Number(ui.activePlayingAyah.page) === page)
          ? ui.activePlayingAyah
          : resolveDefaultAyahForContext(page, ui.activePlayingSurah);
        if (target) {
          ui.activePlayingAyah = target;
          ui.activePlayingSurah = target.surahNum;
          ui.pendingAyahAudioPlay = { ...target, autoplay: wasPlaying };
        }
      } else {
        ui.autoPlayNextAudio = wasPlaying;
      }
      render();
    });
  });

  document.getElementById('audio-auto-page-turn')?.addEventListener('change', (e) => {
    ui.autoPageTurn = e.target.checked;
  });

  const audioEl = document.getElementById('quran-audio-player');
  if (audioEl) {
    try { audioEl.playbackRate = Number(ui.audioSpeed) || 1; } catch {}
    audioEl.addEventListener('error', () => {
      const fb = audioEl.dataset.fallbackSrc;
      if (fb && audioEl.src !== fb) {
        audioEl.dataset.fallbackSrc = '';
        audioEl.src = fb;
        audioEl.load();
      }
    });
    audioEl.addEventListener('loadedmetadata', () => {
      const surahNum = Number(audioEl.dataset.surahNum) || 0;
      if (ui.pendingSeekAyah && ui.pendingSeekAyah.surahNum === surahNum && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        audioEl.currentTime = estimateProgressForAyah(ui.mushaf, surahNum, ui.pendingSeekAyah.ayahNum) * audioEl.duration;
        ui.pendingSeekAyah = null;
      }
    });
    const onPlayStart = () => {
      ui.isAudioPlaying = true;
      const isAyahSync = ui.syncedAyahPlayMode && ui.audioReciter !== 'local';
      if (isAyahSync) {
        const sNum = Number(audioEl.dataset.surahNum) || getSurahForPage(getActiveListeningPage(1));
        const aNum = Number(audioEl.dataset.ayahNum) || 1;
        const pNum = Number(audioEl.dataset.pageNum) || getActiveListeningPage(1);
        const target = (ui.activePlayingAyah && Number(ui.activePlayingAyah.page) === pNum)
          ? ui.activePlayingAyah
          : { surahNum: sNum, ayahNum: aNum, page: pNum, key: `${sNum}:${aNum}` };
        highlightAyahInDom(target);
        preloadNextAyah(target);
      } else if (ui.mushaf) {
        const surahNum = Number(audioEl.dataset.surahNum) || getSurahForPage(getActiveListeningPage(1));
        const activePage = getActiveListeningPage(1);
        const pageAyahs = getPageAyahs(ui.mushaf, activePage);
        if (!pageAyahs.some(([s]) => Number(s) === surahNum) && ui.autoPageTurn) {
          updateMushafPageHostInPlace(getSurah(surahNum).startPage);
        }
        highlightSurahInDom(surahNum);
        if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          const est = estimateAyahAtProgress(ui.mushaf, surahNum, audioEl.currentTime / audioEl.duration);
          if (est) {
            if (ui.autoPageTurn && est.page !== getActiveListeningPage(1)) updateMushafPageHostInPlace(est.page);
            highlightAyahInDom(est);
          }
        } else {
          const curPageAyahs = getPageAyahs(ui.mushaf, getActiveListeningPage(1));
          const firstMatch = curPageAyahs.find(([s]) => Number(s) === surahNum) || curPageAyahs[0];
          if (firstMatch) {
            const pNow = getActiveListeningPage(1);
            highlightAyahInDom({ surahNum: Number(firstMatch[0]), ayahNum: Number(firstMatch[1]), page: pNow, key: `${firstMatch[0]}:${firstMatch[1]}` });
          }
        }
      }
      updateInlinePlayButtonUi();
    };
    audioEl.addEventListener('play', onPlayStart);
    audioEl.addEventListener('playing', onPlayStart);
    audioEl.addEventListener('pause', () => {
      if (!audioEl.ended) {
        ui.isAudioPlaying = false;
        updateInlinePlayButtonUi();
      }
    });
    audioEl.addEventListener('ended', () => {
      if (ui.syncedAyahPlayMode && ui.audioReciter !== 'local') {
        if (ui.audioLoop) {
          audioEl.currentTime = 0;
          audioEl.play().catch(() => {});
        } else {
          stepSyncedAyah(1);
        }
      } else {
        ui.isAudioPlaying = false;
        updateInlinePlayButtonUi();
      }
    });
    audioEl.addEventListener('timeupdate', () => {
      if ((ui.syncedAyahPlayMode && ui.audioReciter !== 'local') || !ui.mushaf) return;
      const surahNum = Number(audioEl.dataset.surahNum) || getSurahForPage(getActiveListeningPage(1));
      if (ui.activePlayingSurah !== surahNum) highlightSurahInDom(surahNum);
      if (!audioEl.duration || audioEl.duration <= 0) return;
      const ratio = audioEl.currentTime / audioEl.duration;
      const est = estimateAyahAtProgress(ui.mushaf, surahNum, ratio);
      if (est) {
        if (ui.autoPageTurn && est.page !== getActiveListeningPage(1)) {
          updateMushafPageHostInPlace(est.page);
        }
        const domActive = document.querySelector(`.ayah-span.ayah-playing[data-ayah-key="${est.key}"]`);
        if (est.key !== ui.activePlayingAyah?.key || !domActive) {
          highlightAyahInDom(est);
        }
      }
    });
    if (ui.pendingAyahAudioPlay) {
      const pending = ui.pendingAyahAudioPlay;
      ui.pendingAyahAudioPlay = null;
      ui.isAudioPlaying = Boolean(pending.autoplay);
      highlightAyahInDom(pending);
      preloadNextAyah(pending);
      if (pending.autoplay) {
        audioEl.play().catch(() => {
          ui.isAudioPlaying = false;
          updateInlinePlayButtonUi();
        });
      }
    } else if (ui.autoPlayNextAudio) {
      ui.autoPlayNextAudio = false;
      audioEl.play().catch(() => {});
    }
  }
  const handleAudioPick = (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const res = mapAudioFilesToSurahs(files, SURAHS, ui.localAudioMap);
    if (res.matchedCount > 0) {
      ui.localAudioMap = res.map;
      ui.localAudioFolderName = res.folderName;
      ui.audioReciter = 'local';
      showToast(t(ui.lang, 'audioLinkedToast', { matched: res.matchedCount, total: res.totalFiles }));
    } else {
      showToast(t(ui.lang, 'audioNoMatchToast'));
    }
    e.target.value = '';
    render();
  };
  document.getElementById('link-audio-folder-btn')?.addEventListener('click', () => document.getElementById('audio-folder-input')?.click());
  document.getElementById('link-audio-files-btn')?.addEventListener('click', () => document.getElementById('audio-files-input')?.click());
  document.getElementById('audio-folder-input')?.addEventListener('change', handleAudioPick);
  document.getElementById('audio-files-input')?.addEventListener('change', handleAudioPick);
  document.getElementById('audio-surah-select')?.addEventListener('change', (e) => {
    const s = getSurah(e.target.value);
    ui.studentAudioSurah = s.num;
    ui.studentMushafPage = s.startPage;
    ui.activePlayingAyah = null;
    ui.activePlayingSurah = s.num;
    ui.isAudioPlaying = false;
    ui.autoPlayNextAudio = true;
    render();
  });
  document.getElementById('audio-reciter-select')?.addEventListener('change', (e) => { ui.audioReciter = e.target.value; render(); });
  document.getElementById('audio-speed-select')?.addEventListener('change', (e) => {
    ui.audioSpeed = Number(e.target.value) || 1;
    const a = document.getElementById('quran-audio-player');
    if (a) a.playbackRate = ui.audioSpeed;
  });
  document.getElementById('audio-loop-checkbox')?.addEventListener('change', (e) => {
    ui.audioLoop = e.target.checked;
    const a = document.getElementById('quran-audio-player');
    if (a && (!ui.syncedAyahPlayMode || ui.audioReciter === 'local')) a.loop = ui.audioLoop;
  });
  document.querySelectorAll('[data-play-student-surah]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = getSurah(btn.dataset.playStudentSurah);
      ui.studentAudioSurah = s.num;
      ui.studentMushafPage = s.startPage;
      ui.modalJuzNum = null;
      ui.activePlayingAyah = null;
      ui.activePlayingSurah = s.num;
      ui.isAudioPlaying = false;
      ui.autoPlayNextAudio = true;
      render();
    });
  });
  document.querySelectorAll('[data-audio-surah]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = getSurah(btn.dataset.audioSurah);
      ui.activePlayingAyah = null;
      ui.activePlayingSurah = s.num;
      ui.isAudioPlaying = false;
      if (ui.role === 'student') {
        ui.studentAudioSurah = s.num;
        ui.studentMushafPage = s.startPage;
        ui.autoPlayNextAudio = true;
      } else if (ui.role === 'teacher' && ui.showLoggerMushaf) {
        ui.logger.surahNum = s.num;
        ui.logger.startPage = s.startPage;
        ui.logger.endPage = Math.min(s.endPage, s.startPage + 1);
        ui.logger.pagesRecited = Math.max(0.5, ui.logger.endPage - ui.logger.startPage + 1);
      } else {
        ui.mushafPage = s.startPage;
      }
      render();
    });
  });

  // Teacher Filters, Sub-Sections, Subgroup Assignment, Subgroup Move & Attendance
  document.getElementById('teacher-circle-filter')?.addEventListener('change', (e) => { ui.teacherCircleFilter = e.target.value; ui.teacherStageFilter = 'all'; render(); });
  document.getElementById('teacher-stage-filter')?.addEventListener('change', (e) => { ui.teacherStageFilter = e.target.value; render(); });
  document.querySelectorAll('[data-teacher-stage-btn]').forEach((btn) => {
    btn.addEventListener('click', () => { ui.teacherStageFilter = btn.dataset.teacherStageBtn; render(); });
  });
  document.getElementById('back-to-my-circle-btn')?.addEventListener('click', () => {
    const own = state.circles.filter((c) => isTeacherInCircle(c, ui.authUser?.id));
    ui.teacherCircleFilter = own[0]?.id || 'all';
    ui.teacherStageFilter = 'all';
    render();
  });

  // Same-circle subgroup teacher assignment (any teacher in same circle or supervisor)
  document.querySelectorAll('[data-assign-subgroup-circle]').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      const res = assignSubgroupTeacher(state, sel.dataset.assignSubgroupCircle, sel.dataset.assignSubgroupStage, e.target.value, ui.authUser);
      if (!res.ok) { showToast(t(ui.lang, 'differentCircleBlockedToast')); render(); return; }
      await saveState(state);
      showToast(t(ui.lang, 'assignSubgroupTeacherToast'));
      render();
    });
  });

  // Same-circle move student between subgroups (primary / intermediate / secondary_uni)
  document.querySelectorAll('[data-move-subgroup-student]').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      const res = moveStudentSubgroup(state, sel.dataset.moveSubgroupStudent, e.target.value, ui.authUser);
      if (!res.ok) { showToast(t(ui.lang, 'differentCircleBlockedToast')); render(); return; }
      await saveState(state);
      showToast(t(ui.lang, 'studentMovedSubgroupToast'));
      render();
    });
  });

  // Teacher Add Student / Add Exam / Send Request buttons
  document.getElementById('teacher-add-student-btn')?.addEventListener('click', () => {
    const defCircle = ui.teacherCircleFilter && ui.teacherCircleFilter !== 'all' ? ui.teacherCircleFilter : getScope().ownCircles?.[0]?.id;
    ui.modal = { type: 'student', mode: 'add', defaultCircleId: defCircle };
    render();
  });
  const openExamModal = () => { ui.modal = { type: 'exam', studentId: ui.logger.studentId }; render(); };
  document.getElementById('open-add-exam-btn')?.addEventListener('click', openExamModal);
  document.getElementById('open-add-exam-btn-2')?.addEventListener('click', openExamModal);
  const openRequestModal = () => { ui.modal = { type: 'request' }; render(); };
  document.getElementById('open-send-request-btn')?.addEventListener('click', openRequestModal);
  document.getElementById('open-send-request-btn-2')?.addEventListener('click', openRequestModal);

  const attCycle = ['present', 'late', 'excused', 'absent'];
  document.querySelectorAll('[data-att-student]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const studentId = btn.dataset.attStudent, today = todayIso();
      if (!canEditStudentProgress(state, ui.authUser, studentId)) {
        showToast(t(ui.lang, 'differentCircleBlockedToast'));
        return;
      }
      const existing = state.attendance.find((a) => a.studentId === studentId && a.date === today);
      const next = attCycle[(attCycle.indexOf(existing ? existing.status : 'present') + 1) % attCycle.length];
      const syncStatus = isOffline() ? 'queued' : 'synced';
      if (existing) { existing.status = next; existing.syncStatus = syncStatus; if (syncStatus === 'queued') enqueueOfflineAction(state, 'ATTENDANCE', existing); }
      else { const rec = { id: `att_${studentId}_${Date.now()}`, studentId, date: today, status: next, syncStatus }; state.attendance.unshift(rec); if (syncStatus === 'queued') enqueueOfflineAction(state, 'ATTENDANCE', rec); }
      await saveState(state); render();
    });
  });

  document.getElementById('mark-all-present-btn')?.addEventListener('click', async () => {
    const scoped = getScope(), today = todayIso(), syncStatus = isOffline() ? 'queued' : 'synced';
    const editableStudents = scoped.students.filter((st) => canEditStudentProgress(state, ui.authUser, st.id));
    for (const st of editableStudents) {
      const existing = state.attendance.find((a) => a.studentId === st.id && a.date === today);
      if (existing) { existing.status = 'present'; existing.syncStatus = syncStatus; }
      else { const rec = { id: `att_${st.id}_${Date.now()}`, studentId: st.id, date: today, status: 'present', syncStatus }; state.attendance.unshift(rec); if (syncStatus === 'queued') enqueueOfflineAction(state, 'ATTENDANCE', rec); }
    }
    await saveState(state); showToast(t(ui.lang, 'attendanceSavedToast')); render();
  });

  // Teacher Mode Switcher: Simple vs Advanced
  document.querySelectorAll('[data-teacher-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.teacherMode === 'advanced' ? 'advanced' : 'simple';
      ui.teacherMode = mode;
      try {
        localStorage.setItem(`${APP_CONFIG.projectId}_teacher_mode`, mode);
      } catch {
        // ignore storage quota errors
      }
      render();
    });
  });

  // Simple Mode: Toggle per-student "Where Reached?" (Latest Hifz & Review) panel
  document.querySelectorAll('[data-simple-progress-student]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const studentId = btn.dataset.simpleProgressStudent;
      ui.simpleForm.progressStudentId = ui.simpleForm.progressStudentId === studentId ? '' : studentId;
      render();
    });
  });

  // Simple Mode: Open/Close per-student quick Hifz & Review drawer
  document.querySelectorAll('[data-simple-open-student]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const studentId = btn.dataset.simpleOpenStudent;
      if (ui.simpleForm.openStudentId === studentId) {
        ui.simpleForm.openStudentId = '';
        render();
        return;
      }
      const st = state.students.find((x) => x.id === studentId);
      if (!st) return;
      if (!canEditStudentProgress(state, ui.authUser, st.id)) {
        showToast(t(ui.lang, 'differentCircleBlockedToast'));
        return;
      }
      const lastHifz = state.sessions
        .filter((s) => s.studentId === st.id && s.type === 'hifz')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
      const defaultJuz = Math.max(1, Math.min(30, Number(lastHifz?.juz || st.currentJuz || 30)));
      const juzSurahs = getSurahsInJuz(defaultJuz);
      const preferredSurah = Number(lastHifz?.surahNum || st.lastRecitationSurah || 0);
      const defaultSurah = juzSurahs.some((s) => s.num === preferredSurah)
        ? preferredSurah
        : (juzSurahs[0]?.num || 78);
      const defaultSurahObj = getSurah(defaultSurah);
      const defaultMaxAyah = defaultSurahObj.ayahCount || 1;

      ui.simpleForm = {
        ...ui.simpleForm,
        openStudentId: st.id,
        hifzJuz: defaultJuz,
        hifzSurah: defaultSurah,
        hifzStartAyah: 1,
        hifzEndAyah: defaultMaxAyah,
        hifzResult: 'itqan',
        reviewJuz: 0,
        reviewSurah: 0,
        reviewStartAyah: 1,
        reviewEndAyah: 1,
        reviewResult: 'itqan',
      };
      render();
    });
  });

  document.getElementById('simple-hifz-juz')?.addEventListener('change', (e) => {
    const jNum = Math.max(1, Math.min(30, Number(e.target.value) || 30));
    const list = getSurahsInJuz(jNum);
    const firstS = list[0] || getSurah(1);
    ui.simpleForm.hifzJuz = jNum;
    ui.simpleForm.hifzSurah = firstS.num;
    ui.simpleForm.hifzStartAyah = 1;
    ui.simpleForm.hifzEndAyah = firstS.ayahCount || 1;
    render();
  });

  document.getElementById('simple-hifz-surah')?.addEventListener('change', (e) => {
    const s = getSurah(Number(e.target.value) || ui.simpleForm.hifzSurah);
    ui.simpleForm.hifzSurah = s.num;
    ui.simpleForm.hifzStartAyah = 1;
    ui.simpleForm.hifzEndAyah = s.ayahCount || 1;
    render();
  });

  document.getElementById('simple-hifz-start-ayah')?.addEventListener('change', (e) => {
    const maxA = getSurah(ui.simpleForm.hifzSurah).ayahCount || 1;
    const a1 = Math.max(1, Math.min(maxA, Number(e.target.value) || 1));
    ui.simpleForm.hifzStartAyah = a1;
    ui.simpleForm.hifzEndAyah = Math.max(a1, Math.min(maxA, Number(ui.simpleForm.hifzEndAyah) || maxA));
    render();
  });

  document.getElementById('simple-hifz-end-ayah')?.addEventListener('change', (e) => {
    const maxA = getSurah(ui.simpleForm.hifzSurah).ayahCount || 1;
    const a1 = Math.max(1, Math.min(maxA, Number(ui.simpleForm.hifzStartAyah) || 1));
    ui.simpleForm.hifzEndAyah = Math.max(a1, Math.min(maxA, Number(e.target.value) || maxA));
  });

  document.getElementById('simple-review-juz')?.addEventListener('change', (e) => {
    const jNum = Math.max(0, Math.min(30, Number(e.target.value) || 0));
    ui.simpleForm.reviewJuz = jNum;
    if (jNum > 0) {
      const list = getSurahsInJuz(jNum);
      const firstS = list[0];
      ui.simpleForm.reviewSurah = firstS?.num || 0;
      ui.simpleForm.reviewStartAyah = 1;
      ui.simpleForm.reviewEndAyah = firstS?.ayahCount || 1;
      ui.simpleForm.reviewResult = 'itqan';
    } else {
      ui.simpleForm.reviewSurah = 0;
      ui.simpleForm.reviewStartAyah = 1;
      ui.simpleForm.reviewEndAyah = 1;
    }
    render();
  });

  document.getElementById('simple-review-surah')?.addEventListener('change', (e) => {
    const s = getSurah(Number(e.target.value) || ui.simpleForm.reviewSurah);
    ui.simpleForm.reviewSurah = s.num;
    ui.simpleForm.reviewStartAyah = 1;
    ui.simpleForm.reviewEndAyah = s.ayahCount || 1;
    render();
  });

  document.getElementById('simple-review-start-ayah')?.addEventListener('change', (e) => {
    const maxA = getSurah(ui.simpleForm.reviewSurah).ayahCount || 1;
    const a1 = Math.max(1, Math.min(maxA, Number(e.target.value) || 1));
    ui.simpleForm.reviewStartAyah = a1;
    ui.simpleForm.reviewEndAyah = Math.max(a1, Math.min(maxA, Number(ui.simpleForm.reviewEndAyah) || maxA));
    render();
  });

  document.getElementById('simple-review-end-ayah')?.addEventListener('change', (e) => {
    const maxA = getSurah(ui.simpleForm.reviewSurah).ayahCount || 1;
    const a1 = Math.max(1, Math.min(maxA, Number(ui.simpleForm.reviewStartAyah) || 1));
    ui.simpleForm.reviewEndAyah = Math.max(a1, Math.min(maxA, Number(e.target.value) || maxA));
  });

  // Mutually exclusive Checkboxes: Itqan vs Repeat
  document.querySelectorAll('[data-simple-result-target]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const target = cb.dataset.simpleResultTarget;
      const val = cb.dataset.simpleResultVal === 'repeat' ? 'repeat' : 'itqan';
      const nextVal = cb.checked ? val : (val === 'itqan' ? 'repeat' : 'itqan');
      if (target === 'review') {
        ui.simpleForm.reviewResult = nextVal;
      } else {
        ui.simpleForm.hifzResult = nextVal;
      }
      render();
    });
  });

  document.getElementById('simple-recite-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const targetStudentId = form.dataset.studentId || ui.simpleForm.openStudentId;
    if (!targetStudentId) return;
    if (!canEditStudentProgress(state, ui.authUser, targetStudentId)) {
      showToast(t(ui.lang, 'differentCircleBlockedToast'));
      return;
    }
    const targetSt = state.students.find((x) => x.id === targetStudentId);
    if (!targetSt) return;

    const offline = isOffline();
    const sessionDate = todayIso();
    const hifzJuzVal = Math.max(1, Math.min(30, Number(document.getElementById('simple-hifz-juz')?.value ?? ui.simpleForm.hifzJuz) || 30));
    const hifzSurahNum = Number(document.getElementById('simple-hifz-surah')?.value ?? ui.simpleForm.hifzSurah) || 78;
    const hifzSurah = getSurah(hifzSurahNum);
    const hifzMaxA = hifzSurah.ayahCount || 1;
    const hifzStartA = Math.max(1, Math.min(hifzMaxA, Number(document.getElementById('simple-hifz-start-ayah')?.value ?? ui.simpleForm.hifzStartAyah) || 1));
    const hifzEndA = Math.max(hifzStartA, Math.min(hifzMaxA, Number(document.getElementById('simple-hifz-end-ayah')?.value ?? ui.simpleForm.hifzEndAyah) || hifzMaxA));
    const hifzSynced = getPageRangeForSurahAyahs(hifzSurah.num, hifzStartA, hifzEndA);
    const hifzResultVal = ui.simpleForm.hifzResult === 'repeat' ? 'repeat' : 'itqan';

    const targetCircle = getCircle(targetSt.circleId);
    const subTeacher = targetCircle ? getSubgroupTeacher(targetCircle, targetSt.stage || 'primary') : null;
    const isSub = ui.authUser?.role === 'teacher' && subTeacher && subTeacher.id !== ui.authUser.id;
    const recorderName = ui.lang === 'ar' ? ui.authUser?.nameAr || '' : ui.authUser?.nameEn || '';

    const hifzSession = {
      id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      studentId: targetStudentId,
      date: sessionDate,
      type: 'hifz',
      surahNum: hifzSurah.num,
      startAyah: hifzStartA,
      endAyah: hifzEndA,
      startPage: hifzSynced.startPage,
      endPage: hifzSynced.endPage,
      pagesRecited: hifzSynced.pagesRecited,
      juz: hifzJuzVal,
      simpleResult: hifzResultVal,
      mistakes: { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 },
      markedAyahs: {},
      ayahErrors: [],
      notes: '',
      recordedById: ui.authUser?.id || '',
      recordedByName: recorderName,
      isSubstitute: Boolean(isSub),
      syncStatus: offline ? 'queued' : 'synced',
    };
    state.sessions.unshift(hifzSession);
    if (offline) enqueueOfflineAction(state, 'ADD_SESSION', hifzSession);
    targetSt.lastRecitationSurah = hifzSurah.num;
    targetSt.lastRecitationPage = hifzSynced.endPage;

    const reviewJuzVal = Math.max(0, Math.min(30, Number(document.getElementById('simple-review-juz')?.value ?? ui.simpleForm.reviewJuz) || 0));
    const reviewSurahNum = reviewJuzVal > 0 ? Number(document.getElementById('simple-review-surah')?.value ?? ui.simpleForm.reviewSurah) || 0 : 0;
    const hasReview = reviewJuzVal > 0 && reviewSurahNum > 0;
    if (hasReview) {
      const revSurah = getSurah(reviewSurahNum);
      const revMaxA = revSurah.ayahCount || 1;
      const revStartA = Math.max(1, Math.min(revMaxA, Number(document.getElementById('simple-review-start-ayah')?.value ?? ui.simpleForm.reviewStartAyah) || 1));
      const revEndA = Math.max(revStartA, Math.min(revMaxA, Number(document.getElementById('simple-review-end-ayah')?.value ?? ui.simpleForm.reviewEndAyah) || revMaxA));
      const revSynced = getPageRangeForSurahAyahs(revSurah.num, revStartA, revEndA);
      const revResultVal = ui.simpleForm.reviewResult === 'repeat' ? 'repeat' : 'itqan';
      const revSession = {
        id: `sess_${Date.now() + 1}_${Math.random().toString(36).slice(2, 6)}`,
        studentId: targetStudentId,
        date: sessionDate,
        type: 'murajaah_near',
        surahNum: revSurah.num,
        startAyah: revStartA,
        endAyah: revEndA,
        startPage: revSynced.startPage,
        endPage: revSynced.endPage,
        pagesRecited: revSynced.pagesRecited,
        juz: reviewJuzVal,
        simpleResult: revResultVal,
        mistakes: { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 },
        markedAyahs: {},
        ayahErrors: [],
        notes: '',
        recordedById: ui.authUser?.id || '',
        recordedByName: recorderName,
        isSubstitute: Boolean(isSub),
        syncStatus: offline ? 'queued' : 'synced',
      };
      state.sessions.unshift(revSession);
      if (offline) enqueueOfflineAction(state, 'ADD_SESSION', revSession);
    }

    await saveState(state);
    ui.simpleForm.openStudentId = '';
    showToast(
      t(ui.lang, 'simpleSavedToast', {
        review: hasReview ? t(ui.lang, 'simpleSavedWithReview') : '',
        student: getStudentName(targetSt),
      })
    );
    render();
  });

  // 1-Click Follow-Up Button (Teacher Roster & Supervisor Table)
  document.querySelectorAll('[data-followup-student]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const studentId = btn.dataset.followupStudent;
      const st = state.students.find((x) => x.id === studentId);
      if (!st) return;
      if (!canEditStudentProgress(state, ui.authUser, st.id)) {
        showToast(t(ui.lang, 'differentCircleBlockedToast'));
        return;
      }
      ui.modal = null;
      ui.role = 'teacher';
      ui.teacherMode = 'advanced';
      ui.teacherSubTab = 'logger';
      if (ui.authUser?.role === 'supervisor') {
        ui.teacherCircleFilter = st.circleId;
      } else if (ui.authUser?.role === 'teacher' && ui.teacherCircleFilter !== 'all') {
        ui.teacherCircleFilter = st.circleId;
      }
      ui.teacherStageFilter = 'all';
      selectStudentForLogger(st.id, true);
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Recitation Logger
  document.getElementById('log-student')?.addEventListener('change', (e) => {
    selectStudentForLogger(e.target.value, true);
    render();
  });
  document.getElementById('log-type')?.addEventListener('change', (e) => { ui.logger.type = e.target.value; render(); });
  document.getElementById('log-surah')?.addEventListener('change', (e) => {
    const s = getSurah(e.target.value);
    const maxAyah = s.ayahCount || 1;
    ui.logger.surahNum = s.num;
    ui.logger.startAyah = 1;
    ui.logger.endAyah = maxAyah;
    const synced = getPageRangeForSurahAyahs(s.num, 1, maxAyah);
    ui.logger.startPage = synced.startPage;
    ui.logger.endPage = synced.endPage;
    ui.logger.pagesRecited = synced.pagesRecited;
    render();
  });

  const handleAyahSelectChange = () => {
    const s = getSurah(ui.logger.surahNum);
    const maxAyah = s.ayahCount || 1;
    const rawStart = Number(document.getElementById('log-start-ayah')?.value);
    const rawEnd = Number(document.getElementById('log-end-ayah')?.value);
    const a1 = Math.max(1, Math.min(maxAyah, rawStart || 1));
    const a2 = Math.max(a1, Math.min(maxAyah, rawEnd || maxAyah));
    ui.logger.startAyah = a1;
    ui.logger.endAyah = a2;
    const synced = getPageRangeForSurahAyahs(s.num, a1, a2);
    ui.logger.startPage = synced.startPage;
    ui.logger.endPage = synced.endPage;
    ui.logger.pagesRecited = synced.pagesRecited;
    render();
  };

  document.getElementById('log-start-ayah')?.addEventListener('change', handleAyahSelectChange);
  document.getElementById('log-end-ayah')?.addEventListener('change', handleAyahSelectChange);

  document.getElementById('log-start-page')?.addEventListener('input', (e) => {
    const val = Math.max(1, Math.min(604, Number(e.target.value) || 1));
    ui.logger.startPage = val; if (ui.logger.endPage < val) ui.logger.endPage = val;
    const ayahRange = getAyahRangeForSurahPages(ui.logger.surahNum, ui.logger.startPage, ui.logger.endPage);
    ui.logger.startAyah = ayahRange.startAyah;
    ui.logger.endAyah = ayahRange.endAyah;
    ui.logger.pagesRecited = Math.max(0.5, ui.logger.endPage - ui.logger.startPage + 1); render();
  });
  document.getElementById('log-end-page')?.addEventListener('input', (e) => {
    const val = Math.max(ui.logger.startPage, Math.min(604, Number(e.target.value) || ui.logger.startPage));
    ui.logger.endPage = val;
    const ayahRange = getAyahRangeForSurahPages(ui.logger.surahNum, ui.logger.startPage, ui.logger.endPage);
    ui.logger.startAyah = ayahRange.startAyah;
    ui.logger.endAyah = ayahRange.endAyah;
    ui.logger.pagesRecited = Math.max(0.5, ui.logger.endPage - ui.logger.startPage + 1); render();
  });
  document.getElementById('log-pages')?.addEventListener('change', (e) => {
    const v = Math.max(0.25, Math.min(25, Math.round((Number(e.target.value) || 0.25) * 4) / 4));
    ui.logger.pagesRecited = v;
    render();
  });
  document.querySelectorAll('[data-pages-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.dataset.pagesDelta) || 0;
      const cur = Math.round((Number(ui.logger.pagesRecited) || 1) * 4) / 4;
      const next = Math.max(0.25, Math.min(25, Math.round((cur + delta) * 4) / 4));
      ui.logger.pagesRecited = next;
      render();
    });
  });
  document.getElementById('log-notes')?.addEventListener('input', (e) => { ui.logger.notes = e.target.value; });
  document.getElementById('log-complete-juz')?.addEventListener('change', (e) => { ui.logger.markJuzComplete = e.target.checked; });
  document.querySelectorAll('[data-mistake]').forEach((btn) => btn.addEventListener('click', () => { const key = btn.dataset.mistake; ui.logger.mistakes[key] = Math.max(0, (ui.logger.mistakes[key] || 0) + Number(btn.dataset.delta)); render(); }));

  document.getElementById('recitation-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const offline = isOffline();
    const targetStudentId = document.getElementById('log-student')?.value || ui.logger.studentId;
    if (!targetStudentId) return;
    if (!canEditStudentProgress(state, ui.authUser, targetStudentId)) {
      showToast(t(ui.lang, 'differentCircleBlockedToast'));
      return;
    }
    const typeVal = document.getElementById('log-type')?.value || ui.logger.type;
    const surahVal = Number(document.getElementById('log-surah')?.value ?? ui.logger.surahNum) || 1;
    const surahObj = getSurah(surahVal);
    const maxAyahVal = surahObj.ayahCount || 1;
    const startAyahVal = Math.max(1, Math.min(maxAyahVal, Number(document.getElementById('log-start-ayah')?.value ?? ui.logger.startAyah) || 1));
    const endAyahVal = Math.max(startAyahVal, Math.min(maxAyahVal, Number(document.getElementById('log-end-ayah')?.value ?? ui.logger.endAyah) || startAyahVal));
    const startPageVal = Math.max(1, Math.min(604, Number(document.getElementById('log-start-page')?.value ?? ui.logger.startPage) || 1));
    const endPageVal = Math.max(startPageVal, Math.min(604, Number(document.getElementById('log-end-page')?.value ?? ui.logger.endPage) || startPageVal));
    const pagesVal = Math.max(0.25, Number(document.getElementById('log-pages')?.value ?? ui.logger.pagesRecited) || 0.25);
    const notesVal = String(document.getElementById('log-notes')?.value ?? ui.logger.notes ?? '').trim();
    const markJuzComplete = Boolean(document.getElementById('log-complete-juz')?.checked ?? ui.logger.markJuzComplete);

    const targetSt = state.students.find((x) => x.id === targetStudentId);
    const targetCircle = targetSt ? getCircle(targetSt.circleId) : null;
    const subTeacher = targetCircle && targetSt ? getSubgroupTeacher(targetCircle, targetSt.stage || 'primary') : null;
    const isSub = ui.authUser?.role === 'teacher' && subTeacher && subTeacher.id !== ui.authUser.id;
    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const sessionDate = todayIso();

    const ayahPages = {};
    if (ui.mushaf && ui.markedAyahs && Object.keys(ui.markedAyahs).length > 0) {
      const markedKeys = new Set(Object.keys(ui.markedAyahs));
      for (let pg = startPageVal; pg <= endPageVal; pg++) {
        getPageAyahs(ui.mushaf, pg).forEach(([sN, aN]) => {
          const k = `${sN}:${aN}`;
          if (markedKeys.has(k)) ayahPages[k] = pg;
        });
      }
      if (Object.keys(ayahPages).length < markedKeys.size && ui.mushaf.pages) {
        Object.entries(ui.mushaf.pages).forEach(([pgStr, rows]) => {
          (rows || []).forEach(([sN, aN]) => {
            const k = `${sN}:${aN}`;
            if (markedKeys.has(k) && !ayahPages[k]) ayahPages[k] = Number(pgStr);
          });
        });
      }
    }

    const ayahErrors = recordStudentMushafMistakes(state, targetStudentId, {
      surahNum: surahVal,
      page: endPageVal,
      startPage: startPageVal,
      endPage: endPageVal,
      date: sessionDate,
      sessionId,
      markedAyahs: ui.markedAyahs || {},
      ayahPages,
    });

    const newSession = {
      id: sessionId,
      studentId: targetStudentId,
      date: sessionDate,
      type: typeVal,
      surahNum: surahVal,
      startAyah: startAyahVal,
      endAyah: endAyahVal,
      startPage: startPageVal,
      endPage: endPageVal,
      pagesRecited: pagesVal,
      juz: pageToJuz(startPageVal),
      mistakes: { ...ui.logger.mistakes },
      markedAyahs: { ...(ui.markedAyahs || {}) },
      ayahErrors,
      notes: notesVal,
      recordedById: ui.authUser?.id || '',
      recordedByName: ui.lang === 'ar' ? ui.authUser?.nameAr || '' : ui.authUser?.nameEn || '',
      isSubstitute: Boolean(isSub),
      syncStatus: offline ? 'queued' : 'synced',
    };
    state.sessions.unshift(newSession);
    if (offline) enqueueOfflineAction(state, 'ADD_SESSION', newSession);

    let completedJuzNum = null;
    if (markJuzComplete && targetSt) {
      completedJuzNum = Number(targetSt.currentJuz) || pageToJuz(startPageVal);
      targetSt.completedJuz = Array.from(new Set([...(targetSt.completedJuz || []), completedJuzNum])).sort((a, b) => a - b);
      const candidates = [];
      for (let j = completedJuzNum - 1; j >= 1; j--) candidates.push(j);
      for (let j = completedJuzNum + 1; j <= 30; j++) candidates.push(j);
      const nextJuz = candidates.find((j) => !targetSt.completedJuz.includes(j));
      if (nextJuz) {
        targetSt.currentJuz = nextJuz;
        targetSt.currentJuzBasePages = 0;
      }
    }

    await saveState(state);
    ui.logger.mistakes = { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 };
    ui.logger.notes = '';
    ui.logger.markJuzComplete = false;
    ui.markedAyahs = {};
    showToast(
      completedJuzNum
        ? t(ui.lang, 'juzCompletedToast', { juz: completedJuzNum })
        : t(ui.lang, offline ? 'savedOfflineToast' : 'savedOnlineToast')
    );
    render();
  });

  document.querySelectorAll('[data-delete-session]').forEach((btn) => btn.addEventListener('click', async () => {
    const id = btn.dataset.deleteSession;
    const sess = state.sessions.find((s) => s.id === id);
    if (sess && !canEditStudentProgress(state, ui.authUser, sess.studentId)) {
      showToast(t(ui.lang, 'differentCircleBlockedToast'));
      return;
    }
    state.sessions = state.sessions.filter((s) => s.id !== id);
    state.syncQueue = (state.syncQueue || []).filter((q) => q.payloadId !== id);
    await saveState(state); render();
  }));

  document.querySelectorAll('[data-delete-exam]').forEach((btn) => btn.addEventListener('click', async () => {
    const res = deleteExam(state, btn.dataset.deleteExam, ui.authUser);
    if (!res.ok) { showToast(t(ui.lang, 'differentCircleBlockedToast')); return; }
    await saveState(state); render();
  }));

  // Supervisor Controls, Regions, 3-Level Users, Requests, Excel & Archive
  document.querySelectorAll('[data-sup-region]').forEach((btn) => {
    btn.addEventListener('click', () => { ui.supervisorRegionFilter = btn.dataset.supRegion; ui.supervisorCircleFilter = 'all'; render(); });
  });
  document.getElementById('sup-search')?.addEventListener('input', (e) => { ui.supervisorSearch = e.target.value; render(); const el = document.getElementById('sup-search'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });
  document.getElementById('sup-circle-filter')?.addEventListener('change', (e) => { ui.supervisorCircleFilter = e.target.value; render(); });
  document.getElementById('sup-stage-filter')?.addEventListener('change', (e) => { ui.supervisorStageFilter = e.target.value; render(); });
  document.querySelectorAll('[data-sup-filter]').forEach((btn) => btn.addEventListener('click', () => { ui.supervisorFilter = btn.dataset.supFilter; render(); }));

  document.querySelectorAll('[data-resolve-request]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const decision = btn.dataset.decision;
      const res = resolveSupervisorRequest(state, btn.dataset.resolveRequest, decision, '', ui.authUser);
      if (!res.ok) return;
      await saveState(state);
      showToast(t(ui.lang, decision === 'approved' ? 'requestApprovedToast' : 'requestRejectedToast'));
      render();
    });
  });

  document.getElementById('export-excel-btn')?.addEventListener('click', exportFullExcel);
  document.getElementById('export-backup-json-btn')?.addEventListener('click', exportFullBackupJson);
  document.getElementById('export-csv-btn')?.addEventListener('click', exportSupervisorCsv);
  document.getElementById('download-template-btn')?.addEventListener('click', () => {
    const sheets = buildTemplateSheets(ui.lang);
    const bytes = buildWorkbookXlsx(sheets);
    triggerDownload(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `itqan-import-template-${ui.lang}.xlsx`, { bytes, sheets });
  });
  document.getElementById('import-excel-btn')?.addEventListener('click', () => document.getElementById('excel-file-input')?.click());
  document.getElementById('paste-import-btn')?.addEventListener('click', () => { ui.modal = { type: 'pasteImport' }; render(); });
  document.getElementById('excel-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const parsed = await parseImportFile(file.name, await file.arrayBuffer());
      const st = importWorkbookToState(state, parsed);
      await saveState(state);
      showToast(t(ui.lang, 'importFullSummaryToast', {
        teachers: st.teachersAdded + st.teachersUpdated,
        circles: st.circlesAdded + st.circlesUpdated,
        students: st.studentsAdded + st.studentsUpdated,
        sessions: st.sessionsAdded,
        attendance: st.attendanceAdded,
      }));
      render();
    } catch { showToast(t(ui.lang, 'importErrorToast')); } finally { e.target.value = ''; }
  });

  document.querySelectorAll('[data-copy-export-sheet]').forEach((btn) => btn.addEventListener('click', async () => {
    const sh = ui.modal?.sheets?.[Number(btn.dataset.copyExportSheet)];
    if (!sh) return;
    const tsv = rowsToTsv(sh.rows);
    try { await navigator.clipboard.writeText(tsv); } catch {
      const ta = document.createElement('textarea'); ta.value = tsv; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    }
    showToast(t(ui.lang, 'copiedSheetToast'));
  }));

  document.getElementById('copy-export-raw-btn')?.addEventListener('click', async () => {
    const txt = ui.modal?.rawText || '';
    if (!txt) return;
    try { await navigator.clipboard.writeText(txt); } catch {
      const el = document.getElementById('export-raw-text'); if (el) { el.select(); document.execCommand('copy'); }
    }
    showToast(t(ui.lang, 'linkCopied'));
  });

  document.getElementById('paste-import-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = document.getElementById('paste-import-textarea')?.value || '';
    if (!text.trim()) return;
    try {
      const buf = new TextEncoder().encode(text).buffer;
      const parsed = await parseImportFile('pasted.txt', buf);
      const st = importWorkbookToState(state, parsed);
      await saveState(state);
      ui.modal = null;
      showToast(t(ui.lang, 'importFullSummaryToast', {
        teachers: st.teachersAdded + st.teachersUpdated,
        circles: st.circlesAdded + st.circlesUpdated,
        students: st.studentsAdded + st.studentsUpdated,
        sessions: st.sessionsAdded,
        attendance: st.attendanceAdded,
      }));
      render();
    } catch { showToast(t(ui.lang, 'importErrorToast')); }
  });

  document.getElementById('export-archive-excel-btn')?.addEventListener('click', exportArchiveExcel);
  document.getElementById('export-archive-json-btn')?.addEventListener('click', exportArchiveJson);
  document.getElementById('reset-demo-btn')?.addEventListener('click', () => { ui.modal = { type: 'confirmDelete', entity: 'reset' }; render(); });

  const openAddUserModal = () => { ui.addUserLevel = isTopSupervisor(ui.authUser) ? 2 : 3; ui.modal = { type: 'addUser' }; render(); };
  document.getElementById('open-add-user-btn')?.addEventListener('click', openAddUserModal);
  document.getElementById('open-add-user-btn-2')?.addEventListener('click', openAddUserModal);
  document.getElementById('open-add-student-btn')?.addEventListener('click', () => { ui.modal = { type: 'student', mode: 'add' }; render(); });
  document.getElementById('open-add-circle-btn')?.addEventListener('click', () => { ui.modal = { type: 'circle', mode: 'add' }; render(); });
  document.getElementById('open-add-circle-btn-2')?.addEventListener('click', () => { ui.modal = { type: 'circle', mode: 'add' }; render(); });
  document.getElementById('open-add-teacher-btn')?.addEventListener('click', () => { ui.modal = { type: 'teacher', mode: 'add' }; render(); });
  document.getElementById('open-send-center-report-btn')?.addEventListener('click', () => { ui.modal = { type: 'sendReport', studentId: '', recipientType: 'user' }; render(); });

  document.querySelectorAll('[data-edit-supervisor]').forEach((btn) => btn.addEventListener('click', () => {
    const sp = (state.supervisors || []).find((x) => x.id === btn.dataset.editSupervisor);
    if (sp && (Number(sp.level) === 0 || sp.isSuperior) && !isSuperiorUser(ui.authUser)) {
      showToast(t(ui.lang, 'devAccessDeniedToast'));
      return;
    }
    ui.modal = { type: 'editSupervisor', id: btn.dataset.editSupervisor };
    render();
  }));
  document.querySelectorAll('[data-del-supervisor]').forEach((btn) => btn.addEventListener('click', () => {
    const sp = (state.supervisors || []).find((x) => x.id === btn.dataset.delSupervisor);
    if (!sp) return;
    if (Number(sp.level) === 0 || sp.isSuperior) {
      showToast(t(ui.lang, 'devAccessDeniedToast'));
      return;
    }
    ui.modal = { type: 'confirmDelete', entity: 'supervisor', id: sp.id, name: ui.lang === 'ar' ? sp.nameAr : sp.nameEn };
    render();
  }));
  document.querySelectorAll('[data-move-circle-student]').forEach((btn) => btn.addEventListener('click', () => { ui.modal = { type: 'moveCircle', studentId: btn.dataset.moveCircleStudent }; render(); }));
  document.querySelectorAll('[data-send-report-student]').forEach((btn) => btn.addEventListener('click', () => { ui.modal = { type: 'sendReport', studentId: btn.dataset.sendReportStudent, recipientType: 'parent' }; render(); }));
  document.querySelectorAll('[data-send-report-user]').forEach((btn) => btn.addEventListener('click', () => { ui.modal = { type: 'sendReport', studentId: '', recipientType: 'user', recipientUserId: btn.dataset.sendReportUser }; render(); }));

  document.querySelectorAll('[data-edit-student]').forEach((btn) => btn.addEventListener('click', () => { ui.modal = { type: 'student', mode: 'edit', id: btn.dataset.editStudent }; render(); }));
  document.querySelectorAll('[data-del-student]').forEach((btn) => btn.addEventListener('click', () => { const st = state.students.find((s) => s.id === btn.dataset.delStudent); if (st) { ui.modal = { type: 'confirmDelete', entity: 'student', id: st.id, name: getStudentName(st) }; render(); } }));
  document.querySelectorAll('[data-edit-circle]').forEach((btn) => btn.addEventListener('click', () => { ui.modal = { type: 'circle', mode: 'edit', id: btn.dataset.editCircle }; render(); }));
  document.querySelectorAll('[data-del-circle]').forEach((btn) => btn.addEventListener('click', () => { const c = state.circles.find((x) => x.id === btn.dataset.delCircle); if (c) { ui.modal = { type: 'confirmDelete', entity: 'circle', id: c.id, name: getCircleName(c) }; render(); } }));
  document.querySelectorAll('[data-edit-teacher]').forEach((btn) => btn.addEventListener('click', () => { ui.modal = { type: 'teacher', mode: 'edit', id: btn.dataset.editTeacher }; render(); }));
  document.querySelectorAll('[data-del-teacher]').forEach((btn) => btn.addEventListener('click', () => { const tr = state.teachers.find((x) => x.id === btn.dataset.delTeacher); if (tr) { ui.modal = { type: 'confirmDelete', entity: 'teacher', id: tr.id, name: ui.lang === 'ar' ? tr.nameAr : tr.nameEn }; render(); } }));

  document.querySelectorAll('[data-review-archive]').forEach((btn) => btn.addEventListener('click', () => { ui.modal = { type: 'reviewArchive', id: btn.dataset.reviewArchive }; render(); }));
  document.querySelectorAll('[data-restore-archive]').forEach((btn) => btn.addEventListener('click', async () => { restoreArchivedStudent(state, btn.dataset.restoreArchive); await saveState(state); ui.modal = null; showToast(t(ui.lang, 'studentRestoredToast')); render(); }));
  document.querySelectorAll('[data-purge-archive]').forEach((btn) => btn.addEventListener('click', () => { const arch = (state.archivedStudents || []).find((a) => a.archiveId === btn.dataset.purgeArchive); if (arch) { ui.modal = { type: 'confirmDelete', entity: 'purgeArchive', id: arch.archiveId, name: ui.lang === 'ar' ? arch.student.nameAr : arch.student.nameEn }; render(); } }));

  document.querySelectorAll('[data-goto-student]').forEach((btn) => btn.addEventListener('click', () => {
    ui.modal = null;
    ui.selectedStudentId = btn.dataset.gotoStudent;
    ui.studentMushafPage = 0;
    ui.studentAudioSurah = null;
    ui.syncedAyahPlayMode = false;
    ui.activePlayingAyah = null;
    ui.studentSubTab = 'map';
    ui.role = 'student';
    render();
  }));
  document.querySelectorAll('[data-goto-parent]').forEach((btn) => btn.addEventListener('click', () => { ui.modal = null; ui.parentStudentId = btn.dataset.gotoParent; ui.role = 'parent'; render(); }));

  // Student & Parent
  document.getElementById('student-view-select')?.addEventListener('change', (e) => {
    ui.selectedStudentId = e.target.value;
    ui.studentMushafPage = 0;
    ui.studentAudioSurah = null;
    ui.syncedAyahPlayMode = false;
    ui.activePlayingAyah = null;
    render();
  });
  document.querySelectorAll('[data-open-juz]').forEach((btn) => btn.addEventListener('click', () => { ui.modalJuzNum = Number(btn.dataset.openJuz); render(); }));
  document.getElementById('parent-student-select')?.addEventListener('change', (e) => { ui.parentStudentId = e.target.value; render(); });
  document.getElementById('copy-parent-link-btn')?.addEventListener('click', async () => {
    const input = document.getElementById('share-url-input'), url = input ? input.value : getParentShareUrl(ui.parentStudentId)?.url;
    if (!url) return;
    try { await navigator.clipboard.writeText(url); } catch { if (input) { input.select(); document.execCommand('copy'); } }
    showToast(t(ui.lang, 'linkCopied'));
  });
  document.getElementById('preview-readonly-btn')?.addEventListener('click', () => {
    const share = getParentShareUrl(ui.parentStudentId); if (!share) return;
    window.location.hash = `parent=${share.token}`; ui.sharedParentSnapshot = share.snapshot; render();
  });

  // Modals
  const closeModal = () => { ui.modalJuzNum = null; ui.modal = null; render(); };
  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('close-modal-btn-2')?.addEventListener('click', closeModal);
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => { if (e.target.id === 'modal-backdrop') closeModal(); });

  // 3-Level Add User Modal
  document.getElementById('u-level')?.addEventListener('change', (e) => {
    ui.addUserLevel = Number(e.target.value) || 2;
    render();
  });
  document.getElementById('entity-add-user-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const level = isTopSupervisor(ui.authUser) ? Number(document.getElementById('u-level')?.value || 2) : 3;
    const nameAr = document.getElementById('u-ar')?.value.trim() || '';
    const nameEn = document.getElementById('u-en')?.value.trim() || nameAr;
    const username = document.getElementById('u-user')?.value.trim() || '';
    const password = document.getElementById('u-pass')?.value.trim() || (level === 3 ? '123' : '777');
    const email = document.getElementById('u-email')?.value.trim() || '';
    const whatsapp = document.getElementById('u-whatsapp')?.value.trim() || '';
    if (!nameAr || !username) return;
    if (level === 3) {
      const specialty = document.getElementById('u-spec')?.value.trim() || '';
      addTeacher(state, { nameAr, nameEn, specialty, username, password, email, whatsapp });
    } else {
      const regions = level === 1
        ? [...ALL_REGION_IDS]
        : Array.from(document.querySelectorAll('input[name="u-region"]:checked')).map((el) => el.value);
      addSupervisor(state, { level, nameAr, nameEn, username, password, regions: regions.length ? regions : ['center'], email, whatsapp });
    }
    await saveState(state); ui.modal = null; showToast(t(ui.lang, 'savedChangesToast')); render();
  });

  // Edit Supervisor Modal
  document.getElementById('entity-supervisor-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const level = Number(document.getElementById('sup-level')?.value || 1);
    const regions = level === 1
      ? [...ALL_REGION_IDS]
      : Array.from(document.querySelectorAll('input[name="sup-region"]:checked')).map((el) => el.value);
    const updated = updateSupervisor(state, ui.modal.id, {
      level,
      regions: regions.length ? regions : ['center'],
      nameAr: document.getElementById('sup-ar').value.trim(),
      nameEn: document.getElementById('sup-en').value.trim(),
      username: document.getElementById('sup-user').value.trim(),
      password: document.getElementById('sup-pass').value.trim(),
      email: document.getElementById('sup-email').value.trim(),
      whatsapp: document.getElementById('sup-whatsapp').value.trim(),
    }, ui.authUser);
    if (!updated) { ui.modal = null; showToast(t(ui.lang, 'devAccessDeniedToast')); render(); return; }
    refreshCurrentAuthUserFromState();
    await saveState(state); ui.modal = null; showToast(t(ui.lang, 'savedChangesToast')); render();
  });

  // Add Exam Modal
  document.getElementById('entity-exam-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = addExam(
      state,
      {
        studentId: document.getElementById('ex-student')?.value,
        title: document.getElementById('ex-title')?.value,
        type: document.getElementById('ex-type')?.value,
        juz: Number(document.getElementById('ex-juz')?.value) || 30,
        score: Number(document.getElementById('ex-score')?.value) || 0,
        maxScore: 100,
        notes: document.getElementById('ex-notes')?.value || '',
      },
      ui.authUser
    );
    if (!res.ok) { showToast(t(ui.lang, 'differentCircleBlockedToast')); return; }
    await saveState(state); ui.modal = null; showToast(t(ui.lang, 'examSavedToast')); render();
  });

  // Move Student Between Circles Modal (Level 1 & Level 2 Supervisors)
  document.getElementById('entity-move-circle-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const targetCircleId = document.getElementById('mc-target')?.value;
    const res = moveStudentCircle(state, ui.modal.studentId, targetCircleId, ui.authUser);
    if (!res.ok) { showToast(t(ui.lang, 'differentCircleBlockedToast')); return; }
    await saveState(state); ui.modal = null; showToast(t(ui.lang, 'studentMovedCircleToast')); render();
  });

  // Send Request to Supervisor Modal (Level 3 Teachers)
  document.getElementById('entity-request-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ownCircle = state.circles.find((c) => isTeacherInCircle(c, ui.authUser?.id));
    createSupervisorRequest(
      state,
      {
        type: document.getElementById('rq-type')?.value,
        circleId: ownCircle?.id || '',
        studentId: document.getElementById('rq-student')?.value || '',
        targetCircleId: document.getElementById('rq-target-circle')?.value || '',
        message: document.getElementById('rq-msg')?.value || '',
      },
      ui.authUser
    );
    await saveState(state); ui.modal = null; showToast(t(ui.lang, 'requestSentToast')); render();
  });

  // Send Report Modal (WhatsApp / Email / Copy)
  if (ui.modal?.type === 'sendReport') {
    const refreshReportLinks = () => {
      const wa = document.getElementById('rep-whatsapp')?.value || '';
      const em = document.getElementById('rep-email')?.value || '';
      const body = document.getElementById('rep-body')?.value || '';
      ui.modal.whatsapp = wa;
      ui.modal.email = em;
      ui.modal.reportText = body;
      const st = ui.modal.studentId ? state.students.find((s) => s.id === ui.modal.studentId) : null;
      const subj = st
        ? (ui.lang === 'ar' ? `تقرير متابعة الطالب: ${st.nameAr}` : `Student Progress Report: ${st.nameEn}`)
        : (ui.lang === 'ar' ? 'تقرير ملخص الحلقات — منصة إتقان' : 'Halaqah Summary Report — Itqan');
      const waEl = document.getElementById('rep-whatsapp-link');
      const emEl = document.getElementById('rep-email-link');
      if (waEl) waEl.href = buildWhatsAppUrl(wa, body);
      if (emEl) emEl.href = buildMailtoUrl(em, subj, body);
    };
    document.querySelectorAll('[data-report-rec-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.modal.recipientType = btn.dataset.reportRecType;
        delete ui.modal.email;
        delete ui.modal.whatsapp;
        render();
      });
    });
    document.getElementById('rep-user-select')?.addEventListener('change', (e) => {
      ui.modal.recipientUserId = e.target.value;
      delete ui.modal.email;
      delete ui.modal.whatsapp;
      render();
    });
    document.getElementById('rep-whatsapp')?.addEventListener('input', refreshReportLinks);
    document.getElementById('rep-email')?.addEventListener('input', refreshReportLinks);
    document.getElementById('rep-body')?.addEventListener('input', refreshReportLinks);
    document.getElementById('rep-copy-btn')?.addEventListener('click', async () => {
      const body = document.getElementById('rep-body')?.value || '';
      try { await navigator.clipboard.writeText(body); } catch {
        const el = document.getElementById('rep-body'); if (el) { el.select(); document.execCommand('copy'); }
      }
      showToast(t(ui.lang, 'reportCopiedToast'));
    });
  }

  document.getElementById('entity-student-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      nameAr: document.getElementById('st-ar').value.trim(),
      nameEn: document.getElementById('st-en').value.trim(),
      username: document.getElementById('st-user').value.trim(),
      password: document.getElementById('st-pass').value.trim(),
      email: document.getElementById('st-email')?.value.trim() || '',
      whatsapp: document.getElementById('st-whatsapp')?.value.trim() || '',
      parentEmail: document.getElementById('st-p-email')?.value.trim() || '',
      parentWhatsapp: document.getElementById('st-p-whatsapp')?.value.trim() || '',
      circleId: document.getElementById('st-circle').value,
      stage: document.getElementById('st-stage').value,
      currentJuz: Number(document.getElementById('st-juz').value),
    };
    if (!payload.nameAr || !payload.nameEn) return;
    if (ui.modal?.mode === 'edit') updateStudent(state, ui.modal.id, payload);
    else { const created = addStudent(state, payload); ui.selectedStudentId = created.id; }
    await saveState(state); ui.modal = null; showToast(t(ui.lang, 'savedChangesToast')); render();
  });

  document.getElementById('entity-circle-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      nameAr: document.getElementById('c-ar').value.trim(),
      nameEn: document.getElementById('c-en').value.trim(),
      region: document.getElementById('c-region')?.value || 'center',
      teacherId: document.getElementById('c-teacher').value,
    };
    if (!payload.nameAr || !payload.nameEn) return;
    if (ui.modal?.mode === 'edit') updateCircle(state, ui.modal.id, payload); else addCircle(state, payload);
    await saveState(state); ui.modal = null; showToast(t(ui.lang, 'savedChangesToast')); render();
  });

  document.getElementById('entity-teacher-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      nameAr: document.getElementById('tr-ar').value.trim(),
      nameEn: document.getElementById('tr-en').value.trim(),
      username: document.getElementById('tr-user').value.trim(),
      password: document.getElementById('tr-pass').value.trim(),
      email: document.getElementById('tr-email')?.value.trim() || '',
      whatsapp: document.getElementById('tr-whatsapp')?.value.trim() || '',
      specialty: document.getElementById('tr-spec').value.trim(),
    };
    if (!payload.nameAr || !payload.nameEn) return;
    if (ui.modal?.mode === 'edit') updateTeacher(state, ui.modal.id, payload); else addTeacher(state, payload);
    await saveState(state); ui.modal = null; showToast(t(ui.lang, 'savedChangesToast')); render();
  });

  document.getElementById('confirm-delete-btn')?.addEventListener('click', async () => {
    const m = ui.modal; if (!m) return;
    if (m.entity === 'supervisor') {
      const res = deleteSupervisor(state, m.id, ui.authUser);
      if (!res.ok) {
        ui.modal = null;
        const msg = (res.reason === 'cannot_delete_superior' || res.reason === 'unauthorized')
          ? t(ui.lang, 'devAccessDeniedToast')
          : t(ui.lang, 'cannotDeleteLastTopSup');
        showToast(msg);
        render();
        return;
      }
      await saveState(state); showToast(t(ui.lang, 'supervisorDeletedToast'));
    } else if (m.entity === 'student') {
      const st = state.students.find((s) => s.id === m.id);
      const reason = document.getElementById('archive-reason-input')?.value?.trim() || '';
      const analytics = st ? calcStudentAnalytics(st, state.sessions, state.attendance) : null;
      deleteStudent(state, m.id, { reason, summary: analytics ? { overallMasteryScore: analytics.overallMasteryScore, completedJuzCount: analytics.completedJuzCount, points: analytics.points, sessionsCount: analytics.sessionsCount } : null });
      await saveState(state); showToast(t(ui.lang, 'studentDeletedToast'));
    } else if (m.entity === 'circle') {
      const res = deleteCircle(state, m.id);
      if (!res.ok) { ui.modal = null; showToast(t(ui.lang, 'cannotDeleteLastCircle')); render(); return; }
      await saveState(state); showToast(res.reassignedCount > 0 ? t(ui.lang, 'circleDeletedReassignedToast', { count: res.reassignedCount }) : t(ui.lang, 'circleDeletedToast'));
    } else if (m.entity === 'teacher') {
      deleteTeacher(state, m.id); await saveState(state); showToast(t(ui.lang, 'teacherDeletedToast'));
    } else if (m.entity === 'purgeArchive') {
      permanentlyDeleteArchivedStudent(state, m.id); await saveState(state); showToast(t(ui.lang, 'archivePurgedToast'));
    } else if (m.entity === 'reset') {
      state = createSeedState(); await saveState(state); showToast(t(ui.lang, 'resetDemoToast'));
    }
    ui.modal = null; render();
  });
  document.getElementById('open-cloud-sync-btn')?.addEventListener('click', () => {
    if (!isSuperiorUser(ui.authUser)) { showToast(t(ui.lang, 'devAccessDeniedToast')); return; }
    ui.modal = { type: 'cloudSync' };
    render();
  });
  const openBackupModal = async () => {
    if (!isSuperiorUser(ui.authUser)) { showToast(t(ui.lang, 'devAccessDeniedToast')); return; }
    try { ui.storageStatus = await requestPersistentStorage(); } catch {}
    try { ui.backupModalSnapshots = await listDailySnapshots(); } catch { ui.backupModalSnapshots = []; }
    ui.modal = { type: 'dbBackup' };
    render();
  };
  document.getElementById('open-db-backup-btn')?.addEventListener('click', openBackupModal);
  document.getElementById('sup-open-db-backup-btn')?.addEventListener('click', openBackupModal);
  document.getElementById('banner-open-backup-modal-btn')?.addEventListener('click', openBackupModal);
  document.getElementById('banner-send-backup-now-btn')?.addEventListener('click', () => performDailyBackupSend(state, { silent: false }));
  document.getElementById('banner-dismiss-backup-btn')?.addEventListener('click', () => {
    ui.eodBannerDismissedDate = todayIso();
    render();
  });

  // Admin Users Control Page & Category Color Customizer bindings
  document.querySelectorAll('[data-admin-cat-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.adminCatFilter = btn.dataset.adminCatFilter || 'all';
      render();
    });
  });
  const adminSearchEl = document.getElementById('admin-user-search-input');
  if (adminSearchEl) {
    adminSearchEl.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      ui.adminUserSearch = e.target.value;
      render();
      const restored = document.getElementById('admin-user-search-input');
      if (restored) {
        restored.focus();
        try { restored.setSelectionRange(pos, pos); } catch {}
      }
    });
  }
  document.getElementById('admin-category-colors-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isAdminUser(ui.authUser)) return;
    for (const catId of USER_CATEGORY_ORDER) {
      const color = document.getElementById(`cat-color-${catId}`)?.value;
      const bgColor = document.getElementById(`cat-bg-${catId}`)?.value;
      const labelAr = document.getElementById(`cat-ar-${catId}`)?.value;
      const labelEn = document.getElementById(`cat-en-${catId}`)?.value;
      updateUserCategory(state, catId, { color, bgColor, labelAr, labelEn });
    }
    await saveState(state);
    showToast(t(ui.lang, 'catColorsSavedToast'));
    render();
  });
  document.getElementById('reset-category-colors-btn')?.addEventListener('click', async () => {
    if (!isAdminUser(ui.authUser)) return;
    resetUserCategories(state);
    await saveState(state);
    showToast(t(ui.lang, 'catColorsResetToast'));
    render();
  });
  document.querySelectorAll('[data-open-user-perms]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isAdminUser(ui.authUser)) return;
      const [entityType, id] = String(btn.dataset.openUserPerms || '').split(':');
      if (!entityType || !id) return;
      ui.modal = { type: 'userPermissions', entityType, id };
      render();
    });
  });
  document.querySelectorAll('[data-toggle-user-active]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!isAdminUser(ui.authUser)) return;
      const [entityType, id] = String(btn.dataset.toggleUserActive || '').split(':');
      const nextActive = btn.dataset.nextActive === 'true';
      const res = updateUserPermissionsAndRole(state, ui.authUser, { entityType, id, active: nextActive });
      if (!res.ok) {
        showToast(res.reason || 'Error');
        return;
      }
      await saveState(state);
      showToast(t(ui.lang, 'permissionsUpdatedToast'));
      render();
    });
  });
  document.getElementById('perm-target-level')?.addEventListener('change', (e) => {
    const lvl = Number(e.target.value);
    const regWrap = document.getElementById('perm-regions-wrap');
    const cirWrap = document.getElementById('perm-circle-wrap');
    if (regWrap) regWrap.style.display = lvl === 2 ? '' : 'none';
    if (cirWrap) cirWrap.style.display = lvl === 3 || lvl === 4 ? '' : 'none';
  });
  document.getElementById('user-permissions-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isAdminUser(ui.authUser) || ui.modal?.type !== 'userPermissions') return;
    const { entityType, id } = ui.modal;
    const targetLevelEl = document.getElementById('perm-target-level');
    const targetLevel = targetLevelEl ? Number(targetLevelEl.value) : undefined;
    const regions = Array.from(document.querySelectorAll('input[name="perm-region"]:checked')).map((el) => el.value);
    const circleId = document.getElementById('perm-circle-select')?.value || '';
    const active = document.getElementById('perm-account-active') ? Boolean(document.getElementById('perm-account-active').checked) : true;
    const permissions = {};
    for (const k of PERMISSION_KEYS) {
      const box = document.getElementById(`perm-chk-${k}`);
      if (box) permissions[k] = Boolean(box.checked);
    }
    const res = updateUserPermissionsAndRole(state, ui.authUser, {
      entityType,
      id,
      targetLevel,
      regions,
      circleId,
      active,
      permissions,
    });
    if (!res.ok) {
      showToast(res.reason === 'cannot_demote_last_top_supervisor' ? t(ui.lang, 'cannotDeleteLastTopSup') : (res.reason || 'Error'));
      return;
    }
    refreshCurrentAuthUserFromState();
    await saveState(state);
    ui.modal = null;
    showToast(t(ui.lang, 'permissionsUpdatedToast'));
    render();
  });

  // Exclusive Superior Developer Portal quick actions
  document.getElementById('dev-open-db-sync-btn')?.addEventListener('click', openBackupModal);
  document.getElementById('dev-open-cloud-sync-btn')?.addEventListener('click', () => {
    if (!isSuperiorUser(ui.authUser)) { showToast(t(ui.lang, 'devAccessDeniedToast')); return; }
    ui.modal = { type: 'cloudSync' };
    render();
  });
  document.getElementById('dev-toggle-offline-btn')?.addEventListener('click', () => {
    if (!isSuperiorUser(ui.authUser)) return;
    ui.simulatedOffline = !ui.simulatedOffline;
    render();
  });
  document.getElementById('dev-download-json-btn')?.addEventListener('click', () => {
    if (!isSuperiorUser(ui.authUser)) return;
    exportFullBackupJson();
  });

  document.getElementById('request-persist-storage-btn')?.addEventListener('click', async () => {
    ui.storageStatus = await requestPersistentStorage();
    render();
  });
  document.getElementById('link-new-db-file-btn')?.addEventListener('click', async () => {
    const res = await linkPermanentDatabaseFile(state);
    if (res.ok && res.handle) {
      ui.linkedFileHandle = res.handle;
      ui.linkedFileName = res.fileName;
      ui.linkedFileNeedsPermission = false;
      await saveDbFileHandle(res.handle, res.fileName);
      showToast(t(ui.lang, 'savedChangesToast'));
      render();
    } else if (res.reason !== 'aborted') {
      showToast(res.reason || 'Error');
    }
  });
  document.getElementById('open-linked-db-file-btn')?.addEventListener('click', async () => {
    const res = await openPermanentDatabaseFile();
    if (res.ok && res.state) {
      state = normalizeState(res.state);
      if (res.writable && res.handle) {
        ui.linkedFileHandle = res.handle;
        ui.linkedFileName = res.fileName;
        ui.linkedFileNeedsPermission = false;
        await saveDbFileHandle(res.handle, res.fileName);
      }
      await saveLocalState(state);
      showToast(t(ui.lang, 'snapshotRestoredToast'));
      render();
    } else if (res.reason !== 'aborted') {
      showToast(res.reason || 'Error');
    }
  });
  document.getElementById('regrant-file-perm-btn')?.addEventListener('click', async () => {
    if (!ui.linkedFileHandle) return;
    const res = await writeToLinkedDatabaseFile(ui.linkedFileHandle, state, { requestPermission: true });
    ui.linkedFileNeedsPermission = !res.ok;
    if (res.ok) showToast(t(ui.lang, 'savedChangesToast'));
    render();
  });
  document.getElementById('unlink-db-file-btn')?.addEventListener('click', async () => {
    await clearDbFileHandle();
    ui.linkedFileHandle = null;
    ui.linkedFileName = '';
    ui.linkedFileNeedsPermission = false;
    render();
  });
  document.getElementById('import-db-json-file-btn')?.addEventListener('click', () => document.getElementById('import-db-json-input')?.click());
  document.getElementById('import-db-json-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsedJson = JSON.parse(await file.text());
      if (!parsedJson || !Array.isArray(parsedJson.students)) {
        showToast(t(ui.lang, 'importNoMatchToast'));
        return;
      }
      importWorkbookToState(state, { kind: 'json', data: parsedJson }, { replaceAll: true });
      state = normalizeState(state);
      await saveState(state);
      ui.backupModalSnapshots = await listDailySnapshots();
      showToast(t(ui.lang, 'snapshotRestoredToast'));
      render();
    } catch {
      showToast(t(ui.lang, 'importErrorToast'));
    } finally {
      e.target.value = '';
    }
  });
  document.getElementById('download-daily-backup-now-btn')?.addEventListener('click', () => {
    downloadJsonBackupFile(state);
  });

  const readBackupSettingsFromForm = () => {
    state.backupSettings = {
      ...(state.backupSettings || {}),
      autoEodEnabled: Boolean(document.getElementById('bak-auto-eod')?.checked),
      eodTime: document.getElementById('bak-eod-time')?.value || '21:00',
      recipientEmail: document.getElementById('bak-email')?.value?.trim() || '',
      deliveryMethod: document.getElementById('bak-method')?.value || 'mailto',
      webhookUrl: document.getElementById('bak-webhook-url')?.value?.trim() || '',
      emailJsServiceId: document.getElementById('bak-emailjs-service')?.value?.trim() || '',
      emailJsTemplateId: document.getElementById('bak-emailjs-template')?.value?.trim() || '',
      emailJsPublicKey: document.getElementById('bak-emailjs-key')?.value?.trim() || '',
    };
  };
  document.getElementById('backup-settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    readBackupSettingsFromForm();
    await saveState(state);
    showToast(t(ui.lang, 'savedChangesToast'));
    render();
  });
  document.getElementById('send-daily-backup-now-btn')?.addEventListener('click', async () => {
    readBackupSettingsFromForm();
    await performDailyBackupSend(state, { silent: false });
  });

  document.getElementById('db-saved-pill')?.addEventListener('click', async () => {
    if (!isSuperiorUser(ui.authUser)) return;
    ui.backupModalSnapshots = await listDailySnapshots();
    ui.modal = { type: 'dbBackup' };
    render();
  });

  const readGithubFormCfg = () => saveGithubDbConfig({
    owner: document.getElementById('gh-db-owner')?.value?.trim() || APP_CONFIG.repoOwner,
    repo: document.getElementById('gh-db-repo')?.value?.trim() || APP_CONFIG.repoName,
    branch: document.getElementById('gh-db-branch')?.value?.trim() || 'main',
    path: document.getElementById('gh-db-path')?.value?.trim() || 'data/itqan-db.json',
    token: document.getElementById('gh-db-token')?.value?.trim() || '',
    autoPush: Boolean(document.getElementById('gh-db-auto-push')?.checked),
  });
  document.getElementById('github-db-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cfg = readGithubFormCfg();
    if (cfg.token && cfg.autoPush && !isOffline()) {
      const pullRes = await pullStateFromGithub(cfg);
      if (pullRes.ok && pullRes.found && pullRes.state && shouldApplyRemoteState(state, pullRes.state)) {
        await applyRemoteStateIfNewer(pullRes.state, { toast: true });
        ui.githubSyncStatus = 'synced';
      } else {
        const pushRes = await pushStateToGithub(cfg, state);
        if (pushRes.ok) {
          ui.githubSyncStatus = 'synced';
          ui.githubLastError = '';
          state.backupSettings.lastGithubCommitAt = pushRes.updatedAt;
          await saveLocalState(state, { preserveMeta: true });
          showToast(t(ui.lang, 'githubSyncedToast'));
        } else {
          ui.githubSyncStatus = 'error';
          ui.githubLastError = pushRes.reason || '';
          showToast(t(ui.lang, 'githubSyncErrorToast', { reason: pushRes.reason || '' }));
        }
      }
    } else {
      showToast(t(ui.lang, 'savedChangesToast'));
    }
    updateDbSavedPill('saved');
    render();
  });
  document.getElementById('github-pull-now-btn')?.addEventListener('click', async () => {
    const cfg = readGithubFormCfg();
    const res = await pullStateFromGithub(cfg);
    if (res.ok && res.found && res.state) {
      state = normalizeState({ ...res.state, syncQueue: state?.syncQueue || [] });
      await saveLocalState(state, { preserveMeta: true });
      refreshCurrentAuthUserFromState();
      ui.githubSyncStatus = 'synced';
      showToast(t(ui.lang, 'cloudRemoteUpdatedToast'));
      render();
    } else if (res.ok && !res.found) {
      showToast(t(ui.lang, 'noLogs'));
    } else {
      ui.githubSyncStatus = 'error';
      ui.githubLastError = res.reason || '';
      showToast(`${t(ui.lang, 'cloudError')}: ${res.reason || ''}`);
    }
  });
  document.getElementById('github-push-now-btn')?.addEventListener('click', async () => {
    const cfg = readGithubFormCfg();
    if (state.isDemoSeed) {
      state.isDemoSeed = false;
      state.updatedAt = new Date().toISOString();
      state.revision = (Number(state.revision) || 0) + 1;
    }
    const res = await pushStateToGithub(cfg, state);
    if (res.ok) {
      ui.githubSyncStatus = 'synced';
      ui.githubLastError = '';
      state.backupSettings.lastGithubCommitAt = res.updatedAt;
      await saveLocalState(state, { preserveMeta: true });
      showToast(t(ui.lang, 'githubSyncedToast'));
      updateDbSavedPill('saved');
      render();
    } else {
      ui.githubSyncStatus = 'error';
      ui.githubLastError = res.reason || '';
      showToast(t(ui.lang, 'githubSyncErrorToast', { reason: res.reason || '' }));
      updateDbSavedPill('saved');
    }
  });

  document.querySelectorAll('[data-restore-snapshot]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const snap = await loadDailySnapshot(btn.dataset.restoreSnapshot);
      if (snap?.state) {
        state = normalizeState(snap.state);
        await saveState(state);
        ui.backupModalSnapshots = await listDailySnapshots();
        ui.modal = null;
        showToast(t(ui.lang, 'snapshotRestoredToast'));
        render();
      }
    });
  });
  document.getElementById('copy-backup-workflow-btn')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(GITHUB_BACKUP_WORKFLOW_YAML); } catch {
      const el = document.getElementById('gh-workflow-yaml-box'); if (el) { el.select(); document.execCommand('copy'); }
    }
    showToast(t(ui.lang, 'linkCopied'));
  });

  document.getElementById('cloud-sync-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cfg = {
      url: document.getElementById('cloud-url-input')?.value?.trim() || '',
      anonKey: document.getElementById('cloud-key-input')?.value?.trim() || '',
      roomId: document.getElementById('cloud-room-input')?.value?.trim() || APP_CONFIG.defaultRoomId,
      enabled: true,
    };
    if (!cfg.url || !cfg.anonKey) return;
    saveCloudConfig(cfg);
    const res = await cloudSync.connect(cfg, state);
    if (res.ok) showToast(t(ui.lang, 'cloudConnectedToast'));
    render();
  });
  document.getElementById('cloud-disconnect-btn')?.addEventListener('click', () => {
    clearCloudConfig();
    cloudSync.stop();
    showToast(t(ui.lang, 'cloudDisconnectedToast'));
    render();
  });
  document.getElementById('cloud-push-now-btn')?.addEventListener('click', async () => {
    const res = await cloudSync.pushStateNow(state);
    if (res.ok) showToast(t(ui.lang, 'savedChangesToast'));
    render();
  });
  document.getElementById('cloud-pull-now-btn')?.addEventListener('click', async () => {
    const res = await cloudSync.pullState();
    if (res.ok) showToast(t(ui.lang, 'cloudRemoteUpdatedToast'));
    render();
  });
  document.getElementById('copy-cloud-sql-btn')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(SUPABASE_SETUP_SQL); } catch {
      const el = document.getElementById('cloud-sql-box'); if (el) { el.select(); document.execCommand('copy'); }
    }
    showToast(t(ui.lang, 'linkCopied'));
  });
  document.getElementById('copy-cloud-link-btn')?.addEventListener('click', async () => {
    const inp = document.getElementById('cloud-share-url-input');
    const url = inp?.value || '';
    if (!url) return;
    try { await navigator.clipboard.writeText(url); } catch {
      if (inp) { inp.select(); document.execCommand('copy'); }
    }
    showToast(t(ui.lang, 'linkCopied'));
  });

  // Live Voice Recitation Listener & Mistake Correction Coach bindings
  document.getElementById('open-voice-coach-logger-btn')?.addEventListener('click', () => {
    ui.showLoggerMushaf = true;
    render();
    setTimeout(() => {
      document.getElementById('voice-recite-coach')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  });

  document.getElementById('toggle-voice-listen-btn')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const pageNum = Math.max(1, Math.min(604, Number(btn.dataset.voicePage) || getActiveListeningPage(1)));
    const surface = btn.dataset.voiceSurface || 'mushaf';
    if (ui.voiceCoach.isListening) {
      speechListener.stop();
      ui.voiceCoach.isListening = false;
      render();
      return;
    }
    // Pause Quran audio playback while listening to the student's voice so audio doesn't interfere
    const audioEl = document.getElementById('quran-audio-player');
    if (audioEl && !audioEl.paused) {
      try { audioEl.pause(); } catch {}
      ui.isAudioPlaying = false;
    }
    if (ui.voiceCoach.page !== pageNum) {
      resetVoiceCoachForPage(pageNum, surface);
    } else {
      ui.voiceCoach.surface = surface;
      ui.voiceCoach.errorMsg = '';
    }
    if (!isSpeechRecognitionSupported()) {
      ui.voiceCoach.errorMsg = t(ui.lang, 'reciteMicUnsupportedMsg');
      showToast(ui.voiceCoach.errorMsg);
      render();
      return;
    }
    const started = speechListener.start(ui.voiceCoach.transcript || '');
    if (started) {
      ui.voiceCoach.isListening = true;
      render();
    }
  });

  document.getElementById('voice-reset-btn')?.addEventListener('click', (e) => {
    const pageNum = Math.max(1, Math.min(604, Number(e.currentTarget.dataset.voicePage) || getActiveListeningPage(1)));
    const surface = e.currentTarget.dataset.voiceSurface || 'mushaf';
    speechListener.stop();
    speechListener.resetTranscript();
    resetVoiceCoachForPage(pageNum, surface);
    render();
  });

  document.getElementById('voice-hint-btn')?.addEventListener('click', (e) => {
    const pageNum = Math.max(1, Math.min(604, Number(e.currentTarget.dataset.voicePage) || getActiveListeningPage(1)));
    const surface = e.currentTarget.dataset.voiceSurface || 'mushaf';
    if (ui.voiceCoach.page !== pageNum) resetVoiceCoachForPage(pageNum, surface);
    const words = ui.mushaf ? buildPageWordStream(getPageAyahs(ui.mushaf, pageNum)) : [];
    const cursor = ui.voiceCoach.alignment?.cursorIndex || 0;
    const nextWord = words[Math.min(cursor, Math.max(0, words.length - 1))];
    if (!nextWord) return;
    ui.voiceCoach.revealedUpTo = Math.max(ui.voiceCoach.revealedUpTo || 0, cursor + 1);
    showToast(t(ui.lang, 'reciteHintRevealedToast', { word: nextWord.raw }));
    if (ui.voiceCoach.autoCorrectAudio) {
      playSyncedAyah({ surahNum: nextWord.surahNum, ayahNum: nextWord.ayahNum, page: pageNum, key: nextWord.key }, { autoplay: true });
    }
    render();
  });

  document.getElementById('voice-hide-text-chk')?.addEventListener('change', (e) => {
    const pageNum = Math.max(1, Math.min(604, Number(e.currentTarget.dataset.voicePage) || getActiveListeningPage(1)));
    const surface = e.currentTarget.dataset.voiceSurface || 'mushaf';
    if (ui.voiceCoach.page !== pageNum) resetVoiceCoachForPage(pageNum, surface);
    ui.voiceCoach.hideText = Boolean(e.target.checked);
    render();
  });

  document.getElementById('voice-autocorrect-audio-chk')?.addEventListener('change', (e) => {
    ui.voiceCoach.autoCorrectAudio = Boolean(e.target.checked);
  });

  const runManualVoiceCheck = () => {
    const wrap = document.getElementById('voice-manual-form');
    const pageNum = Math.max(1, Math.min(604, Number(wrap?.dataset.voicePage) || getActiveListeningPage(1)));
    const surface = wrap?.dataset.voiceSurface || 'mushaf';
    const text = document.getElementById('voice-manual-input')?.value?.trim() || '';
    if (!text) return;
    if (ui.voiceCoach.page !== pageNum) resetVoiceCoachForPage(pageNum, surface);
    ui.voiceCoach.manualInput = text;
    analyzeVoiceRecitation(pageNum, surface, text, '');
    render();
  };
  document.getElementById('voice-manual-submit-btn')?.addEventListener('click', runManualVoiceCheck);
  document.getElementById('voice-manual-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      runManualVoiceCheck();
    }
  });

  document.querySelectorAll('[data-voice-hear-ayah]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.voiceHearAyah || '';
      const [sStr, aStr] = key.split(':');
      const pageNum = Number(btn.dataset.voicePage) || getActiveListeningPage(1);
      if (ui.voiceCoach.isListening) {
        speechListener.stop();
        ui.voiceCoach.isListening = false;
      }
      playSyncedAyah({ surahNum: Number(sStr), ayahNum: Number(aStr), page: pageNum, key }, { autoplay: true });
    });
  });

  document.getElementById('voice-apply-to-logger-btn')?.addEventListener('click', () => {
    const al = ui.voiceCoach.alignment;
    if (!al) return;
    ui.markedAyahs = { ...(ui.markedAyahs || {}), ...(al.ayahMistakeMap || {}) };
    for (const k of Object.keys(MISTAKE_WEIGHTS)) {
      ui.logger.mistakes[k] = Number(al.mistakeCounts?.[k] || 0);
    }
    const errSummary = (al.mistakes || [])
      .slice(0, 6)
      .map((err) => `${getSurahName(err.surahNum)} ${err.ayahNum} (${err.expectedWord})`)
      .join('، ');
    const noteLine =
      ui.lang === 'ar'
        ? `تسميع صوتي (ص ${ui.voiceCoach.page}): دقة ${al.accuracy}%${errSummary ? ` · كلمات للمراجعة: ${errSummary}` : ' · ممتاز بدون أخطاء'}`
        : `Voice check (p. ${ui.voiceCoach.page}): ${al.accuracy}% accuracy${errSummary ? ` · Review: ${errSummary}` : ' · Zero mistakes'}`;
    ui.logger.notes = ui.logger.notes ? `${ui.logger.notes}\n${noteLine}` : noteLine;
    showToast(t(ui.lang, 'reciteAppliedToast'));
    render();
  });

  // Teacher Students Excel & Word Export / Import + On-Demand Student Past Record & Details Toggles
  document.getElementById('teacher-export-excel-btn')?.addEventListener('click', exportTeacherStudentsExcel);
  document.getElementById('teacher-export-word-btn')?.addEventListener('click', exportTeacherStudentsWord);
  document.getElementById('export-word-btn')?.addEventListener('click', exportFullWord);
  document.getElementById('teacher-import-file-btn')?.addEventListener('click', () => {
    document.getElementById('teacher-import-file-input')?.click();
  });
  document.getElementById('teacher-import-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseImportFile(file.name, buf);
      const scoped = getScope();
      const isTeacherRole = ui.authUser?.role === 'teacher';
      const ownIds = scoped.ownCircleIds ? [...scoped.ownCircleIds] : [];
      const activeCId = scoped.circles?.[0]?.id || ownIds[0] || state.circles[0]?.id || '';
      const stats = importWorkbookToState(state, parsed, {
        defaultCircleId: activeCId,
        restrictToCircleIds: isTeacherRole && ownIds.length > 0 ? ownIds : null,
        studentsOnly: isTeacherRole,
      });
      state = normalizeState(state);
      await saveState(state);
      showToast(
        t(ui.lang, 'teacherImportToast', {
          added: stats.studentsAdded,
          updated: stats.studentsUpdated,
          sessions: stats.sessionsAdded,
          attendance: stats.attendanceAdded,
        })
      );
      render();
    } catch {
      showToast(t(ui.lang, 'importErrorToast'));
    } finally {
      e.target.value = '';
    }
  });

  document.querySelectorAll('[data-open-student-record]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.dataset.openStudentRecord;
      if (!sid) return;
      ui.studentRecordTab = 'overview';
      ui.studentRecordShowLogin = false;
      ui.modal = { type: 'studentRecord', studentId: sid };
      render();
    });
  });

  document.querySelectorAll('[data-record-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.studentRecordTab = btn.dataset.recordTab || 'overview';
      render();
    });
  });

  document.getElementById('toggle-record-login-btn')?.addEventListener('click', () => {
    ui.studentRecordShowLogin = !ui.studentRecordShowLogin;
    render();
  });

  document.querySelectorAll('[data-teacher-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.teacherSubTab = btn.dataset.teacherSubtab || 'students';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.getElementById('teacher-search-input')?.addEventListener('input', (e) => {
    const pos = e.target.selectionStart;
    ui.teacherSearch = e.target.value;
    render();
    const el = document.getElementById('teacher-search-input');
    if (el) {
      el.focus();
      try { el.setSelectionRange(pos, pos); } catch {}
    }
  });

  document.getElementById('toggle-subgroup-teachers-btn')?.addEventListener('click', () => {
    ui.teacherShowSubgroupTeachers = !ui.teacherShowSubgroupTeachers;
    render();
  });

  document.getElementById('toggle-logger-extras-btn')?.addEventListener('click', () => {
    ui.teacherShowLoggerExtras = !ui.teacherShowLoggerExtras;
    render();
  });

  document.querySelectorAll('[data-sup-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.supervisorSubTab = btn.dataset.supSubtab || 'students';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.getElementById('sup-toggle-full-details-btn')?.addEventListener('click', () => {
    ui.supervisorShowFullDetails = !ui.supervisorShowFullDetails;
    render();
  });

  document.getElementById('sup-toggle-creds-btn')?.addEventListener('click', () => {
    ui.supervisorShowCredentials = !ui.supervisorShowCredentials;
    render();
  });

  document.querySelectorAll('[data-student-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.studentSubTab = btn.dataset.studentSubtab || 'mushaf';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.querySelectorAll('[data-admin-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.adminSubTab = btn.dataset.adminSubtab || 'users';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.getElementById('admin-toggle-user-details-btn')?.addEventListener('click', () => {
    ui.adminShowUserDetails = !ui.adminShowUserDetails;
    render();
  });

  document.getElementById('toggle-parent-history-btn')?.addEventListener('click', () => {
    ui.parentShowRecitations = !ui.parentShowRecitations;
    render();
  });

  document.querySelectorAll('[data-toggle-teacher-panel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const which = btn.dataset.toggleTeacherPanel;
      if (which === 'logs') ui.teacherShowRecentLogs = !ui.teacherShowRecentLogs;
      else if (which === 'exams') ui.teacherShowExams = !ui.teacherShowExams;
      else if (which === 'requests') ui.teacherShowRequests = !ui.teacherShowRequests;
      render();
    });
  });

  document.getElementById('toggle-logger-calc-btn')?.addEventListener('click', () => {
    ui.teacherShowLoggerCalc = !ui.teacherShowLoggerCalc;
    render();
  });

  document.getElementById('toggle-card-details-btn')?.addEventListener('click', () => {
    ui.teacherShowCardDetails = !ui.teacherShowCardDetails;
    render();
  });
}

async function checkUrlHashForCloudSync() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#sync=')) return false;
  const cfg = decodeCloudSyncToken(hash);
  if (!cfg) return false;
  saveCloudConfig(cfg);
  try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch {}
  const res = await cloudSync.connect(cfg, state);
  if (res.ok) showToast(t(ui.lang, 'cloudAutoLinkedToast'));
  return true;
}

async function init() {
  state = await loadState();
  checkUrlHashForParentCard();

  requestPersistentStorage()
    .then((st) => {
      ui.storageStatus = st;
    })
    .catch(() => {});

  loadDbFileHandle()
    .then((rec) => {
      if (rec?.handle) {
        ui.linkedFileHandle = rec.handle;
        ui.linkedFileName = rec.fileName || rec.handle.name || 'itqan-database.json';
        updateDbSavedPill('saved');
      }
    })
    .catch(() => {});

  window.addEventListener('hashchange', async () => {
    checkUrlHashForParentCard();
    await checkUrlHashForCloudSync();
    render();
  });
  window.addEventListener('online', async () => {
    if (!ui.simulatedOffline && (state.syncQueue || []).length > 0) {
      const synced = flushSyncQueue(state);
      await saveState(state);
      showToast(t(ui.lang, 'syncedToast', { count: synced }));
    }
    if (!ui.simulatedOffline && cloudSync.isConnected()) {
      await cloudSync.pullState();
    } else if (!ui.simulatedOffline) {
      await syncFromGithubOnBackground();
    }
    render();
  });
  window.addEventListener('offline', () => render());

  if ('serviceWorker' in navigator) {
    let hadController = Boolean(navigator.serviceWorker.controller);
    let swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !swReloaded) {
        swReloaded = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => { try { reg.update(); } catch {} })
      .catch(() => {});
  }

  render();
  const linkedFromUrl = await checkUrlHashForCloudSync();
  if (!linkedFromUrl && !isOffline()) {
    let savedCloud = loadCloudConfig();
    if (!savedCloud) {
      const repoCloud = await loadDefaultCloudConfigFile('./data/cloud-config.json');
      if (repoCloud) {
        saveCloudConfig(repoCloud);
        savedCloud = repoCloud;
      }
    }
    if (savedCloud && savedCloud.enabled !== false) {
      cloudSync.connect(savedCloud, state).then(() => render());
    }
  }

  // Always pull latest shared database from GitHub (uses PAT if configured, or public raw JSON on any device)
  if (!isOffline()) {
    syncFromGithubOnBackground().catch(() => {});
  }

  // Load complete 604-page Quran in background so first paint is instant
  loadMushafData('./data/quran-pages.json')
    .then((m) => {
      ui.mushaf = m;
      if (ui.role === 'mushaf' || ui.role === 'student' || ui.showLoggerMushaf || ui.modal?.type === 'sessionMushaf') {
        render();
      }
    })
    .catch(() => {});

  // Check end-of-day backup scheduler & background GitHub DB sync every 60 seconds
  setInterval(async () => {
    if (!state) return;
    if (!isOffline() && !cloudSync.isConnected()) {
      syncFromGithubOnBackground({ silent: true }).catch(() => {});
    }
    if (!ui.authUser) return;
    if (!isEndOfDayBackupDue(state)) return;
    const method = state.backupSettings?.deliveryMethod || 'mailto';
    if ((method === 'webhook' && state.backupSettings?.webhookUrl) || (method === 'emailjs' && state.backupSettings?.emailJsServiceId)) {
      if (!isOffline()) {
        await performDailyBackupSend(state, { silent: true });
      }
    } else if (ui.role === 'supervisor' && ui.eodBannerDismissedDate !== todayIso() && !document.getElementById('banner-send-backup-now-btn')) {
      render();
    }
  }, 60000);
}

init();
