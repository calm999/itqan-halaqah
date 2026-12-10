// Offline-first storage layer: IndexedDB primary with localStorage fallback + sync outbox + auth + CRUD + archive

const STORAGE_KEY = 'itqan_halaqah_state_v1';
const DB_NAME = 'itqan_halaqah_db';
const STORE_NAME = 'app_state';

function daysAgoIso(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export const DEFAULT_SUPERVISOR = Object.freeze({
  id: 'sup_1',
  role: 'supervisor',
  username: 'ali ali',
  password: '777',
  nameAr: 'علي علي',
  nameEn: 'Ali Ali',
});

export function createSeedState() {
  const teachers = [
    {
      id: 't1',
      nameAr: 'الشيخ عبد الله المنصور',
      nameEn: 'Sheikh Abdullah Al-Mansour',
      specialty: 'إجازة برواية حفص',
      username: 'abdullah',
      password: '123',
    },
    {
      id: 't2',
      nameAr: 'الأستاذة فاطمة الزهراني',
      nameEn: 'Ustadha Fatimah Al-Zahrani',
      specialty: 'إجازة في التجويد والقراءات',
      username: 'fatimah',
      password: '123',
    },
  ];

  const circles = [
    {
      id: 'c1',
      nameAr: 'حلقة أبي بكر الصديق',
      nameEn: 'Abu Bakr As-Siddiq Circle',
      teacherId: 't1',
      teacherAr: teachers[0].nameAr,
      teacherEn: teachers[0].nameEn,
    },
    {
      id: 'c2',
      nameAr: 'حلقة خديجة بنت خويلد',
      nameEn: 'Khadijah bint Khuwaylid Circle',
      teacherId: 't2',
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
    version: 4,
    supervisor: { ...DEFAULT_SUPERVISOR },
    teachers,
    circles,
    students,
    sessions,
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
 * Migrates older persisted v1/v2/v3 state cleanly into v4 (supervisor account + teacher/student logins).
 */
export function normalizeState(state) {
  if (!state) return createSeedState();
  state.supervisor = state.supervisor || { ...DEFAULT_SUPERVISOR };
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
          nameAr: c.teacherAr || c.teacherEn,
          nameEn: c.teacherEn || c.teacherAr,
          specialty: '',
          username: slugifyUser(c.teacherEn, `teacher${idx + 1}`),
          password: '123',
        });
        c.teacherId = tid;
      } else {
        c.teacherId = '';
      }
    });
  } else {
    state.teachers = state.teachers.map((t, idx) => ({
      ...t,
      username: t.username || slugifyUser(t.nameEn, `teacher${idx + 1}`),
      password: t.password || '123',
    }));
  }
  state.circles = state.circles || [];
  state.students = (state.students || []).map((s, idx) => ({
    ...s,
    stage: s.stage || 'primary',
    username: s.username || slugifyUser(s.nameEn, `student${idx + 1}`),
    password: s.password || '123',
  }));
  state.sessions = state.sessions || [];
  state.attendance = state.attendance || [];
  state.archivedStudents = state.archivedStudents || [];
  state.syncQueue = state.syncQueue || [];
  state.version = 4;
  return state;
}

// -------- Authentication & Role Scoping --------

/**
 * Authenticates Supervisor (`ali ali` / `777`), Teachers, or Students.
 */
export function authenticateUser(state, usernameInput, passwordInput) {
  const uname = String(usernameInput || '').trim().toLowerCase();
  const pwd = String(passwordInput || '').trim();
  if (!uname || !pwd) return null;

  const sup = state.supervisor || DEFAULT_SUPERVISOR;
  if (uname === String(sup.username).trim().toLowerCase() && pwd === String(sup.password)) {
    return {
      role: 'supervisor',
      id: sup.id,
      username: sup.username,
      nameAr: sup.nameAr,
      nameEn: sup.nameEn,
    };
  }

  const teacher = (state.teachers || []).find(
    (t) => String(t.username || '').trim().toLowerCase() === uname && String(t.password || '') === pwd
  );
  if (teacher) {
    return {
      role: 'teacher',
      id: teacher.id,
      username: teacher.username,
      nameAr: teacher.nameAr,
      nameEn: teacher.nameEn,
    };
  }

  const student = (state.students || []).find(
    (s) => String(s.username || '').trim().toLowerCase() === uname && String(s.password || '') === pwd
  );
  if (student) {
    return {
      role: 'student',
      id: student.id,
      username: student.username,
      nameAr: student.nameAr,
      nameEn: student.nameEn,
    };
  }

  return null;
}

/**
 * Returns circles and students scoped to the logged-in account:
 * - Supervisor: all circles & students (full edit access)
 * - Teacher: defaults to ONLY their assigned Halaqah(s) (full edit access),
 *   and when `selectedCircleId` is explicitly passed for another Halaqah or `'all'`,
 *   allows read-only browsing of other Halaqahs' students while preserving `ownCircles`.
 * - Student: ONLY their own student record & circle
 */
