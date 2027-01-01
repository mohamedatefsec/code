import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { publishDueContent } from "@/lib/scheduled-publish";
import { AdminShell } from "@/components/AdminShell";
import { getPlatformName } from "@/lib/settings";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireActiveUser("admin");
  // reason عشان proxy.ts يمسح الكوكي القديم بدل ما يرجّعه هنا (حلقة تحويل)
  if (!user) redirect("/login?reason=session-ended");

  // نشر أي درس/اختبار مجدول جه ميعاده (سريع، ومحمي من التكرار)
  await publishDueContent();

  const [profile, platformName] = await Promise.all([
    db.adminProfile.findUnique({ where: { userId: user.id } }),
    getPlatformName(),
  ]);

  return (
    <AdminShell adminName={profile?.fullName ?? "المدير"} avatarUrl={profile?.avatarUrl ?? null} platformName={platformName}>
      {children}
    </AdminShell>
  );
}
