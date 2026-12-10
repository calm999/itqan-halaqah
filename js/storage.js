// Offline-first storage layer: IndexedDB primary with localStorage fallback + sync outbox + 3-level auth + RBAC + CRUD + exams + requests + archive

const STORAGE_KEY = 'itqan_halaqah_state_v1';
const DB_NAME = 'itqan_halaqah_db';
const STORE_NAME = 'app_state';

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
  const supervisors = DEFAULT_SUPERVISORS.map((s) => ({ ...s, regions: [...s.regions] }));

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

  return {
    version: 5,
    supervisor: { ...DEFAULT_SUPERVISOR },
    supervisors,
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
    lastSyncedAt: new Date().toISOString(),
  };
}

function slugifyUser(name, fallback) {
  const clean = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 14);
  return clean || fallback;
}

/**
 * Migrates older persisted v1..v4 state cleanly into v5 (3 Level-1 supervisors, regions, subgroup teachers, exams, requests, contacts).
 */
export function normalizeState(state) {
  if (!state) return createSeedState();
  state.supervisor = state.supervisor || { ...DEFAULT_SUPERVISOR };

  // Ensure the 3 primary Level 1 Top Supervisors (Ali954, Ali522, Ali999) exist
  if (!Array.isArray(state.supervisors) || state.supervisors.length === 0) {
    state.supervisors = DEFAULT_SUPERVISORS.map((s) => ({ ...s, regions: [...s.regions] }));
  } else {
    state.supervisors = state.supervisors.map((s) => ({
      ...s,
      role: 'supervisor',
      level: Number(s.level) === 2 ? 2 : 1,
      regions: Array.isArray(s.regions) && s.regions.length > 0 ? s.regions.map(normalizeRegion) : [...ALL_REGION_IDS],
      email: s.email || '',
      whatsapp: s.whatsapp || '',
    }));
    for (const defSup of DEFAULT_SUPERVISORS) {
      if (!state.supervisors.some((x) => String(x.username || '').trim().toLowerCase() === defSup.username.toLowerCase())) {
        state.supervisors.push({ ...defSup, regions: [...defSup.regions] });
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

  state.students = (state.students || []).map((s, idx) => ({
    ...s,
    stage: s.stage || 'primary',
    username: s.username || slugifyUser(s.nameEn, `student${idx + 1}`),
    password: s.password || '123',
    email: s.email || '',
    whatsapp: s.whatsapp || '',
    parentEmail: s.parentEmail || '',
    parentWhatsapp: s.parentWhatsapp || '',
  }));

  state.sessions = state.sessions || [];
  state.exams = state.exams || [];
  state.requests = state.requests || [];
  state.reportLogs = state.reportLogs || [];
  state.attendance = state.attendance || [];
  state.archivedStudents = state.archivedStudents || [];
  state.syncQueue = state.syncQueue || [];
  state.version = 5;
  return state;
}

// -------- Role & Permission Helpers --------

export function isTopSupervisor(authUser) {
  return authUser?.role === 'supervisor' && Number(authUser.level || 1) === 1;
}

export function isRegionalSupervisor(authUser) {
  return authUser?.role === 'supervisor' && Number(authUser.level) === 2;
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
    const circle = (state.circles || []).find((c) => c.id === student.circleId);
    // Teacher can record/edit progress of ANY subgroup inside their SAME circle (even if subgroup teacher is absent),
    // but NEVER for a student in a DIFFERENT circle!
    return isTeacherInCircle(circle, authUser.id);
  }
  return false;
}

// -------- Authentication & Role Scoping --------

/**
 * Authenticates Level 1 Top Supervisors (Ali954/777, Ali522/777, Ali999/777 + legacy `ali ali`/777),
 * Level 2 Regional Supervisors, Level 3 Teachers, or Students.
 */
export function authenticateUser(state, usernameInput, passwordInput) {
  const uname = String(usernameInput || '').trim().toLowerCase();
  const pwd = String(passwordInput || '').trim();
  if (!uname || !pwd) return null;

  const supList = Array.isArray(state.supervisors) && state.supervisors.length > 0 ? state.supervisors : DEFAULT_SUPERVISORS;
  const matchedSup = supList.find(
    (s) => String(s.username || '').trim().toLowerCase() === uname && String(s.password || '') === pwd
  );
  if (matchedSup) {
    return {
      role: 'supervisor',
      level: Number(matchedSup.level) === 2 ? 2 : 1,
      id: matchedSup.id,
      username: matchedSup.username,
      nameAr: matchedSup.nameAr,
      nameEn: matchedSup.nameEn,
      regions: Array.isArray(matchedSup.regions) ? [...matchedSup.regions] : [...ALL_REGION_IDS],
      email: matchedSup.email || '',
      whatsapp: matchedSup.whatsapp || '',
    };
  }

  // Backward-compatible legacy alias (`ali ali` / `777`)
  const legacySup = state.supervisor || DEFAULT_SUPERVISOR;
  if (uname === String(legacySup.username).trim().toLowerCase() && pwd === String(legacySup.password)) {
    return {
      role: 'supervisor',
      level: 1,
      id: legacySup.id || 'sup_954',
      username: legacySup.username,
      nameAr: legacySup.nameAr,
      nameEn: legacySup.nameEn,
      regions: [...ALL_REGION_IDS],
      email: legacySup.email || 'ali954@itqan.org',
      whatsapp: legacySup.whatsapp || '+966500000954',
    };
  }

  const teacher = (state.teachers || []).find(
    (t) => String(t.username || '').trim().toLowerCase() === uname && String(t.password || '') === pwd
  );
  if (teacher) {
    return {
      role: 'teacher',
      level: 3,
      id: teacher.id,
      username: teacher.username,
      nameAr: teacher.nameAr,
      nameEn: teacher.nameEn,
      email: teacher.email || '',
      whatsapp: teacher.whatsapp || '',
    };
  }

  const student = (state.students || []).find(
    (s) => String(s.username || '').trim().toLowerCase() === uname && String(s.password || '') === pwd
  );
  if (student) {
    return {
      role: 'student',
      level: 4,
      id: student.id,
      username: student.username,
      nameAr: student.nameAr,
      nameEn: student.nameEn,
      email: student.email || '',
      whatsapp: student.whatsapp || '',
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

export function addSupervisor(state, { level = 2, nameAr, nameEn, username = '', password = '777', regions = ['center'], email = '', whatsapp = '' }) {
  state.supervisors = state.supervisors || [];
  const lvl = Number(level) === 1 ? 1 : 2;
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
  };
  state.supervisors.push(sup);
  return sup;
}

export function updateSupervisor(state, id, { level, nameAr, nameEn, username, password, regions, email, whatsapp }) {
  const sup = (state.supervisors || []).find((x) => x.id === id);
  if (!sup) return null;
  if (nameAr !== undefined) sup.nameAr = String(nameAr).trim();
  if (nameEn !== undefined) sup.nameEn = String(nameEn).trim();
  if (level !== undefined) sup.level = Number(level) === 1 ? 1 : 2;
  if (username !== undefined && String(username).trim()) sup.username = String(username).trim();
  if (password !== undefined && String(password).trim()) sup.password = String(password).trim();
  if (sup.level === 1) {
    sup.regions = [...ALL_REGION_IDS];
  } else if (Array.isArray(regions) && regions.length > 0) {
    sup.regions = Array.from(new Set(regions.map(normalizeRegion)));
  }
  if (email !== undefined) sup.email = String(email).trim();
  if (whatsapp !== undefined) sup.whatsapp = String(whatsapp).trim();
  return sup;
}

export function deleteSupervisor(state, id) {
  const target = (state.supervisors || []).find((x) => x.id === id);
  if (!target) return { ok: false, reason: 'not_found' };
  const topCount = (state.supervisors || []).filter((x) => Number(x.level) === 1).length;
  if (Number(target.level) === 1 && topCount <= 1) {
    return { ok: false, reason: 'cannot_delete_last_top_supervisor' };
  }
  state.supervisors = state.supervisors.filter((x) => x.id !== id);
  return { ok: true };
}

export function addTeacher(state, { nameAr, nameEn, specialty = '', username = '', password = '123', email = '', whatsapp = '' }) {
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
    student: { ...st, completedJuz: [...(st.completedJuz || [])] },
    sessions: studentSessions.map((s) => ({ ...s, mistakes: { ...(s.mistakes || {}) } })),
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

function openIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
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
  await saveState(seed);
  return seed;
}

export async function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  try {
    const db = await openIDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, 'state');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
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
