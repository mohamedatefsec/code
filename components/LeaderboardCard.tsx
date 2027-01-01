"use client";

import { useState } from "react";
import { motion } from "framer-motion";

export type LeaderboardEntry = {
  id: string;
  name: string;
  points: number;
  /// الترتيب الحقيقي في المجموعة (1 = الأول) - مهم لما الطالب يظهر تحت الخمسة الأوائل
  rank: number;
  isMe: boolean;
  /// أيقونة مستوى الطالب (lib/levels.ts) من مجموع نقاطه
  levelIcon?: string;
};

type Tab = "week" | "all";

const MEDALS = ["🥇", "🥈", "🥉"];

export function LeaderboardCard({
  week,
  all,
  groupName,
}: {
  week: LeaderboardEntry[];
  all: LeaderboardEntry[];
  groupName: string | null;
}) {
  const [tab, setTab] = useState<Tab>("week");
  const entries = tab === "week" ? week : all;
  const me = entries.find((e) => e.isMe);
  const nobodyScored = entries.length > 0 && entries.every((e) => e.points === 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-xl border border-border bg-surface p-5 shadow-elevated"
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-ink flex items-center gap-2">
          <span className="text-lg">🏆</span> لوحة الصدارة
        </h3>
        {groupName && <span className="text-xs text-ink-soft">{groupName}</span>}
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-primary-soft p-1 mb-3" role="tablist">
        {(
          [
            ["week", "الأسبوع ده"],
            ["all", "الكل"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
              tab === key ? "bg-surface text-primary shadow-sm" : "text-ink-soft hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {me && (
        <p className="text-xs text-ink-soft mb-2">
          {tab === "week" ? "نقاطك الأسبوع ده" : "مجموع نقاطك"}:{" "}
          <span className="stat-figure font-bold text-primary">{me.points}</span> ⚡ — ترتيبك{" "}
          <span className="stat-figure font-bold text-ink">{me.rank}</span>
        </p>
      )}

      {entries.length === 0 ? (
        <p className="text-sm text-ink-soft py-4 text-center">لا يوجد زملاء في مجموعتك بعد.</p>
      ) : nobodyScored ? (
        <p className="text-sm text-ink-soft py-4 text-center">
          {tab === "week"
            ? "الأسبوع لسه بادئ — أول واحد يجمع نقاط يطلع الأول 🚀"
            : "لسه محدش جمع نقاط — ابدأ بدرس أو سؤال مراجعة 🚀"}
        </p>
      ) : (
        <div className="space-y-1.5">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                entry.isMe ? "bg-primary-soft border border-primary/20" : ""
              }`}
            >
              <span className="w-6 text-center shrink-0 stat-figure text-ink-soft">
                {MEDALS[entry.rank - 1] ?? entry.rank}
              </span>
              <span className={`flex-1 min-w-0 truncate ${entry.isMe ? "font-semibold text-primary" : "text-ink"}`}>
                {entry.levelIcon && (
                  <span className="me-1" title="المستوى" aria-hidden="true">
                    {entry.levelIcon}
                  </span>
                )}
                {entry.name}
                {entry.isMe && <span className="text-xs text-ink-soft font-normal"> (أنت)</span>}
              </span>
              <span className="shrink-0 stat-figure text-xs text-ink-soft">⚡ {entry.points}</span>
            </div>
          ))}
        </div>
      )}

      <p className="mt-3 text-[11px] text-ink-soft leading-relaxed">
        النقاط من: الاختبارات، الدروس اللي بتخلّصها، أسئلة المراجعة، الحضور، والشارات.
        {tab === "week" && " الترتيب الأسبوعي بيبدأ من جديد كل سبت."}
      </p>
    </motion.div>
  );
}
