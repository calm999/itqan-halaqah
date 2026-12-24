import test from 'node:test';
import assert from 'node:assert/strict';

import { JUZ_LIST, SURAHS, pageToJuz, getSurahsInJuz } from '../js/quran-data.js';
import {
  MISTAKE_WEIGHTS,
  calcWeightedMistakes,
  calcErrorDensity,
  calcMasteryScore,
  calcWeeklyPace,
  calcStudentAnalytics,
  calcCircleSummary,
  buildParentSnapshot,
  encodeParentSnapshot,
  decodeParentSnapshot,
} from '../js/analytics.js';
import {
  REGIONS,
  createSeedState,
  enqueueOfflineAction,
  flushSyncQueue,
  addSupervisor,
  updateSupervisor,
  deleteSupervisor,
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
  authenticateUser,
  getScopedData,
  canEditStudentProgress,
  isSuperiorUser,
  isAdminUser,
  hasPermission,
  getUserCategory,
  updateUserCategory,
  resetUserCategories,
  getAllCategorizedUsers,
  updateUserPermissionsAndRole,
  addExam,
  createSupervisorRequest,
  resolveSupervisorRequest,
  buildWhatsAppUrl,
  buildMailtoUrl,
  normalizeState,
  recordStudentMushafMistakes,
  clearStudentMushafMistake,
  getStudentMistakePages,
} from '../js/storage.js';
import {
  STAGES,
  normalizeStage,
  buildTemplateWorkbookXlsx,
  buildFullWorkbookXlsx,
  parseImportFile,
  importWorkbookToState,
} from '../js/excel-io.js';
import {
  EXPECTED_QURAN_SHA256,
  normalizeArabicForSearch,
  searchQuranAyahs,
  matchAudioFileToSurah,
  mapAudioFilesToSurahs,
  getAyahAudioSource,
  getSurahAyahList,
  estimateAyahAtProgress,
  estimateProgressForAyah,
  getNextAyahInMushaf,
} from '../js/mushaf.js';
import {
  isEndOfDayBackupDue,
  buildDailyBackupEmailSummary,
  recordBackupLog,
  getLocalTodayDateStr,
  shouldApplyRemoteState,
} from '../js/backup.js';
import fs from 'node:fs';

test('Madinah Mushaf dataset covers 30 Juz, 114 Surahs, and 604 pages accurately', () => {
  assert.equal(JUZ_LIST.length, 30);
  assert.equal(SURAHS.length, 114);
  const totalPages = JUZ_LIST.reduce((acc, j) => acc + j.totalPages, 0);
  assert.equal(totalPages, 604);
  assert.equal(pageToJuz(1), 1);
  assert.equal(pageToJuz(21), 1);
  assert.equal(pageToJuz(22), 2);
  assert.equal(pageToJuz(582), 30);
  assert.equal(pageToJuz(604), 30);
});

test('Weighted mistake formula matches exact specification (0.85, 0.50, 0.25, 0.05)', () => {
  assert.deepEqual(MISTAKE_WEIGHTS, {
    memoryGap: 0.85,
    linkage: 0.50,
    tajweed: 0.25,
    selfCorrection: 0.05,
  });

  // 1 of each = 0.85 + 0.50 + 0.25 + 0.05 = 1.65
  const wt = calcWeightedMistakes({ memoryGap: 1, linkage: 1, tajweed: 1, selfCorrection: 1 });
  assert.equal(wt, 1.65);

  // Error density over 2 pages = 0.825
  const density = calcErrorDensity(wt, 2);
  assert.equal(density, 0.825);

  // Mastery score = 100 - 0.825 * 20 = 83.5
  const mastery = calcMasteryScore(density);
  assert.equal(mastery, 83.5);

  // Zero mistakes => 100%
  assert.equal(calcMasteryScore(0), 100);

  // Extreme mistakes clamp cleanly at 0%
  assert.equal(calcMasteryScore(10), 0);
});

test('Weekly pace and Juz completion date estimation compute accurately', () => {
  const refDate = new Date('2026-12-10T12:00:00Z');
  const student = {
    id: 'test1',
    nameAr: 'طالب تجريبي',
    nameEn: 'Test Student',
    circleId: 'c1',
    completedJuz: [30],
    currentJuz: 29, // 20 pages total
    currentJuzBasePages: 4,
  };

  // 2 weeks of Hifz: 8 pages total across 14 days => 4.0 pages/week
  // Total completed in Juz 29 = 4 base + 8 logged = 12 pages; 8 pages remaining
  // At 4.0 pages/week => 2 weeks => 14 days => 2026-12-24
  const sessions = [
    { id: 'a', studentId: 'test1', date: '2026-12-09', type: 'hifz', surahNum: 67, startPage: 562, endPage: 565, pagesRecited: 4, juz: 29, mistakes: { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 } },
    { id: 'b', studentId: 'test1', date: '2026-11-27', type: 'hifz', surahNum: 68, startPage: 566, endPage: 569, pagesRecited: 4, juz: 29, mistakes: { memoryGap: 0, linkage: 0, tajweed: 1, selfCorrection: 0 } },
  ];

  const pace = calcWeeklyPace(sessions, refDate);
  assert.equal(pace.pagesPerWeek, 4);

  const analytics = calcStudentAnalytics(student, sessions, [], refDate);
  assert.equal(analytics.activeJuz.pagesCompleted, 12);
  assert.equal(analytics.activeJuz.pagesRemaining, 8);
  assert.equal(analytics.estimatedDaysRemaining, 14);
  assert.equal(analytics.estimatedCompletionDate, '2026-12-24');
  assert.equal(analytics.completedJuzCount, 1);
  assert.ok(analytics.badges.find((b) => b.id === 'juz_amma').unlocked);
  assert.ok(analytics.badges.find((b) => b.id === 'rising_pace').unlocked);
});

