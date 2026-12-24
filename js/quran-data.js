// Complete Madinah Mushaf (604 pages) metadata: 30 Juz & 114 Surahs (Arabic + English)

// [num, arabicName, englishName, startPage, endPage]
const RAW_SURAHS = [
  [1, 'الفاتحة', 'Al-Fatihah', 1, 1],
  [2, 'البقرة', 'Al-Baqarah', 2, 49],
  [3, 'آل عمران', 'Ali Imran', 50, 76],
  [4, 'النساء', 'An-Nisa', 77, 106],
  [5, 'المائدة', 'Al-Maidah', 106, 127],
  [6, 'الأنعام', 'Al-Anam', 128, 150],
  [7, 'الأعراف', 'Al-Araf', 151, 176],
  [8, 'الأنفال', 'Al-Anfal', 177, 186],
  [9, 'التوبة', 'At-Tawbah', 187, 207],
  [10, 'يونس', 'Yunus', 208, 221],
  [11, 'هود', 'Hud', 221, 235],
  [12, 'يوسف', 'Yusuf', 235, 248],
  [13, 'الرعد', 'Ar-Rad', 249, 255],
  [14, 'إبراهيم', 'Ibrahim', 255, 261],
  [15, 'الحجر', 'Al-Hijr', 262, 267],
  [16, 'النحل', 'An-Nahl', 267, 281],
  [17, 'الإسراء', 'Al-Isra', 282, 293],
  [18, 'الكهف', 'Al-Kahf', 293, 304],
  [19, 'مريم', 'Maryam', 305, 312],
  [20, 'طه', 'Taha', 312, 321],
  [21, 'الأنبياء', 'Al-Anbiya', 322, 331],
  [22, 'الحج', 'Al-Hajj', 332, 341],
  [23, 'المؤمنون', 'Al-Muminun', 342, 349],
  [24, 'النور', 'An-Nur', 350, 359],
  [25, 'الفرقان', 'Al-Furqan', 359, 366],
  [26, 'الشعراء', 'Ash-Shuara', 367, 376],
  [27, 'النمل', 'An-Naml', 377, 385],
  [28, 'القصص', 'Al-Qasas', 385, 396],
  [29, 'العنكبوت', 'Al-Ankabut', 396, 404],
  [30, 'الروم', 'Ar-Rum', 404, 410],
  [31, 'لقمان', 'Luqman', 411, 414],
  [32, 'السجدة', 'As-Sajdah', 415, 417],
  [33, 'الأحزاب', 'Al-Ahzab', 418, 427],
  [34, 'سبأ', 'Saba', 428, 434],
  [35, 'فاطر', 'Fatir', 434, 440],
  [36, 'يس', 'Ya-Sin', 440, 445],
  [37, 'الصافات', 'As-Saffat', 446, 452],
  [38, 'ص', 'Sad', 453, 458],
  [39, 'الزمر', 'Az-Zumar', 458, 467],
  [40, 'غافر', 'Ghafir', 467, 476],
  [41, 'فصلت', 'Fussilat', 477, 482],
  [42, 'الشورى', 'Ash-Shura', 483, 489],
  [43, 'الزخرف', 'Az-Zukhruf', 489, 495],
  [44, 'الدخان', 'Ad-Dukhan', 496, 498],
  [45, 'الجاثية', 'Al-Jathiyah', 499, 502],
  [46, 'الأحقاف', 'Al-Ahqaf', 502, 506],
  [47, 'محمد', 'Muhammad', 507, 510],
  [48, 'الفتح', 'Al-Fath', 511, 515],
  [49, 'الحجرات', 'Al-Hujurat', 515, 517],
  [50, 'ق', 'Qaf', 518, 520],
  [51, 'الذاريات', 'Adh-Dhariyat', 520, 523],
  [52, 'الطور', 'At-Tur', 523, 525],
  [53, 'النجم', 'An-Najm', 526, 528],
  [54, 'القمر', 'Al-Qamar', 528, 531],
  [55, 'الرحمن', 'Ar-Rahman', 531, 534],
  [56, 'الواقعة', 'Al-Waqiah', 534, 537],
  [57, 'الحديد', 'Al-Hadid', 537, 541],
  [58, 'المجادلة', 'Al-Mujadila', 542, 545],
  [59, 'الحشر', 'Al-Hashr', 545, 548],
  [60, 'الممتحنة', 'Al-Mumtahanah', 549, 551],
  [61, 'الصف', 'As-Saf', 551, 552],
  [62, 'الجمعة', 'Al-Jumuah', 553, 554],
  [63, 'المنافقون', 'Al-Munafiqun', 554, 555],
  [64, 'التغابن', 'At-Taghabun', 556, 557],
  [65, 'الطلاق', 'At-Talaq', 558, 559],
  [66, 'التحريم', 'At-Tahrim', 560, 561],
  [67, 'الملك', 'Al-Mulk', 562, 564],
  [68, 'القلم', 'Al-Qalam', 564, 566],
  [69, 'الحاقة', 'Al-Haqqah', 566, 568],
  [70, 'المعارج', 'Al-Maarij', 568, 570],
  [71, 'نوح', 'Nuh', 570, 571],
  [72, 'الجن', 'Al-Jinn', 572, 573],
  [73, 'المزمل', 'Al-Muzzammil', 574, 575],
  [74, 'المدثر', 'Al-Muddaththir', 575, 577],
  [75, 'القيامة', 'Al-Qiyamah', 577, 578],
  [76, 'الإنسان', 'Al-Insan', 578, 580],
  [77, 'المرسلات', 'Al-Mursalat', 580, 581],
  [78, 'النبأ', 'An-Naba', 582, 583],
  [79, 'النازعات', 'An-Naziat', 583, 584],
  [80, 'عبس', 'Abasa', 585, 585],
  [81, 'التكوير', 'At-Takwir', 586, 586],
  [82, 'الانفطار', 'Al-Infitar', 587, 587],
  [83, 'المطففين', 'Al-Mutaffifin', 587, 589],
  [84, 'الانشقاق', 'Al-Inshiqaq', 589, 589],
  [85, 'البروج', 'Al-Buruj', 590, 590],
  [86, 'الطارق', 'At-Tariq', 591, 591],
  [87, 'الأعلى', 'Al-Ala', 591, 592],
  [88, 'الغاشية', 'Al-Ghashiyah', 592, 592],
  [89, 'الفجر', 'Al-Fajr', 593, 594],
  [90, 'البلد', 'Al-Balad', 594, 594],
  [91, 'الشمس', 'Ash-Shams', 595, 595],
  [92, 'الليل', 'Al-Layl', 595, 596],
  [93, 'الضحى', 'Ad-Duhaa', 596, 596],
  [94, 'الشرح', 'Ash-Sharh', 596, 596],
  [95, 'التين', 'At-Tin', 597, 597],
  [96, 'العلق', 'Al-Alaq', 597, 597],
  [97, 'القدر', 'Al-Qadr', 598, 598],
  [98, 'البينة', 'Al-Bayyinah', 598, 599],
  [99, 'الزلزلة', 'Az-Zalzalah', 599, 599],
  [100, 'العاديات', 'Al-Adiyat', 599, 600],
  [101, 'القارعة', 'Al-Qariah', 600, 600],
  [102, 'التكاثر', 'At-Takathur', 600, 600],
  [103, 'العصر', 'Al-Asr', 601, 601],
  [104, 'الهمزة', 'Al-Humazah', 601, 601],
  [105, 'الفيل', 'Al-Fil', 601, 601],
  [106, 'قريش', 'Quraysh', 602, 602],
  [107, 'الماعون', 'Al-Maun', 602, 602],
  [108, 'الكوثر', 'Al-Kawthar', 602, 602],
  [109, 'الكافرون', 'Al-Kafirun', 603, 603],
  [110, 'النصر', 'An-Nasr', 603, 603],
  [111, 'المسد', 'Al-Masad', 603, 603],
  [112, 'الإخلاص', 'Al-Ikhlas', 604, 604],
  [113, 'الفلق', 'Al-Falaq', 604, 604],
  [114, 'الناس', 'An-Nas', 604, 604],
];

