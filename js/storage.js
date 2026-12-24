// Offline-first storage layer: IndexedDB v2 primary with localStorage fallback + rolling 14-day snapshots + FileHandle store + sync outbox + 3-level auth + RBAC + CRUD + student Mushaf tracking
import { APP_CONFIG } from './app-config.js?v=23';

const STORAGE_KEY = APP_CONFIG.storageKey;
const DB_NAME = APP_CONFIG.dbName;
const DB_VERSION = 2;
const STORE_NAME = 'app_state';
const BACKUP_STORE_NAME = 'daily_backups';
const FILE_HANDLE_STORE_NAME = 'file_handles';

function daysAgoIso(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export const REGIONS = Object.freeze([
  { id: 'north', ar: 'الشمال', en: 'North' },
  { id: 'west', ar: 'الغرب', en: 'West' },
  { id: 'south', ar: 'الجنوب', en: 'South' },
  { id: 'east', ar: 'الشرق', en: 'East' },
  { id: 'center', ar: 'الوسط', en: 'Center' },
]);

export const ALL_REGION_IDS = REGIONS.map((r) => r.id);

export const PERMISSION_KEYS = Object.freeze([
  'canManageUsers',
  'canManageCircles',
  'canEditProgress',
  'canManageExams',
  'canExportImport',
  'canSendReports',
  'canManageArchive',
  'canAccessDevTools',
]);

export const USER_CATEGORY_ORDER = Object.freeze([
  'superior',
  'top_supervisor',
  'regional_supervisor',
  'teacher',
  'student',
]);

export const DEFAULT_USER_CATEGORIES = Object.freeze({
  superior: Object.freeze({
    id: 'superior',
    level: 0,
    labelAr: 'المستوى 0 · المشرف الأعلى (المطور)',
    labelEn: 'Level 0 · Superior Admin (Developer)',
    color: '#6d28d9',
    bgColor: '#f3e8ff',
  }),
  top_supervisor: Object.freeze({
    id: 'top_supervisor',
    level: 1,
    labelAr: 'المستوى 1 · مشرف عام',
    labelEn: 'Level 1 · Top Supervisor',
    color: '#0f6e56',
    bgColor: '#e2f5ee',
  }),
  regional_supervisor: Object.freeze({
    id: 'regional_supervisor',
    level: 2,
    labelAr: 'المستوى 2 · مشرف منطقة',
    labelEn: 'Level 2 · Regional Supervisor',
    color: '#1d4ed8',
    bgColor: '#e0f2fe',
  }),
  teacher: Object.freeze({
    id: 'teacher',
    level: 3,
    labelAr: 'المستوى 3 · معلم حلقة',
    labelEn: 'Level 3 · Circle Teacher',
    color: '#b45309',
    bgColor: '#fef3c7',
  }),
  student: Object.freeze({
    id: 'student',
    level: 4,
    labelAr: 'المستوى 4 · طالب',
    labelEn: 'Level 4 · Student',
    color: '#0f766e',
    bgColor: '#ccfbf1',
  }),
});

export function getDefaultPermissionsForCategory(catId) {
  if (catId === 'superior') {
    return {
      canManageUsers: true,
      canManageCircles: true,
      canEditProgress: true,
      canManageExams: true,
      canExportImport: true,
      canSendReports: true,
      canManageArchive: true,
      canAccessDevTools: true,
    };
  }
  if (catId === 'top_supervisor') {
    return {
      canManageUsers: true,
      canManageCircles: true,
      canEditProgress: true,
      canManageExams: true,
      canExportImport: true,
      canSendReports: true,
      canManageArchive: true,
      canAccessDevTools: false,
    };
  }
  if (catId === 'regional_supervisor') {
    return {
      canManageUsers: false,
      canManageCircles: true,
      canEditProgress: true,
      canManageExams: true,
      canExportImport: true,
      canSendReports: true,
      canManageArchive: false,
      canAccessDevTools: false,
    };
  }
  if (catId === 'teacher') {
    return {
      canManageUsers: false,
      canManageCircles: false,
      canEditProgress: true,
      canManageExams: true,
      canExportImport: false,
      canSendReports: true,
      canManageArchive: false,
      canAccessDevTools: false,
    };
  }
  return {
    canManageUsers: false,
    canManageCircles: false,
    canEditProgress: false,
    canManageExams: false,
    canExportImport: false,
    canSendReports: false,
    canManageArchive: false,
    canAccessDevTools: false,
  };
}

export function normalizeUserPermissions(perms, catId) {
  const defaults = getDefaultPermissionsForCategory(catId);
  const src = perms && typeof perms === 'object' ? perms : {};
  const out = {};
  for (const key of PERMISSION_KEYS) {
    out[key] = typeof src[key] === 'boolean' ? src[key] : defaults[key];
  }
  // Strict lock: ONLY Level 0 Superior user may ever hold developer/code access
  out.canAccessDevTools = catId === 'superior';
  return out;
}

export function normalizeUserCategories(rawCategories) {
  const src = rawCategories && typeof rawCategories === 'object' ? rawCategories : {};
  const out = {};
  for (const catId of USER_CATEGORY_ORDER) {
    const def = DEFAULT_USER_CATEGORIES[catId];
    const custom = src[catId] && typeof src[catId] === 'object' ? src[catId] : {};
    out[catId] = {
      id: def.id,
      level: def.level,
      labelAr: String(custom.labelAr || def.labelAr).trim() || def.labelAr,
      labelEn: String(custom.labelEn || def.labelEn).trim() || def.labelEn,
      color: /^#[0-9a-fA-F]{6}$/.test(String(custom.color || '').trim()) ? String(custom.color).trim() : def.color,
      bgColor: /^#[0-9a-fA-F]{6}$/.test(String(custom.bgColor || '').trim()) ? String(custom.bgColor).trim() : def.bgColor,
    };
  }
  return out;
}

export const DEFAULT_SUPERIOR_USER = Object.freeze({
  id: 'sup_ahmad999',
  role: 'supervisor',
  level: 0,
  isSuperior: true,
  username: 'ahmad999',
  password: '999',
  nameAr: 'أحمد 999 (المشرف الأعلى / المطور)',
  nameEn: 'Ahmad999 (Superior Admin / Developer)',
  regions: [...ALL_REGION_IDS],
  email: 'ahmad999@itqan.org',
  whatsapp: '+966500000999',
  active: true,
});

export const DEFAULT_SUPERVISORS = Object.freeze([
  {
    id: 'sup_954',
    role: 'supervisor',
    level: 1,
    username: 'Ali954',
    password: '777',
    nameAr: 'علي 954 (مشرف عام)',
    nameEn: 'Ali954 (Top Supervisor)',
    regions: [...ALL_REGION_IDS],
    email: 'ali954@itqan.org',
    whatsapp: '+966500000954',
    active: true,
  },
  {
    id: 'sup_522',
    role: 'supervisor',
    level: 1,
    username: 'Ali522',
    password: '777',
    nameAr: 'علي 522 (مشرف عام)',
    nameEn: 'Ali522 (Top Supervisor)',
    regions: [...ALL_REGION_IDS],
    email: 'ali522@itqan.org',
    whatsapp: '+966500000522',
    active: true,
  },
  {
    id: 'sup_999',
    role: 'supervisor',
    level: 1,
    username: 'Ali999',
    password: '777',
    nameAr: 'علي 999 (مشرف عام)',
    nameEn: 'Ali999 (Top Supervisor)',
    regions: [...ALL_REGION_IDS],
    email: 'ali999@itqan.org',
    whatsapp: '+966500000999',
    active: true,
  },
]);

// Backward-compatible reference to primary supervisor
export const DEFAULT_SUPERVISOR = Object.freeze({
  id: 'sup_954',
  role: 'supervisor',
  level: 1,
  username: 'ali ali',
  password: '777',
  nameAr: 'علي علي',
  nameEn: 'Ali Ali',
  regions: [...ALL_REGION_IDS],
  email: 'ali954@itqan.org',
  whatsapp: '+966500000954',
});

export function normalizeRegion(val) {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'north' || s === 'الشمال' || s === 'شمال') return 'north';
  if (s === 'west' || s === 'الغرب' || s === 'غرب') return 'west';
  if (s === 'south' || s === 'الجنوب' || s === 'جنوب') return 'south';
  if (s === 'east' || s === 'الشرق' || s === 'شرق') return 'east';
  if (s === 'center' || s === 'الوسط' || s === 'وسط') return 'center';
  return 'center';
}

export function normalizePhoneDigits(phone) {
  return String(phone || '').replace(/[^\d]/g, '');
}