test('Parent progress card snapshot encodes and decodes Arabic UTF-8 losslessly', () => {
  const seed = createSeedState();
  const student = seed.students[0];
  const circle = seed.circles.find((c) => c.id === student.circleId);
  const analytics = calcStudentAnalytics(student, seed.sessions, seed.attendance);

  const snapshot = buildParentSnapshot(
    student,
    analytics,
    { ar: circle.nameAr, en: circle.nameEn },
    { ar: circle.teacherAr, en: circle.teacherEn },
    '2026-12-10'
  );

  const token = encodeParentSnapshot(snapshot);
  assert.ok(token.length > 50);
  assert.ok(!token.includes('+'));
  assert.ok(!token.includes('/'));

  const decoded = decodeParentSnapshot(`#parent=${token}`);
  assert.ok(decoded);
  assert.equal(decoded.s.nAr, student.nameAr);
  assert.equal(decoded.s.nEn, student.nameEn);
  assert.equal(decoded.m.ms, analytics.overallMasteryScore);
  assert.equal(decoded.jm.length, 30);
});

test('Offline sync queue records queued items and flushes cleanly when reconnected', () => {
  const state = createSeedState();
  const offlineSession = {
    id: 'offline_1',
    studentId: 'st1',
    date: '2026-12-10',
    type: 'hifz',
    surahNum: 42,
    startPage: 490,
    endPage: 490,
    pagesRecited: 1,
    juz: 25,
    mistakes: { memoryGap: 0, linkage: 0, tajweed: 1, selfCorrection: 0 },
    syncStatus: 'queued',
  };
  state.sessions.unshift(offlineSession);
  enqueueOfflineAction(state, 'ADD_SESSION', offlineSession);

  assert.equal(state.syncQueue.length, 1);
  assert.equal(state.sessions[0].syncStatus, 'queued');

  const syncedCount = flushSyncQueue(state);
  assert.equal(syncedCount, 1);
  assert.equal(state.syncQueue.length, 0);
  assert.equal(state.sessions[0].syncStatus, 'synced');
});

test('CRUD operations for Teachers, Circles (Halaqahs), and Students preserve referential integrity', () => {
  const state = createSeedState();

  // Add & update teacher
  const t3 = addTeacher(state, { nameAr: 'الشيخ سعيد', nameEn: 'Sheikh Saeed', specialty: 'حفص' });
  assert.equal(state.teachers.length, 3);
  updateTeacher(state, t3.id, { nameAr: 'الشيخ سعيد العمري', nameEn: 'Sheikh Saeed Al-Amri', specialty: 'حفص وشعبة' });

  // Add & update circle assigned to t3
  const c3 = addCircle(state, { nameAr: 'حلقة عثمان', nameEn: 'Uthman Circle', teacherId: t3.id });
  assert.equal(state.circles.length, 3);
  assert.equal(c3.teacherId, t3.id);
  updateCircle(state, c3.id, { nameAr: 'حلقة عثمان بن عفان', nameEn: 'Uthman ibn Affan Circle', teacherId: t3.id });

  // Add, update & delete student
  const stNew = addStudent(state, { nameAr: 'بلال', nameEn: 'Bilal', circleId: c3.id, currentJuz: 30 });
  assert.equal(state.students.length, 6);
  updateStudent(state, stNew.id, { nameAr: 'بلال أحمد', nameEn: 'Bilal Ahmad', circleId: c3.id, currentJuz: 29 });
  assert.equal(stNew.currentJuz, 29);

  // Deleting circle c3 reassigns its student to another circle
  const res = deleteCircle(state, c3.id);
  assert.equal(res.ok, true);
  assert.equal(res.reassignedCount, 1);
  assert.notEqual(stNew.circleId, c3.id);

  // Deleting teacher clears teacherId on assigned circles
  deleteTeacher(state, 't1');
  assert.equal(state.circles.find((c) => c.id === 'c1').teacherId, '');

  // Deleting student cleans up sessions & attendance
  deleteStudent(state, 'st1');
  assert.equal(state.students.find((s) => s.id === 'st1'), undefined);
  assert.equal(state.sessions.filter((s) => s.studentId === 'st1').length, 0);
  assert.equal(state.attendance.filter((a) => a.studentId === 'st1').length, 0);

  // Cannot delete last circle if students remain
  deleteCircle(state, 'c2');
  const blocked = deleteCircle(state, 'c1');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'last_circle_has_students');
});

test('Deleting a student archives all profile, recitation, and attendance data and restores losslessly', () => {
  const state = createSeedState();
  const origSessionsCount = state.sessions.filter((s) => s.studentId === 'st1').length;
  const origAttCount = state.attendance.filter((a) => a.studentId === 'st1').length;
  assert.ok(origSessionsCount > 0 && origAttCount > 0);

  const archived = deleteStudent(state, 'st1', { reason: 'انتقال لمدرسة أخرى' });
  assert.ok(archived);
  assert.equal(state.students.some((s) => s.id === 'st1'), false);
  assert.equal(state.sessions.filter((s) => s.studentId === 'st1').length, 0);
  assert.equal(state.archivedStudents.length, 1);
  assert.equal(state.archivedStudents[0].reason, 'انتقال لمدرسة أخرى');
  assert.equal(state.archivedStudents[0].sessions.length, origSessionsCount);
  assert.equal(state.archivedStudents[0].attendance.length, origAttCount);

  // Restore student and verify every session & attendance record returns
  const restored = restoreArchivedStudent(state, archived.archiveId);
  assert.ok(restored);
  assert.equal(state.archivedStudents.length, 0);
  assert.equal(state.students.some((s) => s.id === 'st1'), true);
  assert.equal(state.sessions.filter((s) => s.studentId === 'st1').length, origSessionsCount);
  assert.equal(state.attendance.filter((a) => a.studentId === 'st1').length, origAttCount);

  // Archive again then permanently purge
  const archived2 = deleteStudent(state, 'st1');
  permanentlyDeleteArchivedStudent(state, archived2.archiveId);
  assert.equal(state.archivedStudents.length, 0);
});

