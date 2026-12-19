import { AdminLogin } from "@/features/admin/AdminLogin";
import { AdminPanel } from "@/features/admin/AdminPanel";
import { getAdminSession } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await getAdminSession();
  if (!admin) {
    return <AdminLogin />;
  }
  return (
    <AdminPanel
      adminUsername={admin.username}
      adminUserId={admin.userId}
      isEnvAdmin={admin.kind === "env"}
    />
  );
}
