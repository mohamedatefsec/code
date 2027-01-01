/// ===== مستويات الطالب =====
/// المستوى بيتحسب من مجموع النقاط من أول الترم (lib/points.ts) - مفيش أي
/// تخزين في قاعدة البيانات. الحدود متظبطة على إن الطالب المنتظم في الترم
/// (دروس + اختبارات + حضور + مراجعة) يوصل لآخر مستوى قرب آخر الترم.

export type Level = {
  /// رقم المستوى (1 = الأول)
  rank: number;
  name: string;
  icon: string;
  /// أقل عدد نقاط للوصول للمستوى ده
  min: number;
};

export const LEVELS: Level[] = [
  { rank: 1, name: "مبتدئ", icon: "🌱", min: 0 },
  { rank: 2, name: "مستكشف", icon: "🧭", min: 100 },
  { rank: 3, name: "مبرمج", icon: "💻", min: 250 },
  { rank: 4, name: "محترف", icon: "🚀", min: 500 },
  { rank: 5, name: "خبير", icon: "🧠", min: 800 },
  { rank: 6, name: "أسطورة", icon: "👑", min: 1200 },
];

export type LevelProgress = {
  current: Level;
  next: Level | null;
  /// نسبة التقدّم من أول المستوى الحالي لحد المستوى الجاي (0 - 100)
  percent: number;
  /// فاضل كام نقطة على المستوى الجاي (0 لو وصل لآخر مستوى)
  toNext: number;
};

export function getLevel(totalPoints: number): LevelProgress {
  const points = Math.max(0, Math.floor(totalPoints));
  let index = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (points >= LEVELS[i].min) index = i;
  }
  const current = LEVELS[index];
  const next = LEVELS[index + 1] ?? null;
  if (!next) return { current, next: null, percent: 100, toNext: 0 };
  const span = next.min - current.min;
  const percent = Math.min(100, Math.max(0, Math.round(((points - current.min) / span) * 100)));
  return { current, next, percent, toNext: next.min - points };
}