test('Multi-sheet Excel (.xlsx) & JSON Backup export/import handles Teachers, Circles, Students, Recitations & Attendance', async () => {
  assert.equal(STAGES.length, 3);
  assert.equal(normalizeStage('1. ابتدائي'), 'primary');
  assert.equal(normalizeStage('2. متوسط'), 'intermediate');
  assert.equal(normalizeStage('3. ثانوي+جامعة'), 'secondary_uni');

  // 1. Test 3-sheet Template import (Teachers + Circles + Students)
  const tplBytes = buildTemplateWorkbookXlsx('ar');
  assert.equal(tplBytes[0], 0x50); // 'P'
  assert.equal(tplBytes[1], 0x4b); // 'K'

  const parsedTpl = await parseImportFile('template.xlsx', tplBytes.buffer);
  assert.equal(parsedTpl.kind, 'workbook');
  assert.equal(parsedTpl.sheets.length, 3);

  const state = createSeedState();
  const tplRes = importWorkbookToState(state, parsedTpl);
  assert.equal(tplRes.teachersAdded, 2);
  assert.equal(tplRes.circlesAdded, 2);
  assert.equal(tplRes.studentsAdded, 3);
  const newTeacher = state.teachers.find((t) => t.username === 'salman');
  assert.ok(newTeacher);
  const newCircle = state.circles.find((c) => c.nameAr === 'حلقة عمر بن الخطاب');
  assert.ok(newCircle);
  assert.equal(newCircle.teacherId, newTeacher.id);
  assert.equal(state.students.find((s) => s.nameAr === 'خالد فهد السبيعي').stage, 'primary');
  assert.equal(state.students.find((s) => s.nameAr === 'أنس ناصر الدوسري').stage, 'intermediate');
  assert.equal(state.students.find((s) => s.nameAr === 'معاذ علي المالكي').stage, 'secondary_uni');
  assert.deepEqual(state.students.find((s) => s.nameAr === 'أنس ناصر الدوسري').completedJuz, [30, 29]);

  // 2. Test full 6-sheet Excel round-trip into an empty state
  const sum = calcCircleSummary(state.students, state.sessions, state.attendance);
  const getC = (id) => state.circles.find((c) => c.id === id) || state.circles[0];
  const getT = (c) => state.teachers.find((t) => t.id === c.teacherId)?.nameAr || '';
  const getS = (n) => `${n}. ${SURAHS.find((x) => x.num === n)?.nameAr || n}`;
  const fullBytes = buildFullWorkbookXlsx(state, sum, getC, getT, getS, 'ar');
  const parsedFull = await parseImportFile('full.xlsx', fullBytes.buffer);
  assert.equal(parsedFull.sheets.length, 6);

  const emptyState = { version: 4, supervisor: { username: 'ali ali', password: '777' }, teachers: [], circles: [], students: [], sessions: [], attendance: [], archivedStudents: [], syncQueue: [] };
  const fullRes = importWorkbookToState(emptyState, parsedFull);
  assert.equal(fullRes.teachersAdded, state.teachers.length);
  assert.equal(fullRes.circlesAdded, state.circles.length);
  assert.equal(fullRes.studentsAdded, state.students.length);
  assert.equal(fullRes.sessionsAdded, state.sessions.length);
  assert.equal(fullRes.attendanceAdded, state.attendance.length);
  assert.equal(emptyState.teachers.find((t) => t.username === 'abdullah')?.password, '123');
});

test('User authentication (Supervisor ali ali / 777 & Teacher Halaqah scoping) works securely', () => {
  const state = createSeedState();

  // Supervisor login: exact username 'ali ali' and password '777'
  const sup = authenticateUser(state, 'ali ali', '777');
  assert.ok(sup);
  assert.equal(sup.role, 'supervisor');
  assert.equal(authenticateUser(state, 'ali ali', 'wrong'), null);

  // Supervisor sees all circles and all students
  const supScope = getScopedData(state, sup);
  assert.equal(supScope.circles.length, 2);
  assert.equal(supScope.students.length, 5);

  // Teacher login: abdullah / 123 sees ONLY his Halaqah (c1) and its 3 students
  const t1 = authenticateUser(state, 'abdullah', '123');
  assert.ok(t1);
  assert.equal(t1.role, 'teacher');
  const t1Scope = getScopedData(state, t1);
  assert.equal(t1Scope.circles.length, 1);
  assert.equal(t1Scope.circles[0].id, 'c1');
  assert.equal(t1Scope.students.length, 3);
  assert.ok(t1Scope.students.every((s) => s.circleId === 'c1'));

  // Student login: omar / 123 sees ONLY himself
  const st = authenticateUser(state, 'omar', '123');
  assert.ok(st);
  assert.equal(st.role, 'student');
  const stScope = getScopedData(state, st);
  assert.equal(stScope.students.length, 1);
  assert.equal(stScope.students[0].id, 'st1');
});

test('Complete 604-page Quran dataset loads all 6,236 Ayahs and supports diacritic-insensitive Arabic search', () => {
  const mushaf = JSON.parse(fs.readFileSync(new URL('../data/quran-pages.json', import.meta.url), 'utf8'));
  assert.equal(mushaf.totalSurahs, 114);
  assert.equal(mushaf.totalAyahs, 6236);
  assert.equal(mushaf.totalPages, 604);
  assert.equal(EXPECTED_QURAN_SHA256, 'C2FA8D93A7C4F689B58EB32756E1AE56CD1B7CE4826F63E09723BE8B092224FB');

  assert.equal(normalizeArabicForSearch('ٱلْحَمْدُ لِلَّهِ'), 'الحمد لله');
  const hits = searchQuranAyahs(mushaf, 'قل هو الله احد', 5);
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].surahNum, 112);
  assert.equal(hits[0].page, 604);
});

