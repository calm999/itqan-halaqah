// Core analytics, weighted error scoring, mastery, pace, Juz estimation, points/badges, and shareable parent link codec

import { JUZ_LIST, getJuz, pageToJuz } from './quran-data.js?v=23';

export const MISTAKE_WEIGHTS = Object.freeze({
  memoryGap: 0.85,
  linkage: 0.50,
  tajweed: 0.25,
  selfCorrection: 0.05,
});

export const MASTERY_PENALTY_FACTOR = 20; // 1.0 weighted error/page => -20 mastery points

export function round(value, decimals = 2) {
  const factor = Math.pow(10, decimals);
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function calcWeightedMistakes(mistakes = {}) {
  const gap = Math.max(0, Number(mistakes.memoryGap) || 0);
  const link = Math.max(0, Number(mistakes.linkage) || 0);
  const taj = Math.max(0, Number(mistakes.tajweed) || 0);
  const self = Math.max(0, Number(mistakes.selfCorrection) || 0);
  return round(
    gap * MISTAKE_WEIGHTS.memoryGap +
      link * MISTAKE_WEIGHTS.linkage +
      taj * MISTAKE_WEIGHTS.tajweed +
      self * MISTAKE_WEIGHTS.selfCorrection,
    3
  );
}

export function calcErrorDensity(weightedMistakes, pagesRecited) {
  const pages = Math.max(0, Number(pagesRecited) || 0);
  if (pages <= 0) return 0;
  return round(weightedMistakes / pages, 3);
}

export function calcMasteryScore(errorDensity) {
  const density = Math.max(0, Number(errorDensity) || 0);
  const raw = 100 - density * MASTERY_PENALTY_FACTOR;
  return round(Math.max(0, Math.min(100, raw)), 1);
}

export function calcSessionMetrics(session) {
  const pages = Math.max(0.25, Number(session.pagesRecited) || 0.5);
  const weightedMistakes = calcWeightedMistakes(session.mistakes);
  const errorDensity = calcErrorDensity(weightedMistakes, pages);
  const masteryScore = calcMasteryScore(errorDensity);
  const juz = session.juz || pageToJuz(session.startPage || 1);
  return {
    pagesRecited: pages,
    weightedMistakes,
    errorDensity,
    masteryScore,
    juz,
  };
}

export function getMasteryBand(score) {
  if (score >= 90) return 'excellent';
  if (score >= 75) return 'good';
  if (score >= 60) return 'needsReview';
  return 'atRisk';
}

function toUtcDayStartMs(dateInput) {
  const d = typeof dateInput === 'string' && dateInput.length === 10
    ? new Date(`${dateInput}T00:00:00Z`)
    : new Date(dateInput);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Calculates rolling weekly Hifz (new memorization) pace over the past 28 days.
 */
export function calcWeeklyPace(sessions, referenceDate = new Date()) {
  const refDay = toUtcDayStartMs(referenceDate);
  const DAY_MS = 86400000;
  const windowStart = refDay - 28 * DAY_MS;

  const hifzRecent = sessions.filter((s) => {
    if (s.type !== 'hifz') return false;
    const t = toUtcDayStartMs(s.date);
    return t >= windowStart && t <= refDay;
  });

  if (hifzRecent.length === 0) {
    return { pagesPerWeek: 0, totalHifzPages28d: 0, sessionCount28d: 0, effectiveWeeks: 0 };
  }

  const totalPages = hifzRecent.reduce((acc, s) => acc + (Number(s.pagesRecited) || 0), 0);
  const timestamps = hifzRecent.map((s) => toUtcDayStartMs(s.date));
  const oldest = Math.min(...timestamps);
  const spanDays = Math.max(7, Math.min(28, Math.round((refDay - oldest) / DAY_MS) + 1));
  const effectiveWeeks = Math.max(1, Math.min(4, spanDays / 7));

  return {
    pagesPerWeek: round(totalPages / effectiveWeeks, 2),
    totalHifzPages28d: round(totalPages, 2),
    sessionCount28d: hifzRecent.length,
    effectiveWeeks: round(effectiveWeeks, 2),
  };
}

/**
 * Builds the 30-Juz progress map for a student combining baseline memorized Juz
 * and logged recitation sessions.
 */
export function buildJuzMap(student, studentSessions) {
  const completedSet = new Set(student.completedJuz || []);
  const activeJuzNum = Number(student.currentJuz) || 30;
  const basePagesInActive = Number(student.currentJuzBasePages) || 0;

  return JUZ_LIST.map((juz) => {
    const juzSessions = studentSessions.filter((s) => (s.juz || pageToJuz(s.startPage)) === juz.num);
    const hifzLogged = juzSessions
      .filter((s) => s.type === 'hifz')
      .reduce((acc, s) => acc + (Number(s.pagesRecited) || 0), 0);

    const totalPagesRecited = juzSessions.reduce((acc, s) => acc + (Number(s.pagesRecited) || 0), 0);
    const totalWeighted = juzSessions.reduce((acc, s) => acc + calcWeightedMistakes(s.mistakes), 0);
    const errorDensity = totalPagesRecited > 0 ? calcErrorDensity(totalWeighted, totalPagesRecited) : null;
    const masteryScore = errorDensity !== null ? calcMasteryScore(errorDensity) : null;

    let pagesCompleted = 0;
    if (completedSet.has(juz.num)) {
      pagesCompleted = juz.totalPages;
    } else if (juz.num === activeJuzNum) {
      pagesCompleted = Math.min(juz.totalPages, round(basePagesInActive + hifzLogged, 2));
    } else if (hifzLogged > 0) {
      pagesCompleted = Math.min(juz.totalPages, round(hifzLogged, 2));
    }

    const percent = round((pagesCompleted / juz.totalPages) * 100, 1);

    let status = 'not_started';
    if (pagesCompleted >= juz.totalPages) {
      status = masteryScore !== null && masteryScore < 80 ? 'completed_review' : 'mastered';
    } else if (pagesCompleted > 0 || juz.num === activeJuzNum) {
      status = 'in_progress';
    }

    return {
      ...juz,
      pagesCompleted,
      pagesRemaining: round(Math.max(0, juz.totalPages - pagesCompleted), 2),
      percent,
      status,
      sessionsCount: juzSessions.length,
      errorDensity,
      masteryScore,
      mistakes: juzSessions.reduce(
        (acc, s) => ({
          memoryGap: acc.memoryGap + (Number(s.mistakes?.memoryGap) || 0),
          linkage: acc.linkage + (Number(s.mistakes?.linkage) || 0),
          tajweed: acc.tajweed + (Number(s.mistakes?.tajweed) || 0),
          selfCorrection: acc.selfCorrection + (Number(s.mistakes?.selfCorrection) || 0),
        }),
        { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 }
      ),
    };
  });
}

/**
 * Computes full student analytics including overall mastery, error density, weekly pace,
 * active Juz completion forecast, attendance rate, points, and badges.
 */
export function calcStudentAnalytics(student, allSessions, allAttendance, referenceDate = new Date()) {
  const sessions = allSessions
    .filter((s) => s.studentId === student.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const attendance = allAttendance
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalPagesRecited = round(
    sessions.reduce((acc, s) => acc + (Number(s.pagesRecited) || 0), 0),
    2
  );
  const totalWeightedMistakes = round(
    sessions.reduce((acc, s) => acc + calcWeightedMistakes(s.mistakes), 0),
    3
  );
  const overallErrorDensity = totalPagesRecited > 0 ? calcErrorDensity(totalWeightedMistakes, totalPagesRecited) : 0;
  const overallMasteryScore = sessions.length > 0 ? calcMasteryScore(overallErrorDensity) : 100;

  const mistakeTotals = sessions.reduce(
    (acc, s) => ({
      memoryGap: acc.memoryGap + (Number(s.mistakes?.memoryGap) || 0),
      linkage: acc.linkage + (Number(s.mistakes?.linkage) || 0),
      tajweed: acc.tajweed + (Number(s.mistakes?.tajweed) || 0),
      selfCorrection: acc.selfCorrection + (Number(s.mistakes?.selfCorrection) || 0),
    }),
    { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 }
  );

  const weightedBreakdown = {
    memoryGap: round(mistakeTotals.memoryGap * MISTAKE_WEIGHTS.memoryGap, 2),
    linkage: round(mistakeTotals.linkage * MISTAKE_WEIGHTS.linkage, 2),
    tajweed: round(mistakeTotals.tajweed * MISTAKE_WEIGHTS.tajweed, 2),
    selfCorrection: round(mistakeTotals.selfCorrection * MISTAKE_WEIGHTS.selfCorrection, 2),
  };

  // Determine dominant mistake category for actionable guidance
  const topMistakeType = Object.entries(weightedBreakdown)
    .sort((a, b) => b[1] - a[1])[0]?.[1] > 0
    ? Object.entries(weightedBreakdown).sort((a, b) => b[1] - a[1])[0][0]
    : null;

  const pace = calcWeeklyPace(sessions, referenceDate);
  const juzMap = buildJuzMap(student, sessions);
  const activeJuz = juzMap.find((j) => j.num === Number(student.currentJuz)) || juzMap[29];

  // Estimated Juz Completion Date
  let estimatedDaysRemaining = null;
  let estimatedCompletionDate = null;
  let completionStatus = 'in_progress';

  if (activeJuz.pagesRemaining <= 0) {
    completionStatus = 'completed';
    estimatedDaysRemaining = 0;
  } else if (pace.pagesPerWeek > 0) {
    const weeksNeeded = activeJuz.pagesRemaining / pace.pagesPerWeek;
    estimatedDaysRemaining = Math.max(1, Math.ceil(weeksNeeded * 7));
    const est = new Date(referenceDate);
    est.setDate(est.getDate() + estimatedDaysRemaining);
    estimatedCompletionDate = est.toISOString().slice(0, 10);
  } else {
    completionStatus = 'insufficient_data';
  }

  // Attendance stats
  const attendanceCounts = attendance.reduce(
    (acc, a) => {
      acc[a.status] = (acc[a.status] || 0) + 1;
      return acc;
    },
    { present: 0, late: 0, excused: 0, absent: 0 }
  );
  const attendanceTotal = attendance.length;
  const attendedCount = attendanceCounts.present + attendanceCounts.late;
  const attendanceRate = attendanceTotal > 0 ? round((attendedCount / attendanceTotal) * 100, 1) : 100;

  // Consecutive present/late streak
  let streak = 0;
  for (const a of attendance) {
    if (a.status === 'present' || a.status === 'late') streak += 1;
    else break;
  }

  // Completed Juz count
  const completedJuzCount = juzMap.filter((j) => j.status === 'mastered' || j.status === 'completed_review').length;

  // Points calculation
  let points = 0;
  points += completedJuzCount * 250;
  points += attendanceCounts.present * 10 + attendanceCounts.late * 5;
  let highMasteryCount = 0;
  let zeroGapSessions = 0;

  for (const s of sessions) {
    const m = calcSessionMetrics(s);
    points += Math.round(m.pagesRecited * (s.type === 'hifz' ? 25 : 15));
    if (m.masteryScore >= 95) {
      points += 20;
      highMasteryCount += 1;
    } else if (m.masteryScore >= 85) {
      points += 10;
    }
    if ((Number(s.mistakes?.memoryGap) || 0) === 0 && m.pagesRecited >= 1) {
      zeroGapSessions += 1;
    }
  }

  const tajweedPerPage = totalPagesRecited > 0 ? mistakeTotals.tajweed / totalPagesRecited : 99;
  const juz30Done = juzMap[29].status === 'mastered' || juzMap[29].status === 'completed_review';

  const badges = [
    {
      id: 'mastery_star',
      unlocked: highMasteryCount >= 3,
      progress: Math.min(3, highMasteryCount),
      target: 3,
    },
    {
      id: 'steadfast_attendance',
      unlocked: attendanceTotal >= 4 && attendanceRate >= 90,
      progress: Math.round(attendanceRate),
      target: 90,
      unit: '%',
    },
    {
      id: 'juz_amma',
      unlocked: juz30Done,
      progress: Math.round(juzMap[29].percent),
      target: 100,
      unit: '%',
    },
    {
      id: 'five_juz',
      unlocked: completedJuzCount >= 5,
      progress: Math.min(5, completedJuzCount),
      target: 5,
    },
    {
      id: 'zero_gap',
      unlocked: zeroGapSessions >= 2,
      progress: Math.min(2, zeroGapSessions),
      target: 2,
    },
    {
      id: 'rising_pace',
      unlocked: pace.pagesPerWeek >= 4,
      progress: round(Math.min(4, pace.pagesPerWeek), 1),
      target: 4,
    },
    {
      id: 'tajweed_excellence',
      unlocked: totalPagesRecited >= 3 && tajweedPerPage <= 0.4,
      progress: totalPagesRecited >= 3 ? Math.max(0, Math.round((1 - Math.min(1, tajweedPerPage)) * 100)) : 0,
      target: 60,
      unit: '%',
    },
    {
      id: 'streak_five',
      unlocked: streak >= 5,
      progress: Math.min(5, streak),
      target: 5,
    },
  ];

  const isAtRisk = overallMasteryScore < 75 || (pace.pagesPerWeek > 0 && pace.pagesPerWeek < 2) || attendanceRate < 75;

  return {
    studentId: student.id,
    sessions,
    sessionsCount: sessions.length,
    totalPagesRecited,
    totalWeightedMistakes,
    overallErrorDensity,
    overallMasteryScore,
    masteryBand: getMasteryBand(overallMasteryScore),
    mistakeTotals,
    weightedBreakdown,
    topMistakeType,
    weeklyPace: pace.pagesPerWeek,
    totalHifzPages28d: pace.totalHifzPages28d,
    activeJuz,
    estimatedDaysRemaining,
    estimatedCompletionDate,
    completionStatus,
    juzMap,
    completedJuzCount,
    attendanceCounts,
    attendanceRate,
    streak,
    points,
    badges,
    unlockedBadgesCount: badges.filter((b) => b.unlocked).length,
    isAtRisk,
  };
}

export function calcCircleSummary(students, sessions, attendance, referenceDate = new Date()) {
  const analyticsList = students.map((st) => ({
    student: st,
    analytics: calcStudentAnalytics(st, sessions, attendance, referenceDate),
  }));

  const count = analyticsList.length || 1;
  const avgMastery = round(
    analyticsList.reduce((acc, x) => acc + x.analytics.overallMasteryScore, 0) / count,
    1
  );
  const avgErrorDensity = round(
    analyticsList.reduce((acc, x) => acc + x.analytics.overallErrorDensity, 0) / count,
    2
  );
  const avgWeeklyPace = round(
    analyticsList.reduce((acc, x) => acc + x.analytics.weeklyPace, 0) / count,
    2
  );
  const avgAttendance = round(
    analyticsList.reduce((acc, x) => acc + x.analytics.attendanceRate, 0) / count,
    1
  );
  const atRiskCount = analyticsList.filter((x) => x.analytics.isAtRisk).length;

  const circleMistakes = analyticsList.reduce(
    (acc, x) => ({
      memoryGap: acc.memoryGap + x.analytics.mistakeTotals.memoryGap,
      linkage: acc.linkage + x.analytics.mistakeTotals.linkage,
      tajweed: acc.tajweed + x.analytics.mistakeTotals.tajweed,
      selfCorrection: acc.selfCorrection + x.analytics.mistakeTotals.selfCorrection,
    }),
    { memoryGap: 0, linkage: 0, tajweed: 0, selfCorrection: 0 }
  );

  const circleWeighted = {
    memoryGap: round(circleMistakes.memoryGap * MISTAKE_WEIGHTS.memoryGap, 2),
    linkage: round(circleMistakes.linkage * MISTAKE_WEIGHTS.linkage, 2),
    tajweed: round(circleMistakes.tajweed * MISTAKE_WEIGHTS.tajweed, 2),
    selfCorrection: round(circleMistakes.selfCorrection * MISTAKE_WEIGHTS.selfCorrection, 2),
  };

  return {
    studentsCount: students.length,
    avgMastery,
    avgErrorDensity,
    avgWeeklyPace,
    avgAttendance,
    atRiskCount,
    circleMistakes,
    circleWeighted,
    perStudent: analyticsList,
  };
}

/**
 * Creates a compact, read-only snapshot object suitable for encoding into a shareable Parent URL.
 */
export function buildParentSnapshot(student, analytics, circleName, teacherName, generatedAt = new Date().toISOString().slice(0, 10)) {
  return {
    v: 1,
    g: generatedAt,
    s: {
      nAr: student.nameAr,
      nEn: student.nameEn,
      cAr: circleName.ar,
      cEn: circleName.en,
      tAr: teacherName.ar,
      tEn: teacherName.en,
      cj: analytics.activeJuz.num,
      cp: analytics.activeJuz.pagesCompleted,
      ct: analytics.activeJuz.totalPages,
    },
    m: {
      ms: analytics.overallMasteryScore,
      ed: analytics.overallErrorDensity,
      wp: analytics.weeklyPace,
      est: analytics.estimatedCompletionDate,
      edr: analytics.estimatedDaysRemaining,
      cs: analytics.completionStatus,
      ar: analytics.attendanceRate,
      st: analytics.streak,
      pts: analytics.points,
      cjc: analytics.completedJuzCount,
      tm: analytics.topMistakeType,
      mt: analytics.mistakeTotals,
    },
    // Compact 30-char string for 30 Juz statuses: M=mastered, R=completed_review, P=in_progress, N=not_started
    jm: analytics.juzMap
      .map((j) =>
        j.status === 'mastered' ? 'M' : j.status === 'completed_review' ? 'R' : j.status === 'in_progress' ? 'P' : 'N'
      )
      .join(''),
    bd: analytics.badges.filter((b) => b.unlocked).map((b) => b.id),
    rec: analytics.sessions.slice(0, 5).map((r) => {
      const met = calcSessionMetrics(r);
      return {
        d: r.date,
        su: r.surahNum,
        sp: r.startPage,
        ep: r.endPage,
        p: r.pagesRecited,
        ty: r.type,
        ms: met.masteryScore,
        ed: met.errorDensity,
        nt: (r.notes || '').slice(0, 100),
      };
    }),
  };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(token) {
  const pad = token.length % 4 === 0 ? '' : '='.repeat(4 - (token.length % 4));
  const b64 = token.replace(/-/g, '+').replace(/_/g, '/') + pad;
  if (typeof atob === 'function') {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function encodeParentSnapshot(snapshot) {
  return toBase64Url(JSON.stringify(snapshot));
}

export function decodeParentSnapshot(token) {
  try {
    if (!token || typeof token !== 'string') return null;
    const clean = token.replace(/^#?parent=/, '').trim();
    const json = fromBase64Url(clean);
    const parsed = JSON.parse(json);
    if (!parsed || parsed.v !== 1 || !parsed.s || !parsed.m) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getJuzMeta(num) {
  return getJuz(num);
}
