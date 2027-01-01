// مشغّل بايثون لمعمل المنصة - بيشتغل في Web Worker على جهاز الطالب نفسه
// (Pyodide = بايثون حقيقي مترجم لـ WebAssembly). مفيش أي كود بيتنفّذ على
// السيرفر، فمفيش تكلفة على Vercel ومفيش خطر أمني على المنصة.
// الصفحة بتقدر "تقتل" الـ worker ده لو الكود علّق (حلقة لا نهائية).
// لازم يتفتح كـ module worker: new Worker(url, { type: "module" }) - نسخ
// Pyodide الجديدة (314+) مش بتشتغل في الـ classic workers.

const PYODIDE_VERSION = "314.0.8";
const PYODIDE_BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const MAX_OUTPUT_CHARS = 20000;

let pyodideReady = null;
let outputChars = 0;
let outputCut = false;

function send(msg) {
  self.postMessage(msg);
}

function emit(text, stream) {
  if (outputCut) return;
  if (outputChars + text.length > MAX_OUTPUT_CHARS) {
    text = text.slice(0, Math.max(0, MAX_OUTPUT_CHARS - outputChars));
    outputCut = true;
    send({ type: "out", stream, text });
    send({ type: "out", stream: "info", text: "\n… الناتج طويل جدًا، وقفنا عرضه هنا.\n" });
    return;
  }
  outputChars += text.length;
  send({ type: "out", stream, text });
}

function loadRuntime() {
  if (!pyodideReady) {
    pyodideReady = (async () => {
      const { loadPyodide } = await import(PYODIDE_BASE + "pyodide.mjs");
      const py = await loadPyodide({ indexURL: PYODIDE_BASE });
      py.setStdout({ write: (buf) => { emit(new TextDecoder().decode(buf), "stdout"); return buf.length; } });
      py.setStderr({ write: (buf) => { emit(new TextDecoder().decode(buf), "stderr"); return buf.length; } });
      // input() بياخد القيم من خانة "المدخلات" سطر بسطر، وبيطبع السؤال والقيمة
      // عشان الناتج يبان زي التيرمنال بالظبط.
      await py.runPythonAsync(`
import builtins as _b
_lab_lines = []
def _lab_input(prompt=""):
    print(prompt, end="")
    if not _lab_lines:
        print()
        raise EOFError("البرنامج طلب input() ومفيش قيمة. اكتب القيم في خانة «المدخلات» (كل قيمة في سطر).")
    v = _lab_lines.pop(0)
    print(v)
    return v
_b.input = _lab_input
`);
      return py;
    })();
  }
  return pyodideReady;
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  if (msg.type === "preload") {
    try {
      await loadRuntime();
      send({ type: "ready" });
    } catch (err) {
      pyodideReady = null;
      send({ type: "load-error", error: String(err && err.message ? err.message : err) });
    }
    return;
  }

  if (msg.type !== "run") return;
  outputChars = 0;
  outputCut = false;

  let py;
  try {
    py = await loadRuntime();
    send({ type: "ready" });
  } catch (err) {
    pyodideReady = null;
    send({ type: "load-error", error: String(err && err.message ? err.message : err) });
    return;
  }

  try {
    const lines = String(msg.stdin || "").replace(/\r/g, "").split("\n");
    if (lines.length && lines[lines.length - 1] === "") lines.pop();
    py.globals.get("_lab_lines").clear();
    for (const l of lines) py.globals.get("_lab_lines").append(l);
    // namespace جديد في كل تشغيل عشان متغيرات التشغيلة اللي فاتت ما تأثرش
    const ns = py.globals.get("dict")();
    ns.set("__name__", "__main__");
    await py.runPythonAsync(String(msg.code || ""), { globals: ns, filename: "main.py" });
    ns.destroy();
    send({ type: "done", ok: true });
  } catch (err) {
    send({ type: "done", ok: false, error: String(err && err.message ? err.message : err) });
  }
};