export function buildWhatsAppUrl(phone, text) {
  const digits = normalizePhoneDigits(phone);
  const encoded = encodeURIComponent(String(text || ''));
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildMailtoUrl(email, subject, body) {
  const to = String(email || '').trim();
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(String(subject || ''))}&body=${encodeURIComponent(String(body || ''))}`;
}

export function createSeedState() {
  const supervisors = [
    {
      ...DEFAULT_SUPERIOR_USER,
      regions: [...ALL_REGION_IDS],
      permissions: getDefaultPermissionsForCategory('superior'),
    },
    ...DEFAULT_SUPERVISORS.map((s) => ({
      ...s,
      regions: [...s.regions],
      active: true,
      permissions: getDefaultPermissionsForCategory('top_supervisor'),
    })),
  ];

  const teachers = [
    {
      id: 't1',
      level: 3,
      nameAr: 'الشيخ عبد الله المنصور',
      nameEn: 'Sheikh Abdullah Al-Mansour',
      specialty: 'إجازة برواية حفص',
      username: 'abdullah',
      password: '123',
      email: 'abdullah@itqan.org',
      whatsapp: '+966501112233',
    },
    {
      id: 't2',
      level: 3,
      nameAr: 'الأستاذة فاطمة الزهراني',
      nameEn: 'Ustadha Fatimah Al-Zahrani',
      specialty: 'إجازة في التجويد والقراءات',
      username: 'fatimah',
      password: '123',
      email: 'fatimah@itqan.org',
      whatsapp: '+966502223344',
    },
  ];

  const circles = [
    {
      id: 'c1',
      nameAr: 'حلقة أبي بكر الصديق',
      nameEn: 'Abu Bakr As-Siddiq Circle',
      region: 'north',
      teacherId: 't1',
      teacherIds: ['t1'],
      subgroupTeachers: { primary: 't1', intermediate: 't1', secondary_uni: 't1' },
      teacherAr: teachers[0].nameAr,
      teacherEn: teachers[0].nameEn,
    },
    {
      id: 'c2',
      nameAr: 'حلقة خديجة بنت خويلد',
      nameEn: 'Khadijah bint Khuwaylid Circle',
      region: 'center',
      teacherId: 't2',
      teacherIds: ['t2'],
      subgroupTeachers: { primary: 't2', intermediate: 't2', secondary_uni: 't2' },
      teacherAr: teachers[1].nameAr,
      teacherEn: teachers[1].nameEn,
    },
  ];

  const students = [
    {
      id: 'st1',
      nameAr: 'عمر خالد العتيبي',
      nameEn: 'Omar Khalid Al-Otaibi',
      circleId: 'c1',
      stage: 'secondary_uni',
      username: 'omar',
      password: '123',
      email: 'omar@itqan.org',
      whatsapp: '+966551110001',
      parentEmail: 'parent.omar@itqan.org',
      parentWhatsapp: '+966501110001',
      completedJuz: [30, 29, 28, 27, 26],
      currentJuz: 25,
      currentJuzBasePages: 8,
      lastRecitationPage: 489,
      lastRecitationSurah: 42,
      mushafMistakes: {},
    },
    {
      id: 'st2',
      nameAr: 'مريم أحمد الشهري',
      nameEn: 'Maryam Ahmad Al-Shehri',
      circleId: 'c2',
      stage: 'secondary_uni',
      username: 'maryam',
      password: '123',
      email: 'maryam@itqan.org',
      whatsapp: '+966551110002',
      parentEmail: 'parent.maryam@itqan.org',
      parentWhatsapp: '+966501110002',
      completedJuz: [30, 29, 28, 1, 2, 3],
      currentJuz: 4,
      currentJuzBasePages: 6,
      lastRecitationPage: 73,
      lastRecitationSurah: 3,
      mushafMistakes: {},
    },
    {
      id: 'st3',
      nameAr: 'يوسف عبد الرحمن الحربي',
      nameEn: 'Yusuf Abdulrahman Al-Harbi',
      circleId: 'c1',
      stage: 'intermediate',
      username: 'yusuf',
      password: '123',
      email: 'yusuf@itqan.org',
      whatsapp: '+966551110003',
      parentEmail: 'parent.yusuf@itqan.org',
      parentWhatsapp: '+966501110003',
      completedJuz: [30],
      currentJuz: 29,
      currentJuzBasePages: 5,
      lastRecitationPage: 567,
      lastRecitationSurah: 69,
      mushafMistakes: {},
    },
    {
      id: 'st4',
      nameAr: 'سارة محمد القحطاني',
      nameEn: 'Sarah Mohammed Al-Qahtani',
      circleId: 'c2',
      stage: 'intermediate',
      username: 'sarah',
      password: '123',
      email: 'sarah@itqan.org',
      whatsapp: '+966551110004',
      parentEmail: 'parent.sarah@itqan.org',
      parentWhatsapp: '+966501110004',
      completedJuz: [30, 29],
      currentJuz: 28,
      currentJuzBasePages: 9,
      lastRecitationPage: 552,
      lastRecitationSurah: 61,
      mushafMistakes: {},
    },
    {
      id: 'st5',
      nameAr: 'عبد الله طارق الغامدي',
      nameEn: 'Abdullah Tariq Al-Ghamdi',
      circleId: 'c1',
      stage: 'primary',
      username: 'abdullah_s',
      password: '123',
      email: 'abdullah.s@itqan.org',
      whatsapp: '+966551110005',
      parentEmail: 'parent.abdullah@itqan.org',
      parentWhatsapp: '+966501110005',
      completedJuz: [],
      currentJuz: 30,
      currentJuzBasePages: 11,
      lastRecitationPage: 592,
      lastRecitationSurah: 87,
      mushafMistakes: {},
    },
  ];

  const sessions = [
    { id: 's1', studentId: 'st1', date: daysAgoIso(1), type: 'hifz', surahNum: 42, startPage: 488, endPage: 489, pagesRecited: 2, juz: 25, mistakes: { memoryGap: 0, linkage: 0, tajweed: 1, selfCorrection: 1 }, notes: 'إتقان مميز في سورة الشورى مع تلاوة هادئة', syncStatus: 'synced' },
    { id: 's2', studentId: 'st1', date: daysAgoIso(4), type: 'hifz', surahNum: 42, startPage: 486, endPage: 487, pagesRecited: 2, juz: 25, mistakes: { memoryGap: 0, linkage: 1, tajweed: 0, selfCorrection: 1 }, notes: 'ربط ممتاز بين الوجهين', syncStatus: 'synced' },
    { id: 's3', studentId: 'st1', date: daysAgoIso(8), type: 'murajaah_near', surahNum: 46, startPage: 502, endPage: 505, pagesRecited: 4, juz: 26, mistakes: { memoryGap: 0, linkage: 0, tajweed: 1, selfCorrection: 2 }, notes: 'مراجعة ثابتة لسورة الأحقاف', syncStatus: 'synced' },
    { id: 's4', studentId: 'st1', date: daysAgoIso(11), type: 'hifz', surahNum: 42, startPage: 484, endPage: 485, pagesRecited: 2, juz: 25, mistakes: { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 1 }, notes: 'تسميع متقن بلا فتح', syncStatus: 'synced' },
    { id: 's5', studentId: 'st1', date: daysAgoIso(15), type: 'hifz', surahNum: 42, startPage: 483, endPage: 483, pagesRecited: 1.5, juz: 25, mistakes: { memoryGap: 0, linkage: 0, tajweed: 1, selfCorrection: 0 }, notes: 'ممتاز', syncStatus: 'synced' },
    { id: 's6', studentId: 'st1', date: daysAgoIso(19), type: 'hifz', surahNum: 41, startPage: 482, endPage: 482, pagesRecited: 1, juz: 25, mistakes: { memoryGap: 0, linkage: 1, tajweed: 0, selfCorrection: 0 }, notes: 'ختام سورة فصلت', syncStatus: 'synced' },

    { id: 's7', studentId: 'st2', date: daysAgoIso(1), type: 'hifz', surahNum: 3, startPage: 72, endPage: 73, pagesRecited: 2, juz: 4, mistakes: { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 1 }, notes: 'ما شاء الله تلاوة متقنة جداً', syncStatus: 'synced' },
    { id: 's8', studentId: 'st2', date: daysAgoIso(5), type: 'hifz', surahNum: 3, startPage: 70, endPage: 71, pagesRecited: 2, juz: 4, mistakes: { memoryGap: 0, linkage: 0, tajweed: 1, selfCorrection: 0 }, notes: 'ضبط رائع لأواخر آل عمران', syncStatus: 'synced' },
    { id: 's9', studentId: 'st2', date: daysAgoIso(9), type: 'hifz', surahNum: 3, startPage: 68, endPage: 69, pagesRecited: 2, juz: 4, mistakes: { memoryGap: 0, linkage: 1, tajweed: 0, selfCorrection: 1 }, notes: 'تقدم ثابت ومستمر', syncStatus: 'synced' },
    { id: 's10', studentId: 'st2', date: daysAgoIso(14), type: 'hifz', surahNum: 3, startPage: 66, endPage: 67, pagesRecited: 2, juz: 4, mistakes: { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 }, notes: 'تسميع مثالي بدون أخطاء', syncStatus: 'synced' },
    { id: 's11', studentId: 'st2', date: daysAgoIso(18), type: 'murajaah_far', surahNum: 2, startPage: 30, endPage: 34, pagesRecited: 5, juz: 2, mistakes: { memoryGap: 0, linkage: 1, tajweed: 1, selfCorrection: 1 }, notes: 'مراجعة الجزء الثاني بحضور ذهني عالٍ', syncStatus: 'synced' },

    { id: 's12', studentId: 'st3', date: daysAgoIso(2), type: 'hifz', surahNum: 69, startPage: 567, endPage: 567, pagesRecited: 1, juz: 29, mistakes: { memoryGap: 2, linkage: 1, tajweed: 2, selfCorrection: 1 }, notes: 'يحتاج تكرار ربط الآيات قبل التسميع', syncStatus: 'synced' },
    { id: 's13', studentId: 'st3', date: daysAgoIso(7), type: 'hifz', surahNum: 69, startPage: 566, endPage: 566, pagesRecited: 1, juz: 29, mistakes: { memoryGap: 1, linkage: 2, tajweed: 1, selfCorrection: 2 }, notes: 'تحسن بسيط في النصف الأول من السورة', syncStatus: 'synced' },
    { id: 's14', studentId: 'st3', date: daysAgoIso(13), type: 'murajaah_near', surahNum: 67, startPage: 562, endPage: 563, pagesRecited: 2, juz: 29, mistakes: { memoryGap: 2, linkage: 1, tajweed: 2, selfCorrection: 0 }, notes: 'توصية بمراجعة سورة الملك سماعياً', syncStatus: 'synced' },
    { id: 's15', studentId: 'st3', date: daysAgoIso(19), type: 'hifz', surahNum: 68, startPage: 565, endPage: 565, pagesRecited: 1, juz: 29, mistakes: { memoryGap: 1, linkage: 1, tajweed: 1, selfCorrection: 1 }, notes: 'جيد مع الحاجة لمزيد من التكرار', syncStatus: 'synced' },

    { id: 's16', studentId: 'st4', date: daysAgoIso(1), type: 'hifz', surahNum: 61, startPage: 552, endPage: 552, pagesRecited: 1.5, juz: 28, mistakes: { memoryGap: 0, linkage: 1, tajweed: 1, selfCorrection: 1 }, notes: 'حفظ جميل لسورة الصف', syncStatus: 'synced' },
    { id: 's17', studentId: 'st4', date: daysAgoIso(6), type: 'hifz', surahNum: 60, startPage: 550, endPage: 551, pagesRecited: 1.5, juz: 28, mistakes: { memoryGap: 1, linkage: 0, tajweed: 1, selfCorrection: 1 }, notes: 'انتباه بسيط للمدود المنفصلة', syncStatus: 'synced' },
    { id: 's18', studentId: 'st4', date: daysAgoIso(12), type: 'hifz', surahNum: 60, startPage: 549, endPage: 549, pagesRecited: 1, juz: 28, mistakes: { memoryGap: 0, linkage: 0, tajweed: 2, selfCorrection: 0 }, notes: 'ضبط ممتاز للمعاني', syncStatus: 'synced' },
    { id: 's19', studentId: 'st4', date: daysAgoIso(17), type: 'murajaah_near', surahNum: 58, startPage: 542, endPage: 544, pagesRecited: 3, juz: 28, mistakes: { memoryGap: 0, linkage: 1, tajweed: 1, selfCorrection: 2 }, notes: 'مراجعة موفقة لسورة المجادلة', syncStatus: 'synced' },

    { id: 's20', studentId: 'st5', date: daysAgoIso(1), type: 'hifz', surahNum: 87, startPage: 591, endPage: 592, pagesRecited: 1.5, juz: 30, mistakes: { memoryGap: 0, linkage: 1, tajweed: 1, selfCorrection: 1 }, notes: 'حماس رائع في حفظ سورة الأعلى والغاشية', syncStatus: 'synced' },
    { id: 's21', studentId: 'st5', date: daysAgoIso(5), type: 'hifz', surahNum: 85, startPage: 590, endPage: 590, pagesRecited: 1, juz: 30, mistakes: { memoryGap: 0, linkage: 0, tajweed: 1, selfCorrection: 2 }, notes: 'ممتاز في سورة البروج', syncStatus: 'synced' },
    { id: 's22', studentId: 'st5', date: daysAgoIso(10), type: 'hifz', surahNum: 83, startPage: 588, endPage: 589, pagesRecited: 1.5, juz: 30, mistakes: { memoryGap: 1, linkage: 0, tajweed: 1, selfCorrection: 0 }, notes: 'تقدم جميل في سورة المطففين', syncStatus: 'synced' },
    { id: 's23', studentId: 'st5', date: daysAgoIso(16), type: 'hifz', surahNum: 82, startPage: 587, endPage: 587, pagesRecited: 1, juz: 30, mistakes: { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 1 }, notes: 'تلاوة متزنة ومخارج واضحة', syncStatus: 'synced' },
  ];

  const exams = [
    {
      id: 'ex_1',
      studentId: 'st1',
      circleId: 'c1',
      date: daysAgoIso(6),
      title: 'اختبار الجزء ٢٦ (الأحقاف)',
      juz: 26,
      type: 'juz_exam',
      score: 96,
      maxScore: 100,
      passed: true,
      examinerId: 't1',
      examinerNameAr: teachers[0].nameAr,
      examinerNameEn: teachers[0].nameEn,
      notes: 'أداء متميز وتجويد متقن',
    },
    {
      id: 'ex_2',
      studentId: 'st2',
      circleId: 'c2',
      date: daysAgoIso(8),
      title: 'اختبار الجزء ٣',
      juz: 3,
      type: 'juz_exam',
      score: 98,
      maxScore: 100,
      passed: true,
      examinerId: 't2',
      examinerNameAr: teachers[1].nameAr,
      examinerNameEn: teachers[1].nameEn,
      notes: 'ثبات عالٍ في الحفظ',
    },
  ];

  const attDays = [1, 4, 7, 10, 14, 17];
  const attendance = [];
  const patterns = {
    st1: ['present', 'present', 'present', 'present', 'present', 'present'],
    st2: ['present', 'present', 'present', 'present', 'late', 'present'],
    st3: ['present', 'absent', 'late', 'absent', 'present', 'excused'],
    st4: ['present', 'present', 'late', 'present', 'present', 'present'],
    st5: ['present', 'present', 'present', 'present', 'present', 'late'],
  };
  for (const st of students) {
    attDays.forEach((d, idx) => {
      attendance.push({
        id: `att_${st.id}_${d}`,
        studentId: st.id,
        date: daysAgoIso(d),
        status: patterns[st.id][idx],
        syncStatus: 'synced',
      });
    });
  }

  const nowIso = new Date().toISOString();

  return {
    version: 6,
    isDemoSeed: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    revision: 0,
    supervisor: { ...DEFAULT_SUPERVISOR },
    supervisors,
    userCategories: normalizeUserCategories(),
    teachers,
    circles,
    students,
    sessions,
    exams,
    requests: [],
    reportLogs: [],
    attendance,
    archivedStudents: [],
    syncQueue: [],
    backupSettings: {
      autoEodEnabled: true,
      eodTime: '21:00',
      recipientEmail: 'ali954@itqan.org',
      deliveryMethod: 'mailto',
      webhookUrl: '',
      emailJsServiceId: '',
      emailJsTemplateId: '',
      emailJsPublicKey: '',
      lastBackupDate: '',
      lastBackupSentAt: '',
      lastBackupStatus: '',
      lastGithubCommitAt: '',
    },
    backupLogs: [],
    lastSyncedAt: nowIso,
  };
}

function slugifyUser(name, fallback) {
  const clean = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 14);
  return clean || fallback;
}

function normalizeStudentMistakesMap(rawMap) {
  if (!rawMap || typeof rawMap !== 'object') return {};
  const out = {};
  Object.entries(rawMap).forEach(([pageKey, pageEntries]) => {
    if (!pageEntries || typeof pageEntries !== 'object') return;
    const cleanPageEntries = {};
    Object.entries(pageEntries).forEach(([ayahKey, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      const [sStr, aStr] = String(ayahKey).split(':');
      cleanPageEntries[ayahKey] = {
        surahNum: Number(entry.surahNum) || Number(sStr) || 1,
        ayahNum: Number(entry.ayahNum) || Number(aStr) || 1,
        page: Number(entry.page) || Number(pageKey) || 1,
        type: entry.type || 'memoryGap',
        count: Math.max(1, Number(entry.count) || 1),
        lastDate: String(entry.lastDate || ''),
        sessionId: String(entry.sessionId || ''),
      };
    });
    if (Object.keys(cleanPageEntries).length > 0) {
      out[String(pageKey)] = cleanPageEntries;
    }
  });
  return out;
}

/**
 * Migrates older persisted v1..v5 state cleanly into v6 (Superior user ahmad999, userCategories, permissions, student Mushaf page/mistakes, backupSettings).
 */
export function normalizeState(state) {
  if (!state) return createSeedState();
  state.supervisor = state.supervisor || { ...DEFAULT_SUPERVISOR };
  state.userCategories = normalizeUserCategories(state.userCategories);

  // Ensure supervisors list, Level 0 Superior user (ahmad999), and at least one Level 1 Top Supervisor exist
  if (!Array.isArray(state.supervisors) || state.supervisors.length === 0) {
    state.supervisors = [
      { ...DEFAULT_SUPERIOR_USER, regions: [...ALL_REGION_IDS], permissions: getDefaultPermissionsForCategory('superior') },
      ...DEFAULT_SUPERVISORS.map((s) => ({ ...s, regions: [...s.regions], active: true, permissions: getDefaultPermissionsForCategory('top_supervisor') })),
    ];
  } else {
    state.supervisors = state.supervisors.map((s) => {
      const isSup0 = Number(s.level) === 0 || s.isSuperior === true || String(s.username || '').trim().toLowerCase() === 'ahmad999';
      const lvl = isSup0 ? 0 : Number(s.level) === 2 ? 2 : 1;
      const catId = isSup0 ? 'superior' : lvl === 2 ? 'regional_supervisor' : 'top_supervisor';
      return {
        ...s,
        role: 'supervisor',
        level: lvl,
        isSuperior: isSup0,
        regions: isSup0 || lvl === 1 ? [...ALL_REGION_IDS] : (Array.isArray(s.regions) && s.regions.length > 0 ? s.regions.map(normalizeRegion) : [...ALL_REGION_IDS]),
        email: s.email || '',
        whatsapp: s.whatsapp || '',
        active: isSup0 ? true : s.active !== false,
        permissions: normalizeUserPermissions(s.permissions, catId),
      };
    });

    if (!state.supervisors.some((x) => Number(x.level) === 0 || x.isSuperior === true)) {
      state.supervisors.unshift({
        ...DEFAULT_SUPERIOR_USER,
        regions: [...ALL_REGION_IDS],
        permissions: getDefaultPermissionsForCategory('superior'),
      });
    }

    const hadLegacyVersion = Number(state.version || 0) < 5;
    const hasTopSup = state.supervisors.some((x) => Number(x.level) === 1);
    if (hadLegacyVersion || !hasTopSup) {
      for (const defSup of DEFAULT_SUPERVISORS) {
        if (!state.supervisors.some((x) => String(x.username || '').trim().toLowerCase() === defSup.username.toLowerCase())) {
          state.supervisors.push({
            ...defSup,
            regions: [...defSup.regions],
            active: true,
            permissions: getDefaultPermissionsForCategory('top_supervisor'),
          });
        }
      }
    }
  }

  if (!Array.isArray(state.teachers)) {
    state.teachers = [];
    (state.circles || []).forEach((c, idx) => {
      const existing = state.teachers.find((t) => t.nameAr === c.teacherAr && t.nameEn === c.teacherEn);
      if (existing) {
        c.teacherId = existing.id;
      } else if (c.teacherAr || c.teacherEn) {
        const tid = `t_migrated_${idx + 1}`;
        state.teachers.push({
          id: tid,
          level: 3,
          nameAr: c.teacherAr || c.teacherEn,
          nameEn: c.teacherEn || c.teacherAr,
          specialty: '',
          username: slugifyUser(c.teacherEn, `teacher${idx + 1}`),
          password: '123',
          email: '',
          whatsapp: '',
          active: true,
          permissions: getDefaultPermissionsForCategory('teacher'),
        });
        c.teacherId = tid;
      } else {
        c.teacherId = '';
      }
    });
  } else {
    state.teachers = state.teachers.map((t, idx) => ({
      ...t,
      level: 3,
      username: t.username || slugifyUser(t.nameEn, `teacher${idx + 1}`),
      password: t.password || '123',
      email: t.email || '',
      whatsapp: t.whatsapp || '',
      active: t.active !== false,
      permissions: normalizeUserPermissions(t.permissions, 'teacher'),
    }));
  }

  state.circles = (state.circles || []).map((c, idx) => {
    const mainTid = c.teacherId || '';
    const sub = {
      primary: c.subgroupTeachers?.primary ?? mainTid,
      intermediate: c.subgroupTeachers?.intermediate ?? mainTid,
      secondary_uni: c.subgroupTeachers?.secondary_uni ?? mainTid,
    };
    const ids = new Set([...(Array.isArray(c.teacherIds) ? c.teacherIds : [])]);
    if (mainTid) ids.add(mainTid);
    Object.values(sub).forEach((tid) => { if (tid) ids.add(tid); });
    return {
      ...c,
      region: normalizeRegion(c.region || (idx === 0 ? 'north' : 'center')),
      teacherId: mainTid,
      teacherIds: Array.from(ids),
      subgroupTeachers: sub,
    };
  });

  state.sessions = (state.sessions || []).map((sess) => ({
    ...sess,
    markedAyahs: sess.markedAyahs && typeof sess.markedAyahs === 'object' ? { ...sess.markedAyahs } : {},
    ayahErrors: Array.isArray(sess.ayahErrors) ? sess.ayahErrors.map((e) => ({ ...e })) : [],
  }));

  const latestSessionByStudent = new Map();
  state.sessions.forEach((sess) => {
    const prev = latestSessionByStudent.get(sess.studentId);
    if (!prev || String(sess.date || '') >= String(prev.date || '')) {
      latestSessionByStudent.set(sess.studentId, sess);
    }
  });

  state.students = (state.students || []).map((s, idx) => {
    const latest = latestSessionByStudent.get(s.id);
    const derivedPage = Number(s.lastRecitationPage) || Number(latest?.endPage || latest?.startPage) || 0;
    const derivedSurah = Number(s.lastRecitationSurah) || Number(latest?.surahNum) || 0;
    return {
      ...s,
      stage: s.stage || 'primary',
      username: s.username || slugifyUser(s.nameEn, `student${idx + 1}`),
      password: s.password || '123',
      email: s.email || '',
      whatsapp: s.whatsapp || '',
      parentEmail: s.parentEmail || '',
      parentWhatsapp: s.parentWhatsapp || '',
      active: s.active !== false,
      permissions: normalizeUserPermissions(s.permissions, 'student'),
      lastRecitationPage: derivedPage,
      lastRecitationSurah: derivedSurah,
      mushafMistakes: normalizeStudentMistakesMap(s.mushafMistakes),
    };
  });

  state.exams = state.exams || [];
  state.requests = state.requests || [];
  state.reportLogs = state.reportLogs || [];
  state.attendance = state.attendance || [];
  state.archivedStudents = state.archivedStudents || [];
  state.syncQueue = state.syncQueue || [];
  state.backupSettings = {
    autoEodEnabled: true,
    eodTime: '21:00',
    recipientEmail: state.supervisor?.email || 'ali954@itqan.org',
    deliveryMethod: 'mailto',
    webhookUrl: '',
    emailJsServiceId: '',
    emailJsTemplateId: '',
    emailJsPublicKey: '',
    lastBackupDate: '',
    lastBackupSentAt: '',
    lastBackupStatus: '',
    lastGithubCommitAt: '',
    ...(state.backupSettings && typeof state.backupSettings === 'object' ? state.backupSettings : {}),
  };
  state.backupLogs = Array.isArray(state.backupLogs) ? state.backupLogs : [];
  state.isDemoSeed = Boolean(state.isDemoSeed);
  state.updatedAt = state.updatedAt || state.lastSyncedAt || new Date().toISOString();
  state.revision = Number.isFinite(Number(state.revision)) ? Number(state.revision) : 1;
  state.version = 6;
  return state;
}

// -------- Role & Permission Helpers --------

export function isSuperiorUser(authUser) {
  return Boolean(
    authUser &&
      authUser.role === 'supervisor' &&
      (Number(authUser.level) === 0 || authUser.isSuperior === true)
  );
}

export function isTopSupervisor(authUser) {
  if (isSuperiorUser(authUser)) return true;
  return authUser?.role === 'supervisor' && Number(authUser.level) === 1;
}

export function isRegionalSupervisor(authUser) {
  return authUser?.role === 'supervisor' && Number(authUser.level) === 2;
}

export function isAdminUser(authUser) {
  if (!authUser) return false;
  if (isTopSupervisor(authUser)) return true;
  return Boolean(authUser.permissions?.canManageUsers);
}

export function getUserCategoryId(user) {
  if (!user) return 'student';
  if (Number(user.level) === 0 || user.isSuperior === true) return 'superior';
  if (user.role === 'supervisor') return Number(user.level) === 2 ? 'regional_supervisor' : 'top_supervisor';
  if (user.role === 'teacher' || Number(user.level) === 3) return 'teacher';
  return 'student';
}

export function getUserCategory(state, userOrCatId) {
  const cats = normalizeUserCategories(state?.userCategories);
  const catId = typeof userOrCatId === 'string' ? userOrCatId : getUserCategoryId(userOrCatId);
  return cats[catId] || cats.student;
}

export function hasPermission(authUser, permKey) {
  if (!authUser) return false;
  if (permKey === 'canAccessDevTools') return isSuperiorUser(authUser);
  if (isSuperiorUser(authUser)) return true;
  const catId = getUserCategoryId(authUser);
  const perms = normalizeUserPermissions(authUser.permissions, catId);
  return Boolean(perms[permKey]);
}

export function isTeacherInCircle(circle, teacherId) {
  if (!circle || !teacherId) return false;
  if (circle.teacherId === teacherId) return true;
  if (Array.isArray(circle.teacherIds) && circle.teacherIds.includes(teacherId)) return true;
  if (circle.subgroupTeachers && Object.values(circle.subgroupTeachers).includes(teacherId)) return true;
  return false;
}

export function getSupervisorManagedCircles(state, authUser) {
  if (!authUser || authUser.role !== 'supervisor') return [];
  if (isTopSupervisor(authUser)) return state.circles || [];
  const allowedRegions = new Set((authUser.regions || []).map(normalizeRegion));
  return (state.circles || []).filter((c) => allowedRegions.has(normalizeRegion(c.region)));
}

export function canManageCircle(state, authUser, circleId) {
  if (!authUser) return false;
  if (isTopSupervisor(authUser)) return true;
  const circle = (state.circles || []).find((c) => c.id === circleId);
  if (!circle) return false;
  if (isRegionalSupervisor(authUser)) {
    const allowed = new Set((authUser.regions || []).map(normalizeRegion));
    return allowed.has(normalizeRegion(circle.region));
  }
  return false;
}

export function canEditStudentProgress(state, authUser, studentId) {
  if (!authUser) return false;
  const student = (state.students || []).find((s) => s.id === studentId);
  if (!student) return false;
  if (isTopSupervisor(authUser)) return true;
  if (isRegionalSupervisor(authUser)) {
    return canManageCircle(state, authUser, student.circleId);
  }
  if (authUser.role === 'teacher') {
    if (!hasPermission(authUser, 'canEditProgress')) return false;
    const circle = (state.circles || []).find((c) => c.id === student.circleId);
    // Teacher can record/edit progress of ANY subgroup inside their SAME circle (even if subgroup teacher is absent),
    // but NEVER for a student in a DIFFERENT circle!
    return isTeacherInCircle(circle, authUser.id);
  }
  return false;
}

// -------- Authentication & Role Scoping --------

/**
 * Authenticates Level 0 Superior Admin (ahmad999/999), Level 1 Top Supervisors (Ali954/Ali522/Ali999 + legacy `ali ali`),
 * Level 2 Regional Supervisors, Level 3 Teachers, or Students. Blocks suspended accounts (`active === false`).
 */
export function authenticateUser(state, usernameInput, passwordInput) {
  const uname = String(usernameInput || '').trim().toLowerCase();
  const pwd = String(passwordInput || '').trim();
  if (!uname || !pwd) return null;

  const supList = Array.isArray(state.supervisors) && state.supervisors.length > 0
    ? state.supervisors
    : [DEFAULT_SUPERIOR_USER, ...DEFAULT_SUPERVISORS];
  const matchedSup = supList.find(
    (s) => String(s.username || '').trim().toLowerCase() === uname && String(s.password || '') === pwd
  );
  if (matchedSup) {
    if (matchedSup.active === false && Number(matchedSup.level) !== 0 && !matchedSup.isSuperior) return null;
    const isSup0 = Number(matchedSup.level) === 0 || matchedSup.isSuperior === true;
    const lvl = isSup0 ? 0 : Number(matchedSup.level) === 2 ? 2 : 1;
    const catId = isSup0 ? 'superior' : lvl === 2 ? 'regional_supervisor' : 'top_supervisor';
    return {
      role: 'supervisor',
      level: lvl,
      isSuperior: isSup0,
      id: matchedSup.id,
      username: matchedSup.username,
      nameAr: matchedSup.nameAr,
      nameEn: matchedSup.nameEn,
      regions: Array.isArray(matchedSup.regions) ? [...matchedSup.regions] : [...ALL_REGION_IDS],
      email: matchedSup.email || '',
      whatsapp: matchedSup.whatsapp || '',
      active: true,
      permissions: normalizeUserPermissions(matchedSup.permissions, catId),
    };
  }

  // Backward-compatible legacy alias (`ali ali` / `777`)
  const legacySup = state.supervisor || DEFAULT_SUPERVISOR;
  if (uname === String(legacySup.username).trim().toLowerCase() && pwd === String(legacySup.password)) {
    return {
      role: 'supervisor',
      level: 1,
      isSuperior: false,
      id: legacySup.id || 'sup_954',
      username: legacySup.username,
      nameAr: legacySup.nameAr,
      nameEn: legacySup.nameEn,
      regions: [...ALL_REGION_IDS],
      email: legacySup.email || 'ali954@itqan.org',
      whatsapp: legacySup.whatsapp || '+966500000954',
      active: true,
      permissions: getDefaultPermissionsForCategory('top_supervisor'),
    };
  }

  const teacher = (state.teachers || []).find(
    (t) => String(t.username || '').trim().toLowerCase() === uname && String(t.password || '') === pwd
  );
  if (teacher) {
    if (teacher.active === false) return null;
    return {
      role: 'teacher',
      level: 3,
      isSuperior: false,
      id: teacher.id,
      username: teacher.username,
      nameAr: teacher.nameAr,
      nameEn: teacher.nameEn,
      email: teacher.email || '',
      whatsapp: teacher.whatsapp || '',
      active: true,
      permissions: normalizeUserPermissions(teacher.permissions, 'teacher'),
    };
  }

  const student = (state.students || []).find(
    (s) => String(s.username || '').trim().toLowerCase() === uname && String(s.password || '') === pwd
  );
  if (student) {
    if (student.active === false) return null;
    return {
      role: 'student',
      level: 4,
      isSuperior: false,
      id: student.id,
      username: student.username,
      nameAr: student.nameAr,
      nameEn: student.nameEn,
      email: student.email || '',
      whatsapp: student.whatsapp || '',
      active: true,
      permissions: normalizeUserPermissions(student.permissions, 'student'),
    };
  }

  return null;
}

/**
 * Returns circles and students scoped to the logged-in account:
 * - Level 1 Top Supervisor: all circles & students across all 5 regions (full edit access)
 * - Level 2 Regional Supervisor: circles & students in their assigned region(s) (north/west/south/east/center)
 * - Level 3 Teacher: defaults to ONLY their circle(s) (including circles where they are lead OR subgroup teacher),
 *   allowing progress recording for ANY subgroup inside their own circle(s), and read-only browsing of other circles.
 * - Student: ONLY their own student record & circle
 */
export function getScopedData(state, authUser, selectedCircleId = null) {
  if (!authUser || isTopSupervisor(authUser)) {
    const activeCircles =
      selectedCircleId && selectedCircleId !== 'all' && state.circles.some((c) => c.id === selectedCircleId)
        ? state.circles.filter((c) => c.id === selectedCircleId)
        : state.circles;
    const activeIds = new Set(activeCircles.map((c) => c.id));
    const scopedStudents = state.students.filter((s) => activeIds.has(s.circleId));
    const studentIds = new Set(scopedStudents.map((s) => s.id));
    return {
      circles: activeCircles,
      allCircles: state.circles,
      ownCircles: state.circles,
      ownCircleIds: new Set(state.circles.map((c) => c.id)),
      students: scopedStudents,
      sessions: state.sessions.filter((s) => studentIds.has(s.studentId)),
      exams: (state.exams || []).filter((e) => studentIds.has(e.studentId)),
      attendance: state.attendance.filter((a) => studentIds.has(a.studentId)),
      isReadOnlyView: false,
    };
  }

  if (isRegionalSupervisor(authUser)) {
    const ownCircles = getSupervisorManagedCircles(state, authUser);
    const ownCircleIds = new Set(ownCircles.map((c) => c.id));
    const activeCircles =
      selectedCircleId && selectedCircleId !== 'all' && ownCircleIds.has(selectedCircleId)
        ? ownCircles.filter((c) => c.id === selectedCircleId)
        : ownCircles;
    const activeIds = new Set(activeCircles.map((c) => c.id));
    const scopedStudents = state.students.filter((s) => activeIds.has(s.circleId));
    const studentIds = new Set(scopedStudents.map((s) => s.id));
    return {
      circles: activeCircles,
      allCircles: ownCircles,
      ownCircles,
      ownCircleIds,
      students: scopedStudents,
      sessions: state.sessions.filter((s) => studentIds.has(s.studentId)),
      exams: (state.exams || []).filter((e) => studentIds.has(e.studentId)),
      attendance: state.attendance.filter((a) => studentIds.has(a.studentId)),
      isReadOnlyView: ownCircles.length === 0,
    };
  }

  if (authUser.role === 'teacher') {
    const ownCircles = state.circles.filter((c) => isTeacherInCircle(c, authUser.id));
    const ownCircleIds = new Set(ownCircles.map((c) => c.id));
    let activeCircles = ownCircles;
    let isReadOnlyView = false;

    if (selectedCircleId === 'all') {
      activeCircles = state.circles;
      isReadOnlyView = ownCircles.length === 0;
    } else if (selectedCircleId && state.circles.some((c) => c.id === selectedCircleId)) {
      activeCircles = state.circles.filter((c) => c.id === selectedCircleId);
      isReadOnlyView = !ownCircleIds.has(selectedCircleId);
    }

    const activeIds = new Set(activeCircles.map((c) => c.id));
    const scopedStudents = state.students.filter((s) => activeIds.has(s.circleId));
    const studentIds = new Set(scopedStudents.map((s) => s.id));
    return {
      circles: activeCircles,
      allCircles: state.circles,
      ownCircles,
      ownCircleIds,
      students: scopedStudents,
      sessions: state.sessions.filter((s) => studentIds.has(s.studentId)),
      exams: (state.exams || []).filter((e) => studentIds.has(e.studentId)),
      attendance: state.attendance.filter((a) => studentIds.has(a.studentId)),
      isReadOnlyView,
    };
  }

  if (authUser.role === 'student') {
    const myStudents = state.students.filter((s) => s.id === authUser.id);
    const st = myStudents[0];
    const myCircles = st ? state.circles.filter((c) => c.id === st.circleId) : [];
    return {
      circles: myCircles,
      allCircles: myCircles,
      ownCircles: myCircles,
      ownCircleIds: new Set(myCircles.map((c) => c.id)),
      students: myStudents,
      sessions: state.sessions.filter((s) => s.studentId === authUser.id),
      exams: (state.exams || []).filter((e) => e.studentId === authUser.id),
      attendance: state.attendance.filter((a) => a.studentId === authUser.id),
      isReadOnlyView: false,
    };
  }

  return { circles: [], allCircles: [], ownCircles: [], ownCircleIds: new Set(), students: [], sessions: [], exams: [], attendance: [], isReadOnlyView: true };
}

// -------- Entity CRUD Helpers (3 Levels + Circles + Students + Exams + Requests) --------

export function addSupervisor(state, { level = 2, nameAr, nameEn, username = '', password = '777', regions = ['center'], email = '', whatsapp = '', permissions = null }) {
  state.supervisors = state.supervisors || [];
  const lvl = Number(level) === 1 ? 1 : 2;
  const catId = lvl === 1 ? 'top_supervisor' : 'regional_supervisor';
  const regList = lvl === 1 ? [...ALL_REGION_IDS] : (Array.isArray(regions) && regions.length > 0 ? regions.map(normalizeRegion) : ['center']);
  const sup = {
    id: `sup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    role: 'supervisor',
    level: lvl,
    nameAr: String(nameAr || '').trim(),
    nameEn: String(nameEn || nameAr || '').trim(),
    username: String(username || '').trim() || slugifyUser(nameEn || nameAr, `sup${state.supervisors.length + 1}`),
    password: String(password || '777').trim(),
    regions: Array.from(new Set(regList)),
    email: String(email || '').trim(),
    whatsapp: String(whatsapp || '').trim(),
    active: true,
    permissions: normalizeUserPermissions(permissions, catId),
  };
  state.supervisors.push(sup);
  return sup;
}