test('Quran audio file matcher links numbered/Arabic/English audio files to Surahs and Teacher can browse other Halaqahs read-only', () => {
  // Audio matching tests
  assert.equal(matchAudioFileToSurah('001.mp3', SURAHS), 1);
  assert.equal(matchAudioFileToSurah('114.mp3', SURAHS), 114);
  assert.equal(matchAudioFileToSurah('036_Yasin.mp3', SURAHS), 36);
  assert.equal(matchAudioFileToSurah('٠٠٢_البقرة.mp3', SURAHS), 2);
  assert.equal(matchAudioFileToSurah('سورة الفاتحة.mp3', SURAHS), 1);
  assert.equal(matchAudioFileToSurah('سورة الإخلاص.mp3', SURAHS), 112);

  const mapped = mapAudioFilesToSurahs(
    [
      { name: '001.mp3', type: 'audio/mpeg', size: 1000, webkitRelativePath: 'quran-mp3/001.mp3' },
      { name: '112_الإخلاص.mp3', type: 'audio/mpeg', size: 800, webkitRelativePath: 'quran-mp3/112_الإخلاص.mp3' },
      { name: 'readme.txt', type: 'text/plain', size: 50 },
    ],
    SURAHS
  );
  assert.equal(mapped.matchedCount, 2);
  assert.equal(mapped.totalFiles, 2);
  assert.equal(mapped.folderName, 'quran-mp3');
  assert.ok(mapped.map[1]);
  assert.ok(mapped.map[112]);

  // Teacher default own-Halaqah scoping vs cross-Halaqah browsing
  const state = createSeedState();
  const t1 = authenticateUser(state, 'abdullah', '123');
  const ownScope = getScopedData(state, t1);
  assert.equal(ownScope.isReadOnlyView, false);
  assert.equal(ownScope.circles.length, 1);
  assert.equal(ownScope.circles[0].id, 'c1');
  assert.equal(ownScope.students.length, 3);

  const otherScope = getScopedData(state, t1, 'c2');
  assert.equal(otherScope.isReadOnlyView, true);
  assert.equal(otherScope.circles.length, 1);
  assert.equal(otherScope.circles[0].id, 'c2');
  assert.equal(otherScope.students.length, 2);
  assert.equal(otherScope.ownCircles[0].id, 'c1');
});

test('Real-time Cloud Sync link encoding/decoding and Supabase schema are valid', async () => {
  const { encodeCloudSyncLink, decodeCloudSyncToken, SUPABASE_SETUP_SQL } = await import('../js/cloud-sync.js');
  assert.ok(SUPABASE_SETUP_SQL.includes('create table if not exists public.itqan_sync'));
  assert.ok(SUPABASE_SETUP_SQL.includes('grant select, insert, update, delete on table public.itqan_sync to anon, authenticated'));
  assert.ok(SUPABASE_SETUP_SQL.includes('supabase_realtime'));

  const link = encodeCloudSyncLink(
    { url: 'https://demo123.supabase.co/', anonKey: 'sb_publishable_test_key_123', roomId: 'center_north' },
    'https://calm999.github.io/itqan-halaqah/'
  );
  assert.ok(link.startsWith('https://calm999.github.io/itqan-halaqah/#sync='));
  const decoded = decodeCloudSyncToken(link.split('#')[1]);
  assert.deepEqual(decoded, {
    url: 'https://demo123.supabase.co',
    anonKey: 'sb_publishable_test_key_123',
    roomId: 'center_north',
    enabled: true,
  });
});

test('3 Top Supervisors (Ali954, Ali522, Ali999 / 777) & Level 2 Regional Supervisors (North/West/South/East/Center) work with proper RBAC', () => {
  const state = createSeedState();
  assert.equal(REGIONS.length, 5);
  assert.deepEqual(REGIONS.map((r) => r.id), ['north', 'west', 'south', 'east', 'center']);

  // Verify the 3 Level 1 Top Supervisors
  for (const uname of ['Ali954', 'Ali522', 'Ali999']) {
    const u = authenticateUser(state, uname, '777');
    assert.ok(u, `Expected ${uname} to authenticate`);
    assert.equal(u.role, 'supervisor');
    assert.equal(u.level, 1);
  }

  // Level 1 adds a Level 2 Regional Supervisor for North & West
  addSupervisor(state, {
    level: 2,
    nameAr: 'مشرف الشمال والغرب',
    nameEn: 'North & West Supervisor',
    username: 'nw_sup',
    password: '777',
    regions: ['north', 'west'],
    email: 'nw@itqan.org',
    whatsapp: '+966500001111',
  });
  const regSup = authenticateUser(state, 'nw_sup', '777');
  assert.ok(regSup);
  assert.equal(regSup.level, 2);

  // Scoped only to North & West circles (c1 is north, c2 is center)
  const regScope = getScopedData(state, regSup);
  assert.equal(regScope.circles.length, 1);
  assert.equal(regScope.circles[0].id, 'c1');

  // Level 2 adds a new circle in West and moves a student from c1 (north) into the new West circle
  const westCircle = addCircle(state, { nameAr: 'حلقة الغرب', nameEn: 'West Circle', region: 'west', teacherId: 't1' });
  const moved = moveStudentCircle(state, 'st1', westCircle.id, regSup);
  assert.equal(moved.ok, true);
  assert.equal(state.students.find((s) => s.id === 'st1').circleId, westCircle.id);

  // Level 2 cannot edit progress of a student in Center (c2) outside their regions
  assert.equal(canEditStudentProgress(state, regSup, 'st2'), false);
});

