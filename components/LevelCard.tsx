"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LEVELS, getLevel, type Level } from "@/lib/levels";
import { ConfettiBurst } from "@/components/brand/ConfettiBurst";
import { playAchievementChime } from "@/lib/sound";

/// بطاقة "مستواك": المستوى الحالي + شريط التقدّم للمستوى الجاي + سلّم المستويات.
/// احتفال الترقية: بنحفظ آخر مستوى الطالب شافه في localStorage (زي الشارات
/// في BadgeCelebration)، ولو المستوى الحالي أعلى منه بنحتفل مرة واحدة.
/// أول زيارة خالص (مفيش قيمة محفوظة) بنحفظ بهدوء من غير احتفال.
export function LevelCard({ studentId, totalPoints }: { studentId: string; totalPoints: number }) {
  const { current, next, percent, toNext } = getLevel(totalPoints);
  const [levelUp, setLevelUp] = useState<Level | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);

  useEffect(() => {
    const key = `seenLevel:${studentId}`;
    let seen = 0;
    try {
      seen = Number(localStorage.getItem(key) || 0);
    } catch {
      return;
    }
    const save = () => {
      try {
        localStorage.setItem(key, String(current.rank));
      } catch {
        // مش مشكلة
      }
    };
    if (seen > 0 && current.rank > seen) {
      // بنحفظ المستوى لحظة ما الاحتفال يظهر فعلًا (مش قبلها)، عشان لو الـ
      // effect اتلغى قبل الاحتفال، الاحتفال يفضل مستني الزيارة الجاية.
      const t = setTimeout(() => {
        save();
        setLevelUp(current);
        setConfettiKey(Date.now());
        playAchievementChime();
      }, 400);
      return () => clearTimeout(t);
    }
    // أول زيارة، أو نفس المستوى، أو المستوى نزل (درجة اتعدّلت): نحفظ بهدوء
    if (seen !== current.rank) save();
  }, [studentId, current]);

  return (
    <>
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-border bg-surface p-5 shadow-elevated"
        aria-label="مستواك"
      >
        <div className="flex items-center gap-4">
          <span
            className="grid place-items-center w-16 h-16 shrink-0 rounded-2xl text-4xl shadow-glow"
            style={{ background: "var(--gradient-brand)" }}
            aria-hidden="true"
          >
            {current.icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-soft">مستواك — {current.rank} من {LEVELS.length}</p>
            <h2 className="text-xl font-bold text-ink">{current.name}</h2>
            <p className="text-xs text-ink-soft mt-0.5">
              <span className="stat-figure font-bold text-primary">{totalPoints}</span> نقطة ⚡
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div
            className="h-3 w-full overflow-hidden rounded-full bg-primary-soft"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <motion.div
              className="h-full rounded-full"
              style={{ background: "var(--gradient-brand)" }}
              initial={{ width: 0 }}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
            />
          </div>
          <p className="mt-2 text-sm text-ink">
            {next ? (
              <>
                فاضلك <span className="stat-figure font-bold text-primary">{toNext}</span> نقطة وتوصل لمستوى{" "}
                <span className="font-bold">
                  {next.icon} {next.name}
                </span>
              </>
            ) : (
              <span className="font-bold">وصلت لأعلى مستوى في المنصة! أنت أسطورة 👑</span>
            )}
          </p>
        </div>

        {/* سلّم المستويات */}
        <ol className="mt-4 grid grid-cols-6 gap-1" aria-label="كل المستويات">
          {LEVELS.map((l) => {
            const reached = l.rank <= current.rank;
            return (
              <li
                key={l.rank}
                title={`${l.name} — من ${l.min} نقطة`}
                className={`flex flex-col items-center gap-1 rounded-lg py-1.5 text-center ${
                  l.rank === current.rank ? "bg-primary-soft ring-1 ring-primary/30" : ""
                }`}
              >
                <span className={`text-xl leading-none ${reached ? "" : "grayscale opacity-40"}`} aria-hidden="true">
                  {l.icon}
                </span>
                <span className={`text-[10px] leading-none ${reached ? "text-ink font-semibold" : "text-ink-soft"}`}>
                  {l.name}
                </span>
              </li>
            );
          })}
        </ol>
      </motion.section>

      <ConfettiBurst fireKey={confettiKey} count={90} />

      <AnimatePresence>
        {levelUp && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center px-4" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60"
              onClick={() => setLevelUp(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.85, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              className="relative w-full max-w-sm rounded-3xl border border-border bg-surface p-7 text-center shadow-elevated"
            >
              <motion.div
                className="mx-auto grid place-items-center w-24 h-24 rounded-3xl text-6xl shadow-glow"
                style={{ background: "var(--gradient-brand)" }}
                animate={{ rotate: [0, -8, 8, -4, 0], scale: [1, 1.08, 1] }}
                transition={{ duration: 0.9, delay: 0.2 }}
                aria-hidden="true"
              >
                {levelUp.icon}
              </motion.div>
              <p className="mt-5 text-sm font-semibold text-primary">🎉 مبروك! طلعت مستوى جديد</p>
              <h3 className="mt-1 text-2xl font-bold text-ink">{levelUp.name}</h3>
              <p className="mt-2 text-sm text-ink-soft">
                {getLevel(totalPoints).next
                  ? "كمّل كده — المستوى الجاي مستنيك."
                  : "وصلت لأعلى مستوى في المنصة. فخورين بيك!"}
              </p>
              <button
                type="button"
                onClick={() => setLevelUp(null)}
                className="mt-6 w-full rounded-xl py-3 font-bold text-white shadow-glow"
                style={{ background: "var(--gradient-brand)" }}
              >
                يلا نكمّل 💪
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
