"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { LAB_EXAMPLES } from "@/lib/python-lab-examples";

/// معمل البايثون. بايثون حقيقي (Pyodide) بيشتغل في Web Worker على جهاز
/// الطالب (public/python-worker.js) - ولا سطر بيتنفّذ على السيرفر.
/// - أول تشغيل بيحمّل بايثون (~10 ميجا) مرة واحدة، وبعدها المتصفح بيخزّنه.
/// - لو الكود علّق (حلقة لا نهائية) بنوقف الـ worker بعد RUN_TIMEOUT_MS أو بزر "إيقاف".

const RUN_TIMEOUT_MS = 10_000;
const CODE_KEY = "code-ai-lab-code";
const STDIN_KEY = "code-ai-lab-stdin";

type Status = "idle" | "loading" | "running";
type OutLine = { stream: "stdout" | "stderr" | "info"; text: string };

/// رسالة خطأ بايثون من غير سطور Pyodide الداخلية + شرح بالعربي لأشهر الأخطاء
function explainError(raw: string): { trace: string; hint: string | null } {
  const lines = raw.replace(/\r/g, "").split("\n");
  const start = lines.findIndex((l) => l.includes('File "main.py"'));
  const trace = (start >= 0 ? ["Traceback (most recent call last):", ...lines.slice(start)] : lines)
    .join("\n")
    .trim();
  const last = lines.filter((l) => l.trim()).pop() ?? "";
  const lineMatch = [...raw.matchAll(/File "main\.py", line (\d+)/g)].pop();
  const where = lineMatch ? ` (في السطر ${lineMatch[1]})` : "";
  const hints: [RegExp, string][] = [
    [/^IndentationError/, "مشكلة في المسافات في أول السطر. السطور اللي جوه if أو for أو def لازم تبدأ بنفس عدد المسافات."],
    [/^SyntaxError/, "في غلطة في كتابة الكود نفسه: قوس ناقص، نقطتين (:) ناقصين بعد if/for/def، أو علامة تنصيص مش مقفولة."],
    [/^NameError/, "بتستخدم اسم متغير أو دالة بايثون مش عارفاه. اتأكد إنك عرّفته قبل ما تستخدمه، وإن الحروف مكتوبة صح (الكبيرة والصغيرة بتفرق)."],
    [/^TypeError/, "بتعمل عملية على نوعين بيانات مش متوافقين، زي إنك تجمع نص على رقم. جرّب int() أو str()."],
    [/^ValueError/, "القيمة مش مناسبة، زي int(\"abc\"). اتأكد من القيمة اللي في خانة المدخلات."],
    [/^ZeroDivisionError/, "مينفعش نقسم على صفر."],
    [/^IndexError/, "بتطلب عنصر برّه حدود القائمة. أول عنصر رقمه 0، وآخر عنصر رقمه len(القائمة) - 1."],
    [/^KeyError/, "المفتاح ده مش موجود في القاموس (dict)."],
    [/^EOFError/, "البرنامج طلب input() ومفيش قيمة كفاية. اكتب القيم في خانة «المدخلات»، كل قيمة في سطر."],
    [/^ModuleNotFoundError/, "المكتبة دي مش متاحة في المعمل."],
    [/^RecursionError/, "الدالة بتنادي نفسها من غير ما تقف."],
  ];
  const hit = hints.find(([re]) => re.test(last));
  return { trace, hint: hit ? hit[1] + where : null };
}