test('Same-circle subgroup teacher assignment, substitute recording, cross-circle block, exams, and teacher requests', () => {
  const state = createSeedState();
  const t1 = authenticateUser(state, 'abdullah', '123');
  const t3Rec = addTeacher(state, { nameAr: 'الشيخ خالد', nameEn: 'Sheikh Khalid', username: 'khalid', password: '123', email: 'khalid@itqan.org', whatsapp: '+966509998877' });
  const t3 = authenticateUser(state, 'khalid', '123');

  // t1 assigns 'primary' subgroup in his own circle (c1) to t3
  const assignRes = assignSubgroupTeacher(state, 'c1', 'primary', t3Rec.id, t1);
  assert.equal(assignRes.ok, true);

  // Now t3 belongs to c1 AND can record progress/exams for ANY subgroup in c1 (even secondary_uni student st1 when t1 is absent!)
  assert.equal(canEditStudentProgress(state, t3, 'st1'), true);
  assert.equal(canEditStudentProgress(state, t3, 'st5'), true);
  const exOk = addExam(state, { studentId: 'st1', title: 'اختبار الجزء 25', juz: 25, score: 94 }, t3);
  assert.equal(exOk.ok, true);

  // t3 can move st5 from primary to intermediate inside SAME circle c1
  const moveSub = moveStudentSubgroup(state, 'st5', 'intermediate', t3);
  assert.equal(moveSub.ok, true);
  assert.equal(state.students.find((s) => s.id === 'st5').stage, 'intermediate');

  // Strictly BLOCKED from editing marks/exams/progress of st2 in DIFFERENT circle (c2)!
  assert.equal(canEditStudentProgress(state, t3, 'st2'), false);
  const exBlocked = addExam(state, { studentId: 'st2', title: 'اختبار غير مصرح', juz: 4, score: 50 }, t3);
  assert.equal(exBlocked.ok, false);
  const crossMoveBlocked = moveStudentCircle(state, 'st5', 'c2', t3);
  assert.equal(crossMoveBlocked.ok, false);

  // Teacher sends transfer request to Supervisor, and Supervisor Ali954 approves it -> auto-transfers student!
  const req = createSupervisorRequest(
    state,
    { type: 'transfer_student', circleId: 'c1', studentId: 'st5', targetCircleId: 'c2', message: 'نقل الطالب لقرب سكنه' },
    t3
  );
  assert.equal(req.status, 'pending');
  const sup954 = authenticateUser(state, 'Ali954', '777');
  const resolved = resolveSupervisorRequest(state, req.id, 'approved', 'تمت الموافقة', sup954);
  assert.equal(resolved.ok, true);
  assert.equal(req.status, 'approved');
  assert.equal(state.students.find((s) => s.id === 'st5').circleId, 'c2');
});

test('Email & WhatsApp phone registration and report URL builders work accurately', () => {
  const state = createSeedState();
  const st = addStudent(state, {
    nameAr: 'سلمان فهد',
    nameEn: 'Salman Fahad',
    circleId: 'c1',
    stage: 'primary',
    email: 'salman@itqan.org',
    whatsapp: '+966 55 123 4567',
    parentEmail: 'father@itqan.org',
    parentWhatsapp: '+966 50 987 6543',
  });
  assert.equal(st.email, 'salman@itqan.org');
  assert.equal(st.parentWhatsapp, '+966 50 987 6543');

  const waUrl = buildWhatsAppUrl(st.parentWhatsapp, 'تقرير الطالب سلمان');
  assert.ok(waUrl.startsWith('https://wa.me/966509876543?text='));
  const mailUrl = buildMailtoUrl(st.parentEmail, 'تقرير متابعة', 'مرحباً بكم');
  assert.ok(mailUrl.startsWith('mailto:father%40itqan.org?subject='));
});

test('Student Mushaf recitation page & mistakes persist cleanly across sessions, normalization, and archive/restore', () => {
  const state = createSeedState();
  const st = state.students.find((s) => s.id === 'st1');
  assert.equal(st.lastRecitationPage, 489);

  // Record 2 marked Ayah mistakes on pages 488 and 489
  const ayahErrors = recordStudentMushafMistakes(state, 'st1', {
    surahNum: 42,
    startPage: 488,
    endPage: 489,
    date: '2026-12-11',
    sessionId: 'sess_mushaf_1',
    markedAyahs: {
      '42:15': 'memoryGap',
      '42:23': 'tajweed',
    },
    ayahPages: {
      '42:15': 488,
      '42:23': 489,
    },
  });

  assert.equal(st.lastRecitationPage, 489);
  assert.equal(st.lastRecitationSurah, 42);
  assert.equal(ayahErrors.length, 2);

  const grouped = getStudentMistakePages(st);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].page, 488);
  assert.equal(grouped[0].mistakes[0].type, 'memoryGap');
  assert.equal(grouped[1].page, 489);
  assert.equal(grouped[1].mistakes[0].type, 'tajweed');

  // Verify v6 normalization & round-trip archive/restore preserve Mushaf mistakes
  const normalized = normalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(normalized.version, 6);
  assert.equal(getStudentMistakePages(normalized.students.find((s) => s.id === 'st1')).length, 2);

  const arch = deleteStudent(normalized, 'st1', { reason: 'Temporary leave' });
  assert.ok(arch);
  assert.equal(arch.student.lastRecitationPage, 489);
  assert.equal(Object.keys(arch.student.mushafMistakes).length, 2);

  const restored = restoreArchivedStudent(normalized, arch.archiveId);
  assert.ok(restored);
  assert.equal(restored.lastRecitationPage, 489);
  assert.equal(getStudentMistakePages(restored).length, 2);

  // Clear one mastered mistake and verify it removes the page bucket cleanly
  const cleared = clearStudentMushafMistake(normalized, 'st1', 488, '42:15');
  assert.equal(cleared, true);
  assert.equal(getStudentMistakePages(restored).length, 1);
  assert.equal(getStudentMistakePages(restored)[0].page, 489);
});

test('Synchronized Ayah audio helpers resolve EveryAyah URLs, proportional timestamps, and cross-page stepping on full Quran dataset', () => {
  const mushaf = JSON.parse(fs.readFileSync(new URL('../data/quran-pages.json', import.meta.url), 'utf8'));

  const a1 = getAyahAudioSource(1, 1, 'hudhaifi_64');
  assert.ok(a1 && a1.url.endsWith('/Hudhaify_64kbps/001001.mp3'));
  assert.equal(a1.key, '1:1');

  const a2 = getAyahAudioSource(114, 6, 'hudhaifi_local', true);
  assert.ok(a2 && a2.url.endsWith('/Hudhaify_64kbps/114006.mp3'));

  const surah1 = getSurahAyahList(mushaf, 1);
  assert.equal(surah1.length, 7);
  assert.equal(surah1[0].page, 1);

  const estStart = estimateAyahAtProgress(mushaf, 1, 0.02);
  assert.equal(estStart?.key, '1:1');
  const estEnd = estimateAyahAtProgress(mushaf, 1, 0.96);
  assert.equal(estEnd?.key, '1:7');

  // Cross-page stepping from end of page 1 (1:7) moves cleanly to start of page 2 (2:1)
  const stepToPage2 = getNextAyahInMushaf(mushaf, 1, '1:7', 1);
  assert.equal(stepToPage2?.page, 2);
  assert.equal(stepToPage2?.key, '2:1');

  // Stepping backwards from 2:1 moves cleanly back to 1:7 on page 1
  const stepBackToPage1 = getNextAyahInMushaf(mushaf, 2, '2:1', -1);
  assert.equal(stepBackToPage1?.page, 1);
  assert.equal(stepBackToPage1?.key, '1:7');
});

