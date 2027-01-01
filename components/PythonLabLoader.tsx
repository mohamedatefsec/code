"use client";

import dynamic from "next/dynamic";

/// المعمل بيقرا الكود المحفوظ من localStorage أول ما يفتح، فبنعرضه على
/// المتصفح بس (من غير SSR) عشان مايحصلش اختلاف بين السيرفر والمتصفح.
export const PythonLab = dynamic(() => import("./PythonLab"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-ink-soft">جاري فتح المعمل…</div>
  ),
});