function readSaved(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export default function PythonLab() {
  const [code, setCode] = useState(() => readSaved(CODE_KEY, LAB_EXAMPLES[0].code));
  const [stdin, setStdin] = useState(() => readSaved(STDIN_KEY, LAB_EXAMPLES[0].stdin ?? ""));
  const [output, setOutput] = useState<OutLine[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [runtimeLoaded, setRuntimeLoaded] = useState(false);
  const [errorInfo, setErrorInfo] = useState<{ trace: string; hint: string | null } | null>(null);
  const [exampleId, setExampleId] = useState("");

  const workerRef = useRef<Worker | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const outputRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  // حفظ الكود على الجهاز عشان لو قفل الصفحة يلاقيه
  useEffect(() => {
    try {
      localStorage.setItem(CODE_KEY, code);
      localStorage.setItem(STDIN_KEY, stdin);
    } catch {
      // مساحة التخزين مش متاحة - مش مشكلة
    }
  }, [code, stdin]);

  useEffect(() => {
    outputRef.current?.scrollTo({ top: outputRef.current.scrollHeight });
  }, [output]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function clearTimer() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function killWorker() {
    workerRef.current?.terminate();
    workerRef.current = null;
    clearTimer();
  }

  function getWorker(): Worker {
    if (workerRef.current) return workerRef.current;
    const w = new Worker("/python-worker.js", { type: "module" });
    w.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg.type === "ready") {
        setRuntimeLoaded(true);
        setStatus((s) => (s === "loading" ? "running" : s));
        if (timerRef.current === null) {
          // المهلة بتبدأ من أول ما بايثون يجهز، مش من وقت التحميل
          timerRef.current = setTimeout(() => {
            killWorker();
            setStatus("idle");
            setOutput((o) => [
              ...o,
              { stream: "info", text: "\n⏱️ وقفنا التشغيل: الكود خد أكتر من 10 ثواني. غالبًا في حلقة مش بتخلص (while بشرط دايمًا صح).\n" },
            ]);
          }, RUN_TIMEOUT_MS);
        }
      } else if (msg.type === "out") {
        setOutput((o) => [...o, { stream: msg.stream, text: msg.text }]);
      } else if (msg.type === "done") {
        clearTimer();
        setStatus("idle");
        if (!msg.ok) setErrorInfo(explainError(String(msg.error)));
      } else if (msg.type === "load-error") {
        killWorker();
        setStatus("idle");
        setOutput([
          { stream: "info", text: "ماقدرناش نحمّل بايثون. اتأكد إن النت شغال وجرّب تاني.\n" },
        ]);
      }
    };
    w.onerror = () => {
      killWorker();
      setStatus("idle");
      setOutput((o) => [...o, { stream: "info", text: "\nحصلت مشكلة في المعمل. جرّب تشغّل تاني.\n" }]);
    };
    workerRef.current = w;
    return w;
  }

  function run() {
    if (status !== "idle") return;
    setOutput([]);
    setErrorInfo(null);
    clearTimer();
    setStatus(runtimeLoaded ? "running" : "loading");
    getWorker().postMessage({ type: "run", code, stdin });
  }

  function stop() {
    killWorker();
    setStatus("idle");
    setOutput((o) => [...o, { stream: "info", text: "\n⏹️ وقّفت التشغيل.\n" }]);
  }

  function loadExample(id: string) {
    const ex = LAB_EXAMPLES.find((e) => e.id === id);
    setExampleId(id);
    if (!ex) return;
    setCode(ex.code);
    setStdin(ex.stdin ?? "");
    setOutput([]);
    setErrorInfo(null);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      run();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const { selectionStart: s, selectionEnd: end } = el;
      const next = code.slice(0, s) + "    " + code.slice(end);
      setCode(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = s + 4;
      });
    }
  }

  const lineCount = Math.max(code.split("\n").length, 1);
  const busy = status !== "idle";

  return (
    <div className="grid gap-5 lg:grid-cols-2 items-start select-text">
      {/* ===== المحرر ===== */}
      <section className="rounded-2xl border border-border bg-surface shadow-elevated overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5">
          <select
            value={exampleId}
            onChange={(e) => loadExample(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-border bg-canvas px-2.5 py-2 text-sm text-ink"
            aria-label="اختار مثال"
          >
            <option value="">📚 اختار مثال جاهز…</option>
            {LAB_EXAMPLES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
          {busy ? (
            <button
              type="button"
              onClick={stop}
              className="rounded-lg bg-danger px-4 py-2 text-sm font-bold text-white"
            >
              ⏹️ إيقاف
            </button>
          ) : (
            <button
              type="button"
              onClick={run}
              className="rounded-lg px-4 py-2 text-sm font-bold text-white shadow-glow"
              style={{ background: "var(--gradient-brand)" }}
              title="Ctrl + Enter"
            >
              ▶️ تشغيل
            </button>
          )}
        </div>

        <div className="flex max-h-[55vh] min-h-64 overflow-auto bg-[#0f1226]" dir="ltr">
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="select-none py-3 ps-3 pe-2 text-right font-mono text-sm leading-6 text-white/30"
          >
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={onKeyDown}
            dir="ltr"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            wrap="off"
            rows={lineCount}
            aria-label="محرر كود بايثون"
            className="flex-1 resize-none bg-transparent py-3 pe-3 font-mono text-sm leading-6 text-[#e6e9ff] caret-white outline-none whitespace-pre overflow-hidden"
          />
        </div>

        <div className="border-t border-border px-3 py-2.5">
          <label className="block text-xs font-semibold text-ink mb-1.5">
            المدخلات <span className="font-normal text-ink-soft">— القيم اللي input() هتقراها، كل قيمة في سطر</span>
          </label>
          <textarea
            value={stdin}
            onChange={(e) => setStdin(e.target.value)}
            dir="auto"
            rows={2}
            spellCheck={false}
            className="w-full resize-y rounded-lg border border-border bg-canvas px-2.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
            placeholder={"مثال:\nمحمد\n16"}
          />
        </div>
      </section>

      {/* ===== الناتج ===== */}
      <section className="rounded-2xl border border-border bg-surface shadow-elevated overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <h2 className="font-semibold text-ink text-sm">الناتج</h2>
          <span className="text-xs text-ink-soft">
            {status === "loading"
              ? "⏳ بنجهّز بايثون لأول مرة (ممكن ياخد شوية)…"
              : status === "running"
              ? "⚙️ بيشتغل…"
              : runtimeLoaded
              ? "✅ بايثون جاهز"
              : "أول تشغيل بيحمّل بايثون مرة واحدة"}
          </span>
        </div>
        <pre
          ref={outputRef}
          dir="auto"
          className="min-h-40 max-h-[50vh] overflow-auto whitespace-pre-wrap break-words bg-[#0f1226] px-3 py-3 font-mono text-sm leading-6 text-[#e6e9ff]"
        >
          {output.length === 0 && !errorInfo && !busy ? (
            <span className="text-white/40">دوس ▶️ تشغيل وهتلاقي ناتج الكود هنا.</span>
          ) : (
            output.map((o, i) => (
              <span
                key={i}
                className={o.stream === "stderr" ? "text-red-300" : o.stream === "info" ? "text-amber-200" : undefined}
              >
                {o.text}
              </span>
            ))
          )}
          {errorInfo && <span className="text-red-300">{"\n" + errorInfo.trace}</span>}
        </pre>
        {errorInfo?.hint && (
          <div className="border-t border-border bg-danger/10 px-3 py-2.5 text-sm text-ink leading-6" dir="rtl">
            <span className="font-bold text-danger">💡 يعني إيه الخطأ ده؟ </span>
            {errorInfo.hint}
          </div>
        )}
      </section>
    </div>
  );
}