test('Permanent backup scheduler, daily email summary, dispatch log, and replaceAll restore work accurately', () => {
  const state = createSeedState();
  const evening = new Date(2026, 11, 11, 21, 15, 0); // 21:15 local
  const morning = new Date(2026, 11, 11, 9, 0, 0);   // 09:00 local

  state.backupSettings.autoEodEnabled = true;
  state.backupSettings.eodTime = '21:00';
  state.backupSettings.recipientEmail = 'admin@itqan.org';
  state.backupSettings.lastBackupDate = '';

  assert.equal(isEndOfDayBackupDue(state, morning), false);
  assert.equal(isEndOfDayBackupDue(state, evening), true);

  const summary = buildDailyBackupEmailSummary(state, 'ar');
  assert.ok(summary.subject.includes(summary.today));
  assert.ok(summary.filename.endsWith('.json'));
  const parsedJson = JSON.parse(summary.jsonContent);
  assert.equal(parsedJson.version, 6);
  assert.equal(parsedJson.students.length, state.students.length);

  recordBackupLog(state, {
    date: getLocalTodayDateStr(evening),
    method: 'webhook',
    recipientEmail: 'admin@itqan.org',
    status: 'sent',
    details: 'ok',
  });
  assert.equal(state.backupLogs.length, 1);
  assert.equal(isEndOfDayBackupDue(state, evening), false);

  // replaceAll restore brings back saved state cleanly
  const targetState = createSeedState();
  targetState.students = [];
  targetState.sessions = [];
  const stats = importWorkbookToState(targetState, { kind: 'json', data: parsedJson }, { replaceAll: true });
  assert.equal(stats.studentsUpdated, parsedJson.students.length);
  assert.equal(targetState.students.length, parsedJson.students.length);
  assert.equal(targetState.backupSettings.recipientEmail, 'admin@itqan.org');
});

test('estimateProgressForAyah round-trips through estimateAyahAtProgress and multi-Surah page 604 steps cleanly between Surahs', () => {
  const mushaf = JSON.parse(fs.readFileSync(new URL('../data/quran-pages.json', import.meta.url), 'utf8'));

  assert.equal(estimateProgressForAyah(mushaf, 1, 1), 0);

  const p4 = estimateProgressForAyah(mushaf, 1, 4);
  assert.ok(p4 > 0 && p4 < 1);
  const roundTrip4 = estimateAyahAtProgress(mushaf, 1, p4);
  assert.equal(roundTrip4?.key, '1:4');

  const page604 = mushaf.pages['604'];
  assert.ok(Array.isArray(page604) && page604.length > 0);
  const surahsOn604 = [...new Set(page604.map(([s]) => Number(s)))];
  assert.deepEqual(surahsOn604, [112, 113, 114]);

  const nextAfter112 = getNextAyahInMushaf(mushaf, 604, '112:4', 1);
  assert.equal(nextAfter112?.page, 604);
  assert.equal(nextAfter112?.key, '113:1');
});

test('All 30 Juz use Surah-range names from Mushaf index while preserving openingAr/openingEn', () => {
  assert.equal(JUZ_LIST[0].ar, 'الفاتحة – البقرة');
  assert.equal(JUZ_LIST[0].en, 'Al-Fatihah – Al-Baqarah');
  assert.equal(JUZ_LIST[1].ar, 'البقرة');
  assert.equal(JUZ_LIST[4].ar, 'النساء');
  assert.equal(JUZ_LIST[25].ar, 'الأحقاف – الذاريات');
  assert.equal(JUZ_LIST[28].ar, 'الملك – المرسلات');
  assert.equal(JUZ_LIST[29].ar, 'النبأ – الناس');
  assert.equal(JUZ_LIST[29].en, 'An-Naba – An-Nas');

  for (const j of JUZ_LIST) {
    assert.ok(j.openingAr && j.openingAr.length > 0);
    assert.ok(j.openingEn && j.openingEn.length > 0);
  }

  const juz26Surahs = getSurahsInJuz(26);
  assert.equal(juz26Surahs[0].num, 46);
  assert.equal(juz26Surahs[juz26Surahs.length - 1].num, 51);

  const juz30Surahs = getSurahsInJuz(30);
  assert.equal(juz30Surahs.length, 37);
  assert.equal(juz30Surahs[0].num, 78);
  assert.equal(juz30Surahs[juz30Surahs.length - 1].num, 114);
});

test('Remote GitHub/Supabase sync reconciliation respects demo seeds and preserves supervisor renames/deletions permanently', () => {
  const freshSeed = createSeedState();
  assert.equal(freshSeed.isDemoSeed, true);
  assert.equal(freshSeed.revision, 0);

  const realRemote = createSeedState();
  realRemote.isDemoSeed = false;
  realRemote.revision = 3;
  realRemote.updatedAt = '2026-06-01T10:00:00.000Z';

  // Brand-new device with demo seed MUST adopt real remote state
  assert.equal(shouldApplyRemoteState(freshSeed, realRemote), true);
  // Real local state MUST NOT be overwritten by a demo seed file
  assert.equal(shouldApplyRemoteState(realRemote, freshSeed), false);

  const newerRemote = { ...realRemote, revision: 4, updatedAt: '2026-06-01T12:00:00.000Z' };
  assert.equal(shouldApplyRemoteState(realRemote, newerRemote), true);
  assert.equal(shouldApplyRemoteState(newerRemote, realRemote), false);

  // Editing and deleting default supervisors survives normalizeState permanently
  const edited = createSeedState();
  edited.isDemoSeed = false;
  updateSupervisor(edited, 'sup_954', { username: 'AliMain', password: '999', nameAr: 'علي الرئيسي' });
  const delRes = deleteSupervisor(edited, 'sup_522');
  assert.equal(delRes.ok, true);

  const reloaded = normalizeState(JSON.parse(JSON.stringify(edited)));
  assert.ok(reloaded.supervisors.some((s) => s.username === 'AliMain'));
  assert.equal(reloaded.supervisors.some((s) => s.username === 'Ali954'), false);
  assert.equal(reloaded.supervisors.some((s) => s.username === 'Ali522'), false);
  assert.equal(reloaded.supervisors.some((s) => s.username === 'Ali999'), true);
});