const RAW_SURAH_MAP = new Map(RAW_SURAHS.map(([num, ar, en]) => [num, { ar, en }]));

const RAW_JUZ_LIST = [
  { num: 1, openingAr: 'الم', openingEn: 'Alif Lam Mim', startPage: 1, endPage: 21, startSurah: 1, endSurah: 2 },
  { num: 2, openingAr: 'سيقول', openingEn: 'Sayaqul', startPage: 22, endPage: 41, startSurah: 2, endSurah: 2 },
  { num: 3, openingAr: 'تلك الرسل', openingEn: 'Tilkal Rusul', startPage: 42, endPage: 61, startSurah: 2, endSurah: 3 },
  { num: 4, openingAr: 'لن تنالوا', openingEn: 'Lan Tanalu', startPage: 62, endPage: 81, startSurah: 3, endSurah: 4 },
  { num: 5, openingAr: 'والمحصنات', openingEn: 'Wal Muhsanat', startPage: 82, endPage: 101, startSurah: 4, endSurah: 4 },
  { num: 6, openingAr: 'لا يحب الله', openingEn: 'La Yuhibbullah', startPage: 102, endPage: 121, startSurah: 4, endSurah: 5 },
  { num: 7, openingAr: 'وإذا سمعوا', openingEn: 'Wa Idha Samiu', startPage: 122, endPage: 141, startSurah: 5, endSurah: 6 },
  { num: 8, openingAr: 'ولو أننا', openingEn: 'Wa Law Annana', startPage: 142, endPage: 161, startSurah: 6, endSurah: 7 },
  { num: 9, openingAr: 'قال الملأ', openingEn: 'Qalal Mala', startPage: 162, endPage: 181, startSurah: 7, endSurah: 8 },
  { num: 10, openingAr: 'واعلموا', openingEn: 'Wa Alamu', startPage: 182, endPage: 201, startSurah: 8, endSurah: 9 },
  { num: 11, openingAr: 'يعتذرون', openingEn: 'Yatadhirun', startPage: 202, endPage: 221, startSurah: 9, endSurah: 11 },
  { num: 12, openingAr: 'وما من دابة', openingEn: 'Wa Ma Min Dabbah', startPage: 222, endPage: 241, startSurah: 11, endSurah: 12 },
  { num: 13, openingAr: 'وما أبرئ', openingEn: 'Wa Ma Ubarri', startPage: 242, endPage: 261, startSurah: 12, endSurah: 14 },
  { num: 14, openingAr: 'ربما', openingEn: 'Rubama', startPage: 262, endPage: 281, startSurah: 15, endSurah: 16 },
  { num: 15, openingAr: 'سبحان الذي', openingEn: 'Subhanalladhi', startPage: 282, endPage: 301, startSurah: 17, endSurah: 18 },
  { num: 16, openingAr: 'قال ألم', openingEn: 'Qala Alam', startPage: 302, endPage: 321, startSurah: 18, endSurah: 20 },
  { num: 17, openingAr: 'اقترب للناس', openingEn: 'Iqtaraba', startPage: 322, endPage: 341, startSurah: 21, endSurah: 22 },
  { num: 18, openingAr: 'قد أفلح', openingEn: 'Qad Aflaha', startPage: 342, endPage: 361, startSurah: 23, endSurah: 25 },
  { num: 19, openingAr: 'وقال الذين', openingEn: 'Wa Qalalladhina', startPage: 362, endPage: 381, startSurah: 25, endSurah: 27 },
  { num: 20, openingAr: 'أمن خلق', openingEn: 'Amman Khalaqa', startPage: 382, endPage: 401, startSurah: 27, endSurah: 29 },
  { num: 21, openingAr: 'اتل ما أوحي', openingEn: 'Utlu Ma Uhiya', startPage: 402, endPage: 421, startSurah: 29, endSurah: 33 },
  { num: 22, openingAr: 'ومن يقنت', openingEn: 'Wa Man Yaqnut', startPage: 422, endPage: 441, startSurah: 33, endSurah: 36 },
  { num: 23, openingAr: 'وما لي', openingEn: 'Wa Ma Liya', startPage: 442, endPage: 461, startSurah: 36, endSurah: 39 },
  { num: 24, openingAr: 'فمن أظلم', openingEn: 'Faman Azlam', startPage: 462, endPage: 481, startSurah: 39, endSurah: 41 },
  { num: 25, openingAr: 'إليه يرد', openingEn: 'Ilayhi Yuraddu', startPage: 482, endPage: 501, startSurah: 41, endSurah: 45 },
  { num: 26, openingAr: 'حم', openingEn: 'Ha Mim', startPage: 502, endPage: 521, startSurah: 46, endSurah: 51 },
  { num: 27, openingAr: 'قال فما خطبكم', openingEn: 'Qala Fama Khatbukum', startPage: 522, endPage: 541, startSurah: 51, endSurah: 57 },
  { num: 28, openingAr: 'قد سمع الله', openingEn: 'Qad Sami Allah', startPage: 542, endPage: 561, startSurah: 58, endSurah: 66 },
  { num: 29, openingAr: 'تبارك الذي', openingEn: 'Tabarakalladhi', startPage: 562, endPage: 581, startSurah: 67, endSurah: 77 },
  { num: 30, openingAr: 'عمّ', openingEn: 'Amma', startPage: 582, endPage: 604, startSurah: 78, endSurah: 114 },
];

