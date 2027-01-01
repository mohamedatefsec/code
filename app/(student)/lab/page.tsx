import { PythonLab } from "@/components/PythonLabLoader";

export const metadata = { title: "معمل البايثون" };

/// معمل البايثون: الطالب يكتب كود ويشغّله على جهازه (Pyodide في Web Worker).
/// الحماية (طالب مسجّل ونشط) من app/(student)/layout.tsx و proxy.ts.
export default function PythonLabPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink flex items-center gap-2">
          <span aria-hidden="true">🐍</span> معمل البايثون
        </h1>
        <p className="text-sm text-ink-soft mt-1">
          اكتب كود بايثون وشغّله على طول. جرّب الأمثلة، عدّل فيها، واتعلّم من الأخطاء — مفيش حاجة هتبوظ.
        </p>
      </div>
      <PythonLab />
    </div>
  );
}