test('Superior Admin (ahmad999/999) exclusive dev tools, category colors, permissions, suspension, and role promotion', () => {
  const state = createSeedState();

  // 1. Superior user authenticates as Level 0 with exclusive dev tools
  const supUser = authenticateUser(state, 'ahmad999', '999');
  assert.ok(supUser);
  assert.equal(supUser.level, 0);
  assert.equal(isSuperiorUser(supUser), true);
  assert.equal(isAdminUser(supUser), true);
  assert.equal(hasPermission(supUser, 'canAccessDevTools'), true);

  // 2. Level 1 Top Supervisor is an Admin User but NEVER has dev tools access
  const topSup = authenticateUser(state, 'Ali954', '777');
  assert.ok(topSup);
  assert.equal(topSup.level, 1);
  assert.equal(isSuperiorUser(topSup), false);
  assert.equal(isAdminUser(topSup), true);
  assert.equal(hasPermission(topSup, 'canAccessDevTools'), false);

  // 3. Non-Superior admin CANNOT edit, change permissions on, or delete ahmad999
  const badEdit = updateSupervisor(state, 'sup_ahmad999', { password: '000' }, topSup);
  assert.equal(badEdit, null);
  const badPerm = updateUserPermissionsAndRole(state, topSup, { entityType: 'supervisor', id: 'sup_ahmad999', active: false });
  assert.equal(badPerm.ok, false);
  assert.equal(badPerm.reason, 'cannot_modify_superior');
  const badDel = deleteSupervisor(state, 'sup_ahmad999', topSup);
  assert.equal(badDel.ok, false);
  assert.equal(badDel.reason, 'cannot_delete_superior');

  // 4. Legacy database migration automatically adds ahmad999 without wiping existing users
  const legacyState = JSON.parse(JSON.stringify(state));
  legacyState.supervisors = legacyState.supervisors.filter((s) => Number(s.level) !== 0 && !s.isSuperior);
  const migrated = normalizeState(legacyState);
  assert.ok(migrated.supervisors.some((s) => s.username === 'ahmad999' && Number(s.level) === 0));

  // 5. Category colors & labels customize and reset cleanly
  updateUserCategory(state, 'teacher', { color: '#be123c', bgColor: '#ffe4e6', labelAr: 'معلم مميز', labelEn: 'Lead Teacher' });
  const customCat = getUserCategory(state, 'teacher');
  assert.equal(customCat.color, '#be123c');
  assert.equal(customCat.bgColor, '#ffe4e6');
  assert.equal(customCat.labelAr, 'معلم مميز');
  resetUserCategories(state);
  assert.equal(getUserCategory(state, 'teacher').color, '#b45309');

  // 6. All categorized users appear sorted by level (0 -> 1 -> 3 -> 4)
  const allUsers = getAllCategorizedUsers(state);
  assert.equal(allUsers[0].username, 'ahmad999');
  assert.equal(allUsers[0].categoryId, 'superior');
  assert.ok(allUsers.some((u) => u.categoryId === 'top_supervisor'));
  assert.ok(allUsers.some((u) => u.categoryId === 'teacher'));
  assert.ok(allUsers.some((u) => u.categoryId === 'student'));

  // 7. Suspending a teacher blocks sign-in; trying to grant canAccessDevTools to non-superior is stripped
  const t1 = state.teachers[0];
  const suspRes = updateUserPermissionsAndRole(state, topSup, {
    entityType: 'teacher',
    id: t1.id,
    active: false,
    permissions: { canManageUsers: true, canAccessDevTools: true },
  });
  assert.equal(suspRes.ok, true);
  assert.equal(authenticateUser(state, t1.username, t1.password), null);
  assert.equal(t1.permissions.canManageUsers, true);
  assert.equal(t1.permissions.canAccessDevTools, false);

  // 8. Re-activating & promoting Teacher -> Level 2 Regional Supervisor works cleanly
  const promRes = updateUserPermissionsAndRole(state, supUser, {
    entityType: 'teacher',
    id: t1.id,
    targetLevel: 2,
    regions: ['north', 'west'],
    active: true,
  });
  assert.equal(promRes.ok, true);
  assert.equal(promRes.entityType, 'supervisor');
  const promotedAuth = authenticateUser(state, t1.username, t1.password);
  assert.ok(promotedAuth);
  assert.equal(promotedAuth.role, 'supervisor');
  assert.equal(promotedAuth.level, 2);
  assert.deepEqual(promotedAuth.regions, ['north', 'west']);
  assert.ok(getAllCategorizedUsers(state).some((u) => u.categoryId === 'regional_supervisor' && u.username === t1.username));
});

