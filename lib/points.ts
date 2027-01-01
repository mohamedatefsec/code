import { db } from "@/lib/db";

/// ===== نظام النقاط (XP) =====
/// النقاط مش متخزّنة في جدول خاص: بتتحسب وقت العرض من البيانات الموجودة أصلًا
/// (الاختبارات، الدروس، أسئلة المراجعة، الحضور، الشارات)، فمفيش أي تعديل في
/// قاعدة البيانات، ولو المدرّس عدّل درجة أو حضور، النقاط تتظبط لوحدها.
///
/// كل نشاط ليه "تاريخ اكتساب" ثابت بيحدد هو في أنهي أسبوع:
/// - الاختبار: تاريخ أول تسليم (محاولة إضافية أحسن بترفع النقاط، بس في نفس الأسبوع)
/// - الدرس: تاريخ أول مرة اتفتح (firstOpenedAt) - مش completedAt، لأن الطالب
///   يقدر يلغي "خلّصت الدرس" ويدوس تاني فيتغيّر completedAt وينقل النقاط للأسبوع الجديد
/// - سؤال المراجعة: وقت الإجابة (مرة واحدة بس بقيد في قاعدة البيانات)
/// - الحضور: تاريخ الحصة
/// - الشارة: وقت منحها

export const POINTS = {
  /// أقصى نقاط للاختبار الواحد، بتتوزّع بنسبة الدرجة (80% = 40)
  quizMax: 50,
  /// بونص الدرجة النهائية (100%) بعد التصحيح النهائي
  quizPerfectBonus: 10,
  lessonCompleted: 10,
  reviewCorrect: 5,
  /// محاولة في سؤال مراجعة (غلط أو مقالي لسه ما اتراجعش)
  reviewAttempt: 1,
  attendancePresent: 5,
  attendanceLate: 2,
  badge: 20,
} as const;

export type PointsSummary = {
  /// مجموع النقاط من أول الترم
  total: number;
  /// نقاط الأسبوع الحالي (من السبت لحد الجمعة بتوقيت القاهرة)
  week: number;
  /// آخر مرة زادت فيها نقاطه - لكسر التعادل: اللي وصل للنقاط الأول ييجي قبل
  totalReachedAt: number;
  weekReachedAt: number;
};

const CAIRO = "Africa/Cairo";

/// فرق توقيت القاهرة عن UTC بالدقايق في لحظة معيّنة (بيتغيّر مع التوقيت الصيفي)
function cairoOffsetMinutes(at: Date): number {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: CAIRO, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  const m = part?.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!m) return 120;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/// بداية الأسبوع الحالي: السبت الساعة 12 بالليل بتوقيت القاهرة
export function currentWeekStart(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekdayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  const daysSinceSaturday = (weekdayIndex + 1) % 7;

  // منتصف ليل يوم السبت "كأنه UTC"، وبعدين نطرح فرق توقيت القاهرة في اللحظة دي
  const naiveUtc = Date.UTC(Number(get("year")), Number(get("month")) - 1, Number(get("day")) - daysSinceSaturday);
  const offset = cairoOffsetMinutes(new Date(naiveUtc));
  return new Date(naiveUtc - offset * 60 * 1000);
}

type Earning = { studentId: string; points: number; at: Date };

/// نقاط الاختبار حسب أحسن نسبة
export function quizPoints(bestPercentage: number, finalPerfect: boolean): number {
  const pct = Math.min(Math.max(bestPercentage, 0), 100);
  return Math.round((pct / 100) * POINTS.quizMax) + (finalPerfect ? POINTS.quizPerfectBonus : 0);
}