export function updateSupervisor(state, id, { level, nameAr, nameEn, username, password, regions, email, whatsapp, active, permissions }, actor = null) {
  const sup = (state.supervisors || []).find((x) => x.id === id);
  if (!sup) return null;
  const targetIsSuperior = Number(sup.level) === 0 || sup.isSuperior === true;
  if (targetIsSuperior && actor && !isSuperiorUser(actor)) {
    return null;
  }
  if (nameAr !== undefined) sup.nameAr = String(nameAr).trim();
  if (nameEn !== undefined) sup.nameEn = String(nameEn).trim();
  if (level !== undefined && !targetIsSuperior) {
    const nextLvl = Number(level) === 1 ? 1 : 2;
    if (nextLvl !== sup.level) {
      sup.level = nextLvl;
      if (permissions === undefined) {
        sup.permissions = getDefaultPermissionsForCategory(nextLvl === 1 ? 'top_supervisor' : 'regional_supervisor');
      }
    }
  }
  if (username !== undefined && String(username).trim()) sup.username = String(username).trim();
  if (password !== undefined && String(password).trim()) sup.password = String(password).trim();
  if (targetIsSuperior || sup.level === 1) {
    sup.regions = [...ALL_REGION_IDS];
  } else if (Array.isArray(regions) && regions.length > 0) {
    sup.regions = Array.from(new Set(regions.map(normalizeRegion)));
  }
  if (email !== undefined) sup.email = String(email).trim();
  if (whatsapp !== undefined) sup.whatsapp = String(whatsapp).trim();
  if (active !== undefined && !targetIsSuperior) sup.active = Boolean(active);
  if (permissions !== undefined) {
    const catId = targetIsSuperior ? 'superior' : sup.level === 1 ? 'top_supervisor' : 'regional_supervisor';
    sup.permissions = normalizeUserPermissions(permissions, catId);
  }
  return sup;
}