test('Live Arabic Quran recitation alignment tracks Uthmani words, detects skipped/linkage/tajweed/self-correction mistakes accurately', async () => {
  const { normalizeQuranWord, buildPageWordStream, alignRecitationToPage } = await import('../js/recitation-listener.js');
  const mushaf = JSON.parse(fs.readFileSync(new URL('../data/quran-pages.json', import.meta.url), 'utf8'));

  // 1. Uthmani normalization aligns speech-to-text forms with Mushaf Rasm
  assert.equal(normalizeQuranWord('ٱلْعَٰلَمِينَ'), normalizeQuranWord('العالمين'));
  assert.equal(normalizeQuranWord('مَٰلِكِ'), normalizeQuranWord('مالك'));
  assert.equal(normalizeQuranWord('ٱلصَّلَوٰةَ'), normalizeQuranWord('الصلاة'));

  // 2. Accurate recitation of Surah Al-Fatihah (Page 1) scores 100% with 0 mistakes
  const page1Words = buildPageWordStream(mushaf.pages['1']);
  assert.ok(page1Words.length >= 25);
  const perfectAl = alignRecitationToPage(
    page1Words,
    'بسم الله الرحمن الرحيم الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين إياك نعبد وإياك نستعين اهدنا الصراط المستقيم صراط الذين أنعمت عليهم غير المغضوب عليهم ولا الضالين'
  );
  assert.equal(perfectAl.completedPage, true);
  assert.equal(perfectAl.accuracy, 100);
  assert.equal(perfectAl.mistakes.length, 0);

  // 3. Skipping "العالمين" -> detected as memoryGap; self-correcting "نستقيم -> نستعين" -> detected as selfCorrection
  const errAl = alignRecitationToPage(
    page1Words,
    'بسم الله الرحمن الرحيم الحمد لله رب الرحمن الرحيم مالك يوم الدين إياك نعبد وإياك خطأ نستعين'
  );
  assert.ok(errAl.mistakes.some((m) => m.type === 'memoryGap' && m.ayahNum === 2));
  assert.ok(errAl.mistakes.some((m) => m.type === 'selfCorrection' && m.ayahNum === 5));
  assert.equal(errAl.ayahMistakeMap['1:2'], 'memoryGap');
  assert.equal(errAl.ayahMistakeMap['1:5'], 'selfCorrection');
  assert.ok(errAl.accuracy < 100 && errAl.accuracy > 70);
});

test('Teacher Word (.docx) and Excel (.xlsx) export/import round-trip cleanly with circle scoping and zero monkey emojis', async () => {
  const { buildTeacherStudentSheets, buildTeacherStudentsWordDocx, parseImportFile, importWorkbookToState } = await import('../js/excel-io.js');
  const { I18N } = await import('../js/i18n.js');

  // 1. No monkey emojis in AR or EN UI labels
  const serializedI18n = JSON.stringify(I18N);
  assert.equal(/🙈|🙉|🙊|🐵|🐒/u.test(serializedI18n), false);

  // 2. Teacher exports scoped students to genuine OOXML .docx and re-imports cleanly
  const state = createSeedState();
  const c1Students = state.students.filter((s) => s.circleId === 'c1');
  const sheets = buildTeacherStudentSheets(
    c1Students,
    state.sessions,
    state.attendance,
    calcStudentAnalytics,
    (cid) => state.circles.find((c) => c.id === cid) || state.circles[0],
    (num) => `${num}. ${SURAHS[num - 1]?.ar || ''}`,
    'ar'
  );
  assert.equal(sheets.length, 3);
  assert.equal(sheets[0].rows.length, c1Students.length + 1);

  const docxBytes = buildTeacherStudentsWordDocx({
    title: 'بيانات طلاب الحلقة',
    subtitle: '2026-12-24',
    sheets,
    lang: 'ar',
  });
  assert.equal(docxBytes[0], 0x50); // ZIP 'P'
  assert.equal(docxBytes[1], 0x4b); // ZIP 'K'

  // Add a brand-new student row into a fresh Word doc and import scoped to c1 ONLY
  const customSheets = [
    {
      name: 'الطلاب',
      rows: [
        ['الاسم بالعربية', 'الاسم بالإنجليزية', 'المرحلة', 'الجزء الحالي', 'آخر صفحة', 'واتساب ولي الأمر'],
        ['سعد فهد الدوسري', 'Saad Fahad Al-Dosari', '2. متوسط', '28', '550', '+966551112233'],
      ],
    },
  ];
  const importDocx = buildTeacherStudentsWordDocx({ title: 'طلاب جدد', subtitle: '', sheets: customSheets, lang: 'ar' });
  const parsedWord = await parseImportFile('students.docx', importDocx.buffer);
  assert.equal(parsedWord.kind, 'workbook');
  assert.equal(parsedWord.sheets.length, 1);

  const stats = importWorkbookToState(state, parsedWord, {
    defaultCircleId: 'c1',
    restrictToCircleIds: ['c1'],
    studentsOnly: true,
  });
  assert.equal(stats.studentsAdded, 1);
  const importedStudent = state.students.find((s) => s.nameAr === 'سعد فهد الدوسري');
  assert.ok(importedStudent);
  assert.equal(importedStudent.circleId, 'c1');
  assert.equal(importedStudent.stage, 'intermediate');
  assert.equal(importedStudent.currentJuz, 28);
  assert.equal(importedStudent.lastRecitationPage, 550);
  assert.equal(importedStudent.parentWhatsapp, '+966551112233');
});

test('All 114 Surahs include exact Madinah Mushaf Ayah counts summing to 6,236', () => {
  const mushaf = JSON.parse(fs.readFileSync(new URL('../data/quran-pages.json', import.meta.url), 'utf8'));
  const expectedBySurah = {};
  for (const rows of Object.values(mushaf.pages)) {
    for (const [s, a] of rows) expectedBySurah[s] = Math.max(expectedBySurah[s] || 0, Number(a));
  }
  const totalAyahs = SURAHS.reduce((sum, s) => sum + s.ayahCount, 0);
  assert.equal(totalAyahs, 6236);
  assert.equal(SURAHS[0].ayahCount, 7);   // Al-Fatihah
  assert.equal(SURAHS[1].ayahCount, 286); // Al-Baqarah
  assert.equal(SURAHS[65].ayahCount, 12); // At-Tahrim
  assert.equal(SURAHS[113].ayahCount, 6); // An-Nas
  for (const s of SURAHS) {
    assert.equal(s.ayahCount, expectedBySurah[s.num], `Surah ${s.num} ayahCount mismatch`);
  }
});