/// بيحسب نقاط مجموعة طلاب مرة واحدة (استعلام واحد لكل مصدر، مش لكل طالب)
export async function computePointsForStudents(
  studentIds: string[],
  now: Date = new Date()
): Promise<Map<string, PointsSummary>> {
  const result = new Map<string, PointsSummary>();
  for (const id of studentIds) result.set(id, { total: 0, week: 0, totalReachedAt: 0, weekReachedAt: 0 });
  if (studentIds.length === 0) return result;

  const where = { studentId: { in: studentIds } };
  const earnings: Earning[] = [];

  // ===== الاختبارات: أحسن محاولة لكل اختبار، وتاريخها = أول تسليم =====
  const attempts = await db.quizAttempt.findMany({
    where: { ...where, status: "submitted" },
    select: { studentId: true, quizId: true, percentage: true, submittedAt: true, needsManualGrading: true },
  });
  const perQuiz = new Map<string, { studentId: string; best: number; perfect: boolean; firstAt: Date }>();
  for (const a of attempts) {
    if (!a.submittedAt) continue;
    const key = `${a.studentId}:${a.quizId}`;
    const pct = a.percentage ?? 0;
    const perfect = pct >= 100 && !a.needsManualGrading;
    const cur = perQuiz.get(key);
    if (!cur) {
      perQuiz.set(key, { studentId: a.studentId, best: pct, perfect, firstAt: a.submittedAt });
    } else {
      cur.best = Math.max(cur.best, pct);
      cur.perfect = cur.perfect || perfect;
      if (a.submittedAt < cur.firstAt) cur.firstAt = a.submittedAt;
    }
  }
  for (const q of perQuiz.values()) {
    earnings.push({ studentId: q.studentId, points: quizPoints(q.best, q.perfect), at: q.firstAt });
  }

  // ===== الدروس: 10 نقاط لكل درس خلّصه، في أسبوع أول فتح =====
  try {
    const lessons = await db.lessonProgress.findMany({
      where: { ...where, completedAt: { not: null } },
      select: { studentId: true, firstOpenedAt: true },
    });
    for (const l of lessons) earnings.push({ studentId: l.studentId, points: POINTS.lessonCompleted, at: l.firstOpenedAt });
  } catch {
    // الجدول لسه ما اتعملش - نكمّل من غيره
  }

  // ===== أسئلة المراجعة =====
  try {
    const reviews = await db.reviewAnswer.findMany({
      where,
      select: { studentId: true, isCorrect: true, answeredAt: true },
    });
    for (const r of reviews) {
      earnings.push({
        studentId: r.studentId,
        points: r.isCorrect === true ? POINTS.reviewCorrect : POINTS.reviewAttempt,
        at: r.answeredAt,
      });
    }
  } catch {
    // الجدول لسه ما اتعملش - نكمّل من غيره
  }

  // ===== الحضور =====
  const attendance = await db.attendanceRecord.findMany({
    where: { ...where, status: { in: ["present", "late"] } },
    select: { studentId: true, status: true, session: { select: { sessionDate: true } } },
  });
  for (const r of attendance) {
    earnings.push({
      studentId: r.studentId,
      points: r.status === "present" ? POINTS.attendancePresent : POINTS.attendanceLate,
      at: r.session.sessionDate,
    });
  }

  // ===== الشارات =====
  const badges = await db.studentBadge.findMany({ where, select: { studentId: true, awardedAt: true } });
  for (const b of badges) earnings.push({ studentId: b.studentId, points: POINTS.badge, at: b.awardedAt });

  // ===== التجميع =====
  const weekStart = currentWeekStart(now).getTime();
  for (const e of earnings) {
    const s = result.get(e.studentId);
    if (!s || e.points <= 0) continue;
    const t = e.at.getTime();
    s.total += e.points;
    s.totalReachedAt = Math.max(s.totalReachedAt, t);
    if (t >= weekStart) {
      s.week += e.points;
      s.weekReachedAt = Math.max(s.weekReachedAt, t);
    }
  }
  return result;
}

export type RankedEntry = { id: string; points: number; reachedAt: number };

/// ترتيب تنازلي بالنقاط، ولو متساويين: اللي وصل للنقاط الأول (reachedAt أصغر) ييجي قبل
export function rankByPoints(entries: RankedEntry[]): RankedEntry[] {
  return [...entries].sort((a, b) => b.points - a.points || a.reachedAt - b.reachedAt);
}