export function deleteSupervisor(state, id, actor = null) {
  const target = (state.supervisors || []).find((x) => x.id === id);
  if (!target) return { ok: false, reason: 'not_found' };
  if (Number(target.level) === 0 || target.isSuperior === true) {
    return { ok: false, reason: 'cannot_delete_superior' };
  }
  if (actor && !isAdminUser(actor)) {
    return { ok: false, reason: 'unauthorized' };
  }
  const topCount = (state.supervisors || []).filter((x) => Number(x.level) === 1).length;
  if (Number(target.level) === 1 && topCount <= 1) {
    return { ok: false, reason: 'cannot_delete_last_top_supervisor' };
  }
  state.supervisors = state.supervisors.filter((x) => x.id !== id);
  return { ok: true };
}

export function updateUserCategory(state, catId, { color, bgColor, labelAr, labelEn }) {
  state.userCategories = normalizeUserCategories(state.userCategories);
  const existing = state.userCategories[catId];
  if (!existing) return null;
  if (color && /^#[0-9a-fA-F]{6}$/.test(String(color).trim())) existing.color = String(color).trim();
  if (bgColor && /^#[0-9a-fA-F]{6}$/.test(String(bgColor).trim())) existing.bgColor = String(bgColor).trim();
  if (labelAr !== undefined && String(labelAr).trim()) existing.labelAr = String(labelAr).trim();
  if (labelEn !== undefined && String(labelEn).trim()) existing.labelEn = String(labelEn).trim();
  return existing;
}

export function resetUserCategories(state) {
  state.userCategories = normalizeUserCategories(null);
  return state.userCategories;
}

export function getAllCategorizedUsers(state) {
  const out = [];
  for (const s of state?.supervisors || []) {
    const isSup0 = Number(s.level) === 0 || s.isSuperior === true;
    const catId = isSup0 ? 'superior' : Number(s.level) === 2 ? 'regional_supervisor' : 'top_supervisor';
    out.push({
      id: s.id,
      entityType: 'supervisor',
      role: 'supervisor',
      categoryId: catId,
      level: isSup0 ? 0 : Number(s.level) === 2 ? 2 : 1,
      isSuperior: isSup0,
      nameAr: s.nameAr || '',
      nameEn: s.nameEn || s.nameAr || '',
      username: s.username || '',
      password: s.password || '',
      email: s.email || '',
      whatsapp: s.whatsapp || '',
      regions: Array.isArray(s.regions) ? [...s.regions] : [...ALL_REGION_IDS],
      circleId: '',
      stage: '',
      active: s.active !== false,
      permissions: normalizeUserPermissions(s.permissions, catId),
    });
  }
  for (const t of state?.teachers || []) {
    const assignedCircles = (state?.circles || []).filter((c) => isTeacherInCircle(c, t.id));
    out.push({
      id: t.id,
      entityType: 'teacher',
      role: 'teacher',
      categoryId: 'teacher',
      level: 3,
      isSuperior: false,
      nameAr: t.nameAr || '',
      nameEn: t.nameEn || t.nameAr || '',
      username: t.username || '',
      password: t.password || '',
      email: t.email || '',
      whatsapp: t.whatsapp || '',
      specialty: t.specialty || '',
      regions: [],
      circleId: assignedCircles[0]?.id || '',
      assignedCircleIds: assignedCircles.map((c) => c.id),
      stage: '',
      active: t.active !== false,
      permissions: normalizeUserPermissions(t.permissions, 'teacher'),
    });
  }
  for (const st of state?.students || []) {
    out.push({
      id: st.id,
      entityType: 'student',
      role: 'student',
      categoryId: 'student',
      level: 4,
      isSuperior: false,
      nameAr: st.nameAr || '',
      nameEn: st.nameEn || st.nameAr || '',
      username: st.username || '',
      password: st.password || '',
      email: st.email || '',
      whatsapp: st.whatsapp || '',
      regions: [],
      circleId: st.circleId || '',
      stage: st.stage || 'primary',
      active: st.active !== false,
      permissions: normalizeUserPermissions(st.permissions, 'student'),
    });
  }
  return out.sort((a, b) => a.level - b.level || String(a.nameAr).localeCompare(String(b.nameAr), 'ar'));
}

export function updateUserPermissionsAndRole(state, actor, { entityType, id, targetLevel, regions, circleId, active, permissions }) {
  if (!isAdminUser(actor)) return { ok: false, reason: 'unauthorized' };

  if (entityType === 'supervisor') {
    const sup = (state.supervisors || []).find((x) => x.id === id);
    if (!sup) return { ok: false, reason: 'not_found' };
    const isSup0 = Number(sup.level) === 0 || sup.isSuperior === true;
    if (isSup0 && !isSuperiorUser(actor)) {
      return { ok: false, reason: 'cannot_modify_superior' };
    }
    if (isSup0) {
      // Superior user stays level 0, active, with full dev tools
      sup.active = true;
      sup.permissions = getDefaultPermissionsForCategory('superior');
      return { ok: true, entityType: 'supervisor', id: sup.id };
    }

    const nextLvl = targetLevel !== undefined ? Number(targetLevel) : Number(sup.level);
    // Demote Supervisor (L1/L2) -> Teacher (L3)
    if (nextLvl === 3) {
      const topCount = (state.supervisors || []).filter((x) => Number(x.level) === 1).length;
      if (Number(sup.level) === 1 && topCount <= 1) {
        return { ok: false, reason: 'cannot_demote_last_top_supervisor' };
      }
      state.supervisors = state.supervisors.filter((x) => x.id !== id);
      const newTeacher = {
        id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        level: 3,
        nameAr: sup.nameAr,
        nameEn: sup.nameEn,
        specialty: '',
        username: sup.username,
        password: sup.password,
        email: sup.email || '',
        whatsapp: sup.whatsapp || '',
        active: active !== undefined ? Boolean(active) : sup.active !== false,
        permissions: normalizeUserPermissions(permissions, 'teacher'),
      };
      state.teachers = state.teachers || [];
      state.teachers.push(newTeacher);
      if (circleId) {
        const cir = (state.circles || []).find((c) => c.id === circleId);
        if (cir) {
          cir.teacherIds = Array.from(new Set([...(cir.teacherIds || []), newTeacher.id]));
        }
      }
      return { ok: true, entityType: 'teacher', id: newTeacher.id, promotedOrDemoted: true };
    }

    const cleanLvl = nextLvl === 1 ? 1 : 2;
    const catId = cleanLvl === 1 ? 'top_supervisor' : 'regional_supervisor';
    if (Number(sup.level) === 1 && cleanLvl !== 1) {
      const topCount = (state.supervisors || []).filter((x) => Number(x.level) === 1).length;
      if (topCount <= 1) return { ok: false, reason: 'cannot_demote_last_top_supervisor' };
    }
    sup.level = cleanLvl;
    sup.regions = cleanLvl === 1
      ? [...ALL_REGION_IDS]
      : (Array.isArray(regions) && regions.length > 0 ? Array.from(new Set(regions.map(normalizeRegion))) : sup.regions || ['center']);
    if (active !== undefined) sup.active = Boolean(active);
    if (permissions !== undefined) {
      sup.permissions = normalizeUserPermissions(permissions, catId);
    } else {
      sup.permissions = normalizeUserPermissions(sup.permissions, catId);
    }
    return { ok: true, entityType: 'supervisor', id: sup.id };
  }

  if (entityType === 'teacher') {
    const tr = (state.teachers || []).find((x) => x.id === id);
    if (!tr) return { ok: false, reason: 'not_found' };
    const nextLvl = targetLevel !== undefined ? Number(targetLevel) : 3;

    // Promote Teacher (L3) -> Top Supervisor (L1) or Regional Supervisor (L2)
    if (nextLvl === 1 || nextLvl === 2) {
      const catId = nextLvl === 1 ? 'top_supervisor' : 'regional_supervisor';
      state.teachers = state.teachers.filter((x) => x.id !== id);
      const newSup = {
        id: `sup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        role: 'supervisor',
        level: nextLvl,
        nameAr: tr.nameAr,
        nameEn: tr.nameEn,
        username: tr.username,
        password: tr.password,
        regions: nextLvl === 1
          ? [...ALL_REGION_IDS]
          : (Array.isArray(regions) && regions.length > 0 ? Array.from(new Set(regions.map(normalizeRegion))) : ['center']),
        email: tr.email || '',
        whatsapp: tr.whatsapp || '',
        active: active !== undefined ? Boolean(active) : tr.active !== false,
        permissions: normalizeUserPermissions(permissions || getDefaultPermissionsForCategory(catId), catId),
      };
      state.supervisors = state.supervisors || [];
      state.supervisors.push(newSup);
      return { ok: true, entityType: 'supervisor', id: newSup.id, promotedOrDemoted: true };
    }

    if (active !== undefined) tr.active = Boolean(active);
    if (permissions !== undefined) {
      tr.permissions = normalizeUserPermissions(permissions, 'teacher');
    }
    if (circleId) {
      const cir = (state.circles || []).find((c) => c.id === circleId);
      if (cir) {
        cir.teacherIds = Array.from(new Set([...(cir.teacherIds || []), tr.id]));
      }
    }
    return { ok: true, entityType: 'teacher', id: tr.id };
  }

  if (entityType === 'student') {
    const st = (state.students || []).find((x) => x.id === id);
    if (!st) return { ok: false, reason: 'not_found' };
    if (active !== undefined) st.active = Boolean(active);
    if (circleId && (state.circles || []).some((c) => c.id === circleId)) {
      st.circleId = circleId;
    }
    if (permissions !== undefined) {
      st.permissions = normalizeUserPermissions(permissions, 'student');
    }
    return { ok: true, entityType: 'student', id: st.id };
  }

  return { ok: false, reason: 'invalid_entity' };
}

export function addTeacher(state, { nameAr, nameEn, specialty = '', username = '', password = '123', email = '', whatsapp = '', permissions = null }) {
  const teacher = {
    id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    level: 3,
    nameAr: nameAr.trim(),
    nameEn: (nameEn || nameAr).trim(),
    specialty: specialty.trim(),
    username: username.trim() || slugifyUser(nameEn || nameAr, `teacher${state.teachers.length + 1}`),
    password: String(password || '123').trim(),
    email: String(email || '').trim(),
    whatsapp: String(whatsapp || '').trim(),
    active: true,
    permissions: normalizeUserPermissions(permissions, 'teacher'),
  };
  state.teachers.push(teacher);
  return teacher;
}

export function updateTeacher(state, id, { nameAr, nameEn, specialty = '', username, password, email, whatsapp }) {
  const t = state.teachers.find((x) => x.id === id);
  if (!t) return null;
  t.nameAr = nameAr.trim();
  t.nameEn = (nameEn || nameAr).trim();
  t.specialty = specialty.trim();
  if (username !== undefined && username.trim()) t.username = username.trim();
  if (password !== undefined && String(password).trim()) t.password = String(password).trim();
  if (email !== undefined) t.email = String(email).trim();
  if (whatsapp !== undefined) t.whatsapp = String(whatsapp).trim();
  state.circles.forEach((c) => {
    if (c.teacherId === id) {
      c.teacherAr = t.nameAr;
      c.teacherEn = t.nameEn;
    }
  });
  return t;
}

export function deleteTeacher(state, id) {
  state.teachers = state.teachers.filter((t) => t.id !== id);
  state.circles.forEach((c) => {
    if (c.teacherId === id) {
      c.teacherId = '';
      c.teacherAr = '';
      c.teacherEn = '';
    }
    if (Array.isArray(c.teacherIds)) {
      c.teacherIds = c.teacherIds.filter((tid) => tid !== id);
    }
    if (c.subgroupTeachers) {
      for (const k of Object.keys(c.subgroupTeachers)) {
        if (c.subgroupTeachers[k] === id) c.subgroupTeachers[k] = c.teacherId || '';
      }
    }
  });
}

export function addCircle(state, { nameAr, nameEn, teacherId = '', region = 'center' }) {
  const teacher = state.teachers.find((t) => t.id === teacherId);
  const tid = teacher ? teacher.id : '';
  const circle = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    nameAr: nameAr.trim(),
    nameEn: (nameEn || nameAr).trim(),
    region: normalizeRegion(region),
    teacherId: tid,
    teacherIds: tid ? [tid] : [],
    subgroupTeachers: { primary: tid, intermediate: tid, secondary_uni: tid },
    teacherAr: teacher ? teacher.nameAr : '',
    teacherEn: teacher ? teacher.nameEn : '',
  };
  state.circles.push(circle);
  return circle;
}

export function updateCircle(state, id, { nameAr, nameEn, teacherId = '', region }) {
  const c = state.circles.find((x) => x.id === id);
  if (!c) return null;
  const teacher = state.teachers.find((t) => t.id === teacherId);
  const tid = teacher ? teacher.id : '';
  c.nameAr = nameAr.trim();
  c.nameEn = (nameEn || nameAr).trim();
  if (region !== undefined) c.region = normalizeRegion(region);
  c.teacherId = tid;
  c.teacherAr = teacher ? teacher.nameAr : '';
  c.teacherEn = teacher ? teacher.nameEn : '';
  c.teacherIds = Array.from(new Set([...(c.teacherIds || []), ...(tid ? [tid] : [])]));
  c.subgroupTeachers = c.subgroupTeachers || { primary: tid, intermediate: tid, secondary_uni: tid };
  return c;
}

export function deleteCircle(state, id) {
  const remaining = state.circles.filter((c) => c.id !== id);
  const affectedStudents = state.students.filter((s) => s.circleId === id);

  if (remaining.length === 0 && affectedStudents.length > 0) {
    return { ok: false, reassignedCount: 0, reason: 'last_circle_has_students' };
  }

  state.circles = remaining;
  if (affectedStudents.length > 0 && remaining.length > 0) {
    const fallbackId = remaining[0].id;
    affectedStudents.forEach((s) => {
      s.circleId = fallbackId;
    });
  }
  return { ok: true, reassignedCount: affectedStudents.length };
}

/**
 * Assigns a subgroup (`primary` | `intermediate` | `secondary_uni`) inside a circle to a teacher.
 * Allowed for Level 1 Top Supervisors, Level 2 Regional Supervisors (for their region),
 * AND any Level 3 Teacher who belongs to that SAME circle!
 */
export function assignSubgroupTeacher(state, circleId, stageId, teacherId, actorUser = null) {
  const circle = (state.circles || []).find((c) => c.id === circleId);
  if (!circle) return { ok: false, reason: 'circle_not_found' };
  if (actorUser) {
    const allowed =
      isTopSupervisor(actorUser) ||
      (isRegionalSupervisor(actorUser) && canManageCircle(state, actorUser, circleId)) ||
      (actorUser.role === 'teacher' && isTeacherInCircle(circle, actorUser.id));
    if (!allowed) return { ok: false, reason: 'forbidden' };
  }
  const stage = ['primary', 'intermediate', 'secondary_uni'].includes(stageId) ? stageId : 'primary';
  const teacher = (state.teachers || []).find((t) => t.id === teacherId);
  circle.subgroupTeachers = circle.subgroupTeachers || { primary: circle.teacherId || '', intermediate: circle.teacherId || '', secondary_uni: circle.teacherId || '' };
  circle.subgroupTeachers[stage] = teacher ? teacher.id : '';
  const ids = new Set(circle.teacherIds || []);
  if (circle.teacherId) ids.add(circle.teacherId);
  if (teacher) ids.add(teacher.id);
  Object.values(circle.subgroupTeachers).forEach((tid) => { if (tid) ids.add(tid); });
  circle.teacherIds = Array.from(ids);
  return { ok: true, circle };
}

/**
 * Moves a student between subgroups (`primary` / `intermediate` / `secondary_uni`) inside the SAME circle.
 * Allowed for Level 1, Level 2 (in region), and Level 3 teachers belonging to that same circle.
 */
export function moveStudentSubgroup(state, studentId, newStage, actorUser = null) {
  const st = (state.students || []).find((x) => x.id === studentId);
  if (!st) return { ok: false, reason: 'student_not_found' };
  if (actorUser && !canEditStudentProgress(state, actorUser, studentId)) {
    return { ok: false, reason: 'forbidden' };
  }
  if (!['primary', 'intermediate', 'secondary_uni'].includes(newStage)) {
    return { ok: false, reason: 'invalid_stage' };
  }
  st.stage = newStage;
  return { ok: true, student: st };
}

/**
 * Moves a student from one circle to another.
 * Allowed ONLY for Level 1 Top Supervisors and Level 2 Regional Supervisors (for circles in their region).
 * Level 3 Teachers CANNOT move students across circles directly — they submit a request to their Supervisor!
 */
export function moveStudentCircle(state, studentId, targetCircleId, actorUser = null) {
  const st = (state.students || []).find((x) => x.id === studentId);
  const target = (state.circles || []).find((c) => c.id === targetCircleId);
  if (!st || !target) return { ok: false, reason: 'not_found' };
  if (actorUser) {
    if (isTopSupervisor(actorUser)) {
      // Full permission
    } else if (isRegionalSupervisor(actorUser)) {
      const canFrom = canManageCircle(state, actorUser, st.circleId);
      const canTo = canManageCircle(state, actorUser, targetCircleId);
      if (!canFrom && !canTo) return { ok: false, reason: 'forbidden_region' };
    } else {
      return { ok: false, reason: 'forbidden_role' };
    }
  }
  st.circleId = targetCircleId;
  return { ok: true, student: st };
}

export function addStudent(
  state,
  {
    nameAr,
    nameEn,
    circleId,
    stage = 'primary',
    currentJuz = 30,
    username = '',
    password = '123',
    email = '',
    whatsapp = '',
    parentEmail = '',
    parentWhatsapp = '',
  }
) {
  const student = {
    id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    nameAr: nameAr.trim(),
    nameEn: (nameEn || nameAr).trim(),
    circleId: circleId || state.circles[0]?.id || '',
    stage: stage || 'primary',
    username: username.trim() || slugifyUser(nameEn || nameAr, `student${state.students.length + 1}`),
    password: String(password || '123').trim(),
    email: String(email || '').trim(),
    whatsapp: String(whatsapp || '').trim(),
    parentEmail: String(parentEmail || '').trim(),
    parentWhatsapp: String(parentWhatsapp || '').trim(),
    completedJuz: [],
    currentJuz: Number(currentJuz) || 30,
    currentJuzBasePages: 0,
    lastRecitationPage: 0,
    lastRecitationSurah: 0,
    mushafMistakes: {},
  };
  state.students.push(student);
  return student;
}

export function updateStudent(
  state,
  id,
  { nameAr, nameEn, circleId, stage, currentJuz, username, password, email, whatsapp, parentEmail, parentWhatsapp }
) {
  const st = state.students.find((x) => x.id === id);
  if (!st) return null;
  st.nameAr = nameAr.trim();
  st.nameEn = (nameEn || nameAr).trim();
  if (circleId !== undefined) st.circleId = circleId;
  if (stage) st.stage = stage;
  st.currentJuz = Number(currentJuz) || st.currentJuz;
  if (username !== undefined && username.trim()) st.username = username.trim();
  if (password !== undefined && String(password).trim()) st.password = String(password).trim();
  if (email !== undefined) st.email = String(email).trim();
  if (whatsapp !== undefined) st.whatsapp = String(whatsapp).trim();
  if (parentEmail !== undefined) st.parentEmail = String(parentEmail).trim();
  if (parentWhatsapp !== undefined) st.parentWhatsapp = String(parentWhatsapp).trim();
  return st;
}

export function deleteStudent(state, id, { reason = '', summary = null } = {}) {
  const st = state.students.find((s) => s.id === id);
  if (!st) return null;

  const circle = state.circles.find((c) => c.id === st.circleId);
  const studentSessions = state.sessions.filter((s) => s.studentId === id);
  const studentExams = (state.exams || []).filter((e) => e.studentId === id);
  const studentAttendance = state.attendance.filter((a) => a.studentId === id);
  const removedSessionIds = new Set(studentSessions.map((s) => s.id));

  const archiveRecord = {
    archiveId: `arch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    archivedAt: new Date().toISOString(),
    reason: String(reason || '').trim(),
    circleNameAr: circle?.nameAr || '',
    circleNameEn: circle?.nameEn || '',
    student: {
      ...st,
      completedJuz: [...(st.completedJuz || [])],
      mushafMistakes: normalizeStudentMistakesMap(st.mushafMistakes),
    },
    sessions: studentSessions.map((s) => ({
      ...s,
      mistakes: { ...(s.mistakes || {}) },
      markedAyahs: s.markedAyahs && typeof s.markedAyahs === 'object' ? { ...s.markedAyahs } : {},
      ayahErrors: Array.isArray(s.ayahErrors) ? s.ayahErrors.map((e) => ({ ...e })) : [],
    })),
    exams: studentExams.map((e) => ({ ...e })),
    attendance: studentAttendance.map((a) => ({ ...a })),
    summary: summary || {
      overallMasteryScore: 0,
      completedJuzCount: (st.completedJuz || []).length,
      points: 0,
      sessionsCount: studentSessions.length,
    },
  };

  state.archivedStudents = [archiveRecord, ...(state.archivedStudents || [])];
  state.students = state.students.filter((s) => s.id !== id);
  state.sessions = state.sessions.filter((s) => s.studentId !== id);
  state.exams = (state.exams || []).filter((e) => e.studentId !== id);
  state.attendance = state.attendance.filter((a) => a.studentId !== id);
  state.syncQueue = (state.syncQueue || []).filter((q) => !removedSessionIds.has(q.payloadId));
  return archiveRecord;
}

export function restoreArchivedStudent(state, archiveId) {
  const idx = (state.archivedStudents || []).findIndex((a) => a.archiveId === archiveId);
  if (idx < 0) return null;
  const record = state.archivedStudents[idx];

  const circleExists = state.circles.some((c) => c.id === record.student.circleId);
  const restoredStudent = {
    ...record.student,
    circleId: circleExists ? record.student.circleId : state.circles[0]?.id || '',
    stage: record.student.stage || 'primary',
    completedJuz: [...(record.student.completedJuz || [])],
    lastRecitationPage: Number(record.student.lastRecitationPage) || 0,
    lastRecitationSurah: Number(record.student.lastRecitationSurah) || 0,
    mushafMistakes: normalizeStudentMistakesMap(record.student.mushafMistakes),
  };

  state.students.push(restoredStudent);
  state.sessions = [...(record.sessions || []), ...state.sessions];
  state.exams = [...(record.exams || []), ...(state.exams || [])];
  state.attendance = [...(record.attendance || []), ...state.attendance];
  state.archivedStudents.splice(idx, 1);
  return restoredStudent;
}

export function permanentlyDeleteArchivedStudent(state, archiveId) {
  state.archivedStudents = (state.archivedStudents || []).filter((a) => a.archiveId !== archiveId);
}

// -------- Exams & Assessments (Enforces Same-Circle RBAC) --------

export function addExam(state, { studentId, title, juz = 30, type = 'juz_exam', score = 100, maxScore = 100, date = '', notes = '' }, actorUser = null) {
  const st = (state.students || []).find((x) => x.id === studentId);
  if (!st) return { ok: false, reason: 'student_not_found' };
  if (actorUser && !canEditStudentProgress(state, actorUser, studentId)) {
    return { ok: false, reason: 'forbidden_different_circle' };
  }
  const numScore = Math.max(0, Math.min(Number(maxScore) || 100, Number(score) || 0));
  const numMax = Math.max(1, Number(maxScore) || 100);
  const pct = Math.round((numScore / numMax) * 100);
  const exam = {
    id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    studentId,
    circleId: st.circleId,
    date: date || new Date().toISOString().slice(0, 10),
    title: String(title || '').trim() || `اختبار الجزء ${juz}`,
    juz: Number(juz) || st.currentJuz || 30,
    type: ['juz_exam', 'surah_exam', 'cumulative'].includes(type) ? type : 'juz_exam',
    score: numScore,
    maxScore: numMax,
    percent: pct,
    passed: pct >= 70,
    examinerId: actorUser?.id || '',
    examinerNameAr: actorUser?.nameAr || '',
    examinerNameEn: actorUser?.nameEn || '',
    notes: String(notes || '').trim(),
  };
  state.exams = [exam, ...(state.exams || [])];
  return { ok: true, exam };
}

export function deleteExam(state, examId, actorUser = null) {
  const ex = (state.exams || []).find((x) => x.id === examId);
  if (!ex) return { ok: false, reason: 'not_found' };
  if (actorUser && !canEditStudentProgress(state, actorUser, ex.studentId)) {
    return { ok: false, reason: 'forbidden_different_circle' };
  }
  state.exams = (state.exams || []).filter((x) => x.id !== examId);
  return { ok: true };
}

// -------- Teacher-to-Supervisor Requests Workflow --------

export function createSupervisorRequest(
  state,
  { type = 'transfer_student', circleId = '', studentId = '', targetCircleId = '', message = '' },
  actorUser
) {
  const circle = (state.circles || []).find((c) => c.id === circleId) ||
    (studentId ? (state.circles || []).find((c) => c.id === (state.students || []).find((s) => s.id === studentId)?.circleId) : null);
  const req = {
    id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: ['transfer_student', 'new_circle', 'archive_student', 'general'].includes(type) ? type : 'general',
    fromTeacherId: actorUser?.id || '',
    fromTeacherNameAr: actorUser?.nameAr || '',
    fromTeacherNameEn: actorUser?.nameEn || '',
    circleId: circle?.id || circleId || '',
    region: normalizeRegion(circle?.region || 'center'),
    studentId: studentId || '',
    targetCircleId: targetCircleId || '',
    message: String(message || '').trim(),
    status: 'pending',
    createdAt: new Date().toISOString(),
    resolvedAt: '',
    resolvedByName: '',
    responseNote: '',
  };
  state.requests = [req, ...(state.requests || [])];
  return req;
}

export function resolveSupervisorRequest(state, requestId, decision, responseNote = '', actorUser = null) {
  const req = (state.requests || []).find((r) => r.id === requestId);
  if (!req) return { ok: false, reason: 'not_found' };
  if (actorUser) {
    if (isTopSupervisor(actorUser)) {
      // Allowed
    } else if (isRegionalSupervisor(actorUser)) {
      const allowed = new Set((actorUser.regions || []).map(normalizeRegion));
      if (!allowed.has(normalizeRegion(req.region))) return { ok: false, reason: 'forbidden_region' };
    } else {
      return { ok: false, reason: 'forbidden' };
    }
  }
  req.status = decision === 'approved' ? 'approved' : 'rejected';
  req.resolvedAt = new Date().toISOString();
  req.resolvedByName = actorUser?.nameAr || actorUser?.nameEn || '';
  req.responseNote = String(responseNote || '').trim();

  // Auto-execute transfer request upon approval
  if (req.status === 'approved' && req.type === 'transfer_student' && req.studentId && req.targetCircleId) {
    moveStudentCircle(state, req.studentId, req.targetCircleId, actorUser);
  }
  return { ok: true, request: req };
}

// -------- Student Mushaf Page & Mistake Persistence --------

/**
 * Records a student's latest recited page/surah and persists per-ayah marked mistakes on their profile.
 * Returns a normalized array of ayah error records to also attach to the session history entry.
 */
export function recordStudentMushafMistakes(
  state,
  studentId,
  { surahNum = 0, page = 0, startPage = 0, endPage = 0, date = '', sessionId = '', markedAyahs = {}, ayahPages = {} } = {}
) {
  const st = (state.students || []).find((x) => x.id === studentId);
  const resolvedPage = Number(endPage || page || startPage) || st?.lastRecitationPage || 0;
  const resolvedSurah = Number(surahNum) || st?.lastRecitationSurah || 0;
  const ayahErrors = [];
  const entries = markedAyahs && typeof markedAyahs === 'object' ? Object.entries(markedAyahs) : [];

  if (st) {
    if (resolvedPage > 0) st.lastRecitationPage = resolvedPage;
    if (resolvedSurah > 0) st.lastRecitationSurah = resolvedSurah;
    st.mushafMistakes = normalizeStudentMistakesMap(st.mushafMistakes);
  }

  entries.forEach(([key, type]) => {
    if (!type) return;
    const [sStr, aStr] = String(key).split(':');
    const sNum = Number(sStr) || resolvedSurah || 1;
    const aNum = Number(aStr) || 1;
    const pNum = Number(ayahPages?.[key] || endPage || page || startPage || resolvedPage) || 1;
    ayahErrors.push({ key, surahNum: sNum, ayahNum: aNum, page: pNum, type });

    if (st) {
      const pKey = String(pNum);
      if (!st.mushafMistakes[pKey]) st.mushafMistakes[pKey] = {};
      const prev = st.mushafMistakes[pKey][key];
      st.mushafMistakes[pKey][key] = {
        surahNum: sNum,
        ayahNum: aNum,
        page: pNum,
        type,
        count: (Number(prev?.count) || 0) + 1,
        lastDate: String(date || new Date().toISOString().slice(0, 10)),
        sessionId: String(sessionId || prev?.sessionId || ''),
      };
    }
  });

  return ayahErrors;
}

/**
 * Clears a resolved/mastered Ayah mistake from the student's permanent Mushaf profile.
 */
export function clearStudentMushafMistake(state, studentId, pageNum, ayahKey) {
  const st = (state.students || []).find((x) => x.id === studentId);
  if (!st || !st.mushafMistakes || !ayahKey) return false;
  let removed = false;
  if (pageNum !== null && pageNum !== undefined && pageNum !== '') {
    const pKey = String(pageNum);
    if (st.mushafMistakes[pKey] && st.mushafMistakes[pKey][ayahKey]) {
      delete st.mushafMistakes[pKey][ayahKey];
      if (Object.keys(st.mushafMistakes[pKey]).length === 0) {
        delete st.mushafMistakes[pKey];
      }
      removed = true;
    }
  } else {
    Object.keys(st.mushafMistakes).forEach((pKey) => {
      if (st.mushafMistakes[pKey]?.[ayahKey]) {
        delete st.mushafMistakes[pKey][ayahKey];
        if (Object.keys(st.mushafMistakes[pKey]).length === 0) {
          delete st.mushafMistakes[pKey];
        }
        removed = true;
      }
    });
  }
  return removed;
}

/**
 * Returns a student's saved Mushaf mistakes grouped by page number (ascending).
 */
export function getStudentMistakePages(student) {
  const map = normalizeStudentMistakesMap(student?.mushafMistakes);
  return Object.entries(map)
    .map(([pKey, entries]) => {
      const mistakes = Object.entries(entries)
        .map(([key, val]) => ({ key, ...val }))
        .sort((a, b) => a.surahNum - b.surahNum || a.ayahNum - b.ayahNum);
      return {
        page: Number(pKey) || 1,
        count: mistakes.length,
        mistakes,
      };
    })
    .filter((g) => g.count > 0)
    .sort((a, b) => a.page - b.page);
}

// -------- Persistent Storage (IndexedDB v2 + Rolling 14-Day Snapshots + File Handle Store) --------

function openIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        if (!db.objectStoreNames.contains(BACKUP_STORE_NAME)) db.createObjectStore(BACKUP_STORE_NAME);
        if (!db.objectStoreNames.contains(FILE_HANDLE_STORE_NAME)) db.createObjectStore(FILE_HANDLE_STORE_NAME);
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          try { db.close(); } catch {}
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
}

export async function requestPersistentStorage() {
  const result = { supported: false, persisted: false, usage: 0, quota: 0 };
  try {
    if (typeof navigator !== 'undefined' && navigator.storage) {
      result.supported = true;
      if (typeof navigator.storage.persisted === 'function') {
        result.persisted = await navigator.storage.persisted();
      }
      if (!result.persisted && typeof navigator.storage.persist === 'function') {
        result.persisted = await navigator.storage.persist();
      }
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        result.usage = Number(est?.usage) || 0;
        result.quota = Number(est?.quota) || 0;
      }
    }
  } catch {}
  return result;
}

export async function loadState() {
  try {
    const db = await openIDB();
    const data = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get('state');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (data && data.students) return normalizeState(data);
  } catch {}

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.students) return normalizeState(parsed);
    }
  } catch {}

  const seed = createSeedState();
  await saveState(seed, { preserveMeta: true });
  return seed;
}

