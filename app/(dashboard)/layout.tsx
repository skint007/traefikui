import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { QueryProvider } from "./query-provider";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <DashboardShell>{children}</DashboardShell>
    </QueryProvider>
  );
}
