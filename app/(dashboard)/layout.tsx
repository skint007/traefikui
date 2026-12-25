"use client";

import { Sidebar } from "@/components/dashboard/sidebar";
import { ServerScopeProvider, WithServerScope } from "@/hooks/use-server-scope";
import { useSSE } from "@/hooks/use-sse";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  useSSE();

  return (
    <ServerScopeProvider>
      <div className="min-h-screen">
        <Sidebar />
        <main className="lg:pl-64">
          <div className="container mx-auto p-6 pt-20 lg:pt-6">
            <WithServerScope fallback={<p className="text-sm text-muted-foreground">Loading...</p>}>
              {children}
            </WithServerScope>
          </div>
        </main>
      </div>
    </ServerScopeProvider>
  );
}