export async function saveState(state, { preserveMeta = false } = {}) {
  if (!state) return;
  const nowIso = new Date().toISOString();
  const todayKey = nowIso.slice(0, 10);
  if (!preserveMeta) {
    state.isDemoSeed = false;
    state.updatedAt = nowIso;
    state.revision = (Number(state.revision) || 0) + 1;
  } else {
    state.updatedAt = state.updatedAt || nowIso;
    state.revision = Number.isFinite(Number(state.revision)) ? Number(state.revision) : 0;
  }
  state.version = 6;

  let jsonStr = '';
  try {
    jsonStr = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, jsonStr);
  } catch {}

  try {
    const db = await openIDB();
    const storeNames = db.objectStoreNames.contains(BACKUP_STORE_NAME)
      ? [STORE_NAME, BACKUP_STORE_NAME]
      : [STORE_NAME];

    await new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, 'state');

      if (storeNames.includes(BACKUP_STORE_NAME)) {
        const backupStore = tx.objectStore(BACKUP_STORE_NAME);
        const snapshot = jsonStr ? JSON.parse(jsonStr) : { ...state };
        backupStore.put(
          {
            date: todayKey,
            savedAt: nowIso,
            revision: state.revision,
            studentsCount: (state.students || []).length,
            sessionsCount: (state.sessions || []).length,
            sizeBytes: jsonStr ? jsonStr.length : 0,
            state: snapshot,
          },
          todayKey
        );

        const keysReq = backupStore.getAllKeys();
        keysReq.onsuccess = () => {
          const keys = (keysReq.result || []).slice().sort().reverse();
          keys.slice(14).forEach((oldKey) => {
            try { backupStore.delete(oldKey); } catch {}
          });
        };
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function listDailySnapshots() {
  try {
    const db = await openIDB();
    if (!db.objectStoreNames.contains(BACKUP_STORE_NAME)) return [];
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction(BACKUP_STORE_NAME, 'readonly');
      const req = tx.objectStore(BACKUP_STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    return (rows || [])
      .map((r) => ({
        date: r.date,
        savedAt: r.savedAt,
        revision: Number(r.revision) || 1,
        studentsCount: Number(r.studentsCount ?? r.state?.students?.length) || 0,
        sessionsCount: Number(r.sessionsCount ?? r.state?.sessions?.length) || 0,
        sizeBytes: Number(r.sizeBytes) || 0,
      }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  } catch {
    return [];
  }
}

export async function loadDailySnapshot(dateKey) {
  try {
    const db = await openIDB();
    if (!db.objectStoreNames.contains(BACKUP_STORE_NAME)) return null;
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(BACKUP_STORE_NAME, 'readonly');
      const req = tx.objectStore(BACKUP_STORE_NAME).get(dateKey);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (record?.state) {
      return { ...record, state: normalizeState(record.state) };
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveDbFileHandle(handle, fileName = '') {
  try {
    const db = await openIDB();
    if (!db.objectStoreNames.contains(FILE_HANDLE_STORE_NAME)) return false;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(FILE_HANDLE_STORE_NAME, 'readwrite');
      tx.objectStore(FILE_HANDLE_STORE_NAME).put(
        { handle, fileName: fileName || handle?.name || 'itqan-database.json', savedAt: new Date().toISOString() },
        'primary_db_file'
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function loadDbFileHandle() {
  try {
    const db = await openIDB();
    if (!db.objectStoreNames.contains(FILE_HANDLE_STORE_NAME)) return null;
    const rec = await new Promise((resolve, reject) => {
      const tx = db.transaction(FILE_HANDLE_STORE_NAME, 'readonly');
      const req = tx.objectStore(FILE_HANDLE_STORE_NAME).get('primary_db_file');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    return rec || null;
  } catch {
    return null;
  }
}

export async function clearDbFileHandle() {
  try {
    const db = await openIDB();
    if (!db.objectStoreNames.contains(FILE_HANDLE_STORE_NAME)) return false;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(FILE_HANDLE_STORE_NAME, 'readwrite');
      tx.objectStore(FILE_HANDLE_STORE_NAME).delete('primary_db_file');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export function enqueueOfflineAction(state, actionType, payload) {
  const entry = {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    actionType,
    payloadId: payload.id,
    createdAt: new Date().toISOString(),
  };
  state.syncQueue = [...(state.syncQueue || []), entry];
  return entry;
}

export function flushSyncQueue(state) {
  const count = (state.syncQueue || []).length;
  if (count === 0) return 0;
  state.sessions = state.sessions.map((s) => (s.syncStatus === 'queued' ? { ...s, syncStatus: 'synced' } : s));
  state.attendance = state.attendance.map((a) => (a.syncStatus === 'queued' ? { ...a, syncStatus: 'synced' } : a));
  state.syncQueue = [];
  state.lastSyncedAt = new Date().toISOString();
  return count;
}
