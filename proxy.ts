import { NextRequest, NextResponse } from "next/server";
import { jwtVerify, SignJWT, type JWTPayload } from "jose";
import { SESSION_COOKIE, REMEMBER_SESSION_SECONDS, RENEW_AFTER_SECONDS } from "./lib/session-config";

function getSecretKey() {
  return new TextEncoder().encode(process.env.JWT_SECRET);
}

async function readSession(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (payload.role === "admin" || payload.role === "student") {
      return { userId: payload.userId as string, role: payload.role as "admin" | "student", payload };
    }
    return null;
  } catch {
    return null;
  }
}

/// تجديد جلسة "افتكرني": لو عدّى على إصدار التوكن أكتر من يوم، بنصدر توكن جديد
/// بنفس البيانات بالظبط (ومنها sessionId، فقيد الجهاز الواحد زي ما هو) وصلاحية
/// 30 يوم من النهارده. كده الطالب اللي بيفتح المنصة باستمرار مش بيخرج أبدًا.
async function renewIfNeeded(payload: JWTPayload, res: NextResponse) {
  if (payload.remember !== true) return res;
  const issuedAt = typeof payload.iat === "number" ? payload.iat : 0;
  if (Date.now() / 1000 - issuedAt < RENEW_AFTER_SECONDS) return res;
  try {
    const { userId, role, sessionId } = payload;
    const token = await new SignJWT({ userId, role, sessionId, remember: true })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(`${REMEMBER_SESSION_SECONDS}s`)
      .sign(getSecretKey());
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: REMEMBER_SESSION_SECONDS,
    });
  } catch {
    // لو التجديد فشل لأي سبب، الجلسة الحالية لسه صالحة - نكمّل عادي
  }
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await readSession(req);

  const isAdminArea = pathname.startsWith("/admin");
  const isStudentArea = pathname.startsWith("/dashboard") || pathname.startsWith("/lessons") || pathname.startsWith("/quizzes") || pathname.startsWith("/results") || pathname.startsWith("/review") || pathname.startsWith("/profile") || pathname.startsWith("/lab");

  // منطقة الأدمن: تتطلب دور admin
  if (isAdminArea) {
    if (!session || session.role !== "admin") {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // منطقة الطالب: تتطلب دور student
  if (isStudentArea) {
    if (!session || session.role !== "student") {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // مستخدم مسجّل دخوله بالفعل يحاول فتح صفحة تسجيل الدخول → حوّله للوحته
  if (pathname === "/login" && session) {
    // الصفحة المحمية (layout) هي اللي بعتته هنا بسبب (reason=session-ended
    // أو blocked): التوقيع سليم بس الجلسة اتلغت في قاعدة البيانات (دخل من
    // جهاز تاني، أو الحساب اتعطّل). لو حوّلناه للوحته تاني هيرجع هنا تاني
    // = حلقة تحويل لا نهائية ("تم توجيهك مرات كثيرة جدًا"). فنمسح الكوكي
    // القديم ونسيبه يشوف صفحة الدخول ورسالة السبب.
    if (req.nextUrl.searchParams.has("reason")) {
      const res = NextResponse.next();
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    const target = session.role === "admin" ? "/admin/dashboard" : "/dashboard";
    return renewIfNeeded(session.payload, NextResponse.redirect(new URL(target, req.url)));
  }

  return session ? renewIfNeeded(session.payload, NextResponse.next()) : NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/dashboard/:path*",
    "/lessons/:path*",
    "/quizzes/:path*",
    "/results/:path*",
    "/review/:path*",
    "/profile/:path*",
    "/lab/:path*",
    "/login",
  ],
};
