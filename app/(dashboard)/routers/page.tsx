"use client";

import type { Column } from "@/components/dashboard/data-table";
import { ResourceView } from "@/components/dashboard/resource-view";
import { Badge } from "@/components/ui/badge";
import type { TraefikRouter } from "@/lib/traefik/types";

const columns: Column<TraefikRouter>[] = [
  {
    header: "Rule",
    accessor: (r) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{r.rule}</code>,
  },
  {
    header: "Entrypoints",
    accessor: (r) => (
      <div className="flex flex-wrap gap-1">
        {r.entryPoints?.map((ep) => (
          <Badge key={ep} variant="secondary" className="text-xs">{ep}</Badge>
        ))}
      </div>
    ),
  },
  { header: "Service", accessor: (r) => r.service },
  {
    header: "TLS",
    accessor: (r) => <Badge variant={r.tls ? "success" : "secondary"}>{r.tls ? "Yes" : "No"}</Badge>,
  },
];

export default function RoutersPage() {
  return (
    <ResourceView
      kind="router"
      title="HTTP Routers"
      description="Manage and monitor Traefik HTTP routers"
      columns={columns}
    />
  );
}