export function getScopedData(state, authUser, selectedCircleId = null) {
  if (!authUser || authUser.role === 'supervisor') {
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
      attendance: state.attendance.filter((a) => studentIds.has(a.studentId)),
      isReadOnlyView: false,
    };
  }
  if (authUser.role === 'teacher') {
    const ownCircles = state.circles.filter((c) => c.teacherId === authUser.id);
    const ownCircleIds = new Set(ownCircles.map((c) => c.id));
    let activeCircles = ownCircles;
    let isReadOnlyView = false;

    if (selectedCircleId === 'all') {
      activeCircles = state.circles;
      // Keep logger active for the teacher's own students even when viewing all circles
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
      attendance: state.attendance.filter((a) => a.studentId === authUser.id),
      isReadOnlyView: false,
    };
  }
  return { circles: [], allCircles: [], ownCircles: [], ownCircleIds: new Set(), students: [], sessions: [], attendance: [], isReadOnlyView: true };
}

// -------- Entity CRUD Helpers --------

export function addTeacher(state, { nameAr, nameEn, specialty = '', username = '', password = '123' }) {
  const teacher = {
    id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    nameAr: nameAr.trim(),
    nameEn: nameEn.trim(),
    specialty: specialty.trim(),
    username: username.trim() || slugifyUser(nameEn, `teacher${state.teachers.length + 1}`),
    password: String(password || '123').trim(),
  };
  state.teachers.push(teacher);
  return teacher;
}

export function updateTeacher(state, id, { nameAr, nameEn, specialty = '', username, password }) {
  const t = state.teachers.find((x) => x.id === id);
  if (!t) return null;
  t.nameAr = nameAr.trim();
  t.nameEn = nameEn.trim();
  t.specialty = specialty.trim();
  if (username !== undefined && username.trim()) t.username = username.trim();
  if (password !== undefined && String(password).trim()) t.password = String(password).trim();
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
  });
}

export function addCircle(state, { nameAr, nameEn, teacherId = '' }) {
  const teacher = state.teachers.find((t) => t.id === teacherId);
  const circle = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    nameAr: nameAr.trim(),
    nameEn: nameEn.trim(),
    teacherId: teacher ? teacher.id : '',
    teacherAr: teacher ? teacher.nameAr : '',
    teacherEn: teacher ? teacher.nameEn : '',
  };
  state.circles.push(circle);
  return circle;
}

export function updateCircle(state, id, { nameAr, nameEn, teacherId = '' }) {
  const c = state.circles.find((x) => x.id === id);
  if (!c) return null;
  const teacher = state.teachers.find((t) => t.id === teacherId);
  c.nameAr = nameAr.trim();
  c.nameEn = nameEn.trim();
  c.teacherId = teacher ? teacher.id : '';
  c.teacherAr = teacher ? teacher.nameAr : '';
  c.teacherEn = teacher ? teacher.nameEn : '';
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

export function addStudent(state, { nameAr, nameEn, circleId, stage = 'primary', currentJuz = 30, username = '', password = '123' }) {
  const student = {
    id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    nameAr: nameAr.trim(),
    nameEn: nameEn.trim(),
    circleId: circleId || state.circles[0]?.id || '',
    stage: stage || 'primary',
    username: username.trim() || slugifyUser(nameEn, `student${state.students.length + 1}`),
    password: String(password || '123').trim(),
    completedJuz: [],
    currentJuz: Number(currentJuz) || 30,
    currentJuzBasePages: 0,
  };
  state.students.push(student);
  return student;
}

export function updateStudent(state, id, { nameAr, nameEn, circleId, stage, currentJuz, username, password }) {
  const st = state.students.find((x) => x.id === id);
  if (!st) return null;
  st.nameAr = nameAr.trim();
  st.nameEn = nameEn.trim();
  st.circleId = circleId;
  if (stage) st.stage = stage;
  st.currentJuz = Number(currentJuz) || st.currentJuz;
  if (username !== undefined && username.trim()) st.username = username.trim();
  if (password !== undefined && String(password).trim()) st.password = String(password).trim();
  return st;
}

export function deleteStudent(state, id, { reason = '', summary = null } = {}) {
  const st = state.students.find((s) => s.id === id);
  if (!st) return null;

  const circle = state.circles.find((c) => c.id === st.circleId);
  const studentSessions = state.sessions.filter((s) => s.studentId === id);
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
  state.attendance = [...(record.attendance || []), ...state.attendance];
  state.archivedStudents.splice(idx, 1);
  return restoredStudent;
}

export function permanentlyDeleteArchivedStudent(state, archiveId) {
  state.archivedStudents = (state.archivedStudents || []).filter((a) => a.archiveId !== archiveId);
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