export const JUZ_LIST = RAW_JUZ_LIST.map((j) => {
  const startS = RAW_SURAH_MAP.get(j.startSurah);
  const endS = RAW_SURAH_MAP.get(j.endSurah);
  const ar = j.startSurah === j.endSurah ? startS.ar : `${startS.ar} – ${endS.ar}`;
  const en = j.startSurah === j.endSurah ? startS.en : `${startS.en} – ${endS.en}`;
  return {
    ...j,
    ar,
    en,
    totalPages: j.endPage - j.startPage + 1,
  };
});

export function pageToJuz(page) {
  const p = Math.max(1, Math.min(604, Math.round(Number(page) || 1)));
  const found = JUZ_LIST.find((j) => p >= j.startPage && p <= j.endPage);
  return found ? found.num : 1;
}

// Exact Madinah Mushaf Ayah counts for Surahs 1..114 (sum = 6,236)
const SURAH_AYAH_COUNTS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
  54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
  14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
  29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

export const SURAHS = RAW_SURAHS.map(([num, ar, en, startPage, endPage]) => ({
  num,
  ar,
  en,
  startPage,
  endPage,
  ayahCount: SURAH_AYAH_COUNTS[num - 1] || 1,
  juz: pageToJuz(startPage),
}));

export function getSurah(num) {
  return SURAHS.find((s) => s.num === Number(num)) || SURAHS[0];
}

export function getJuz(num) {
  return JUZ_LIST.find((j) => j.num === Number(num)) || JUZ_LIST[0];
}

export function getSurahsInJuz(juzNum) {
  const j = getJuz(juzNum);
  return SURAHS.filter((s) => s.num >= j.startSurah && s.num <= j.endSurah);
}
