"use client";

import type { Column } from "@/components/dashboard/data-table";
import { ResourceView } from "@/components/dashboard/resource-view";
import { Badge } from "@/components/ui/badge";
import type { TraefikService } from "@/lib/traefik/types";

const columns: Column<TraefikService>[] = [
  { header: "Type", accessor: (s) => <Badge variant="outline">{s.type ?? "loadbalancer"}</Badge> },
  {
    header: "Servers",
    accessor: (s) => {
      const servers = s.loadBalancer?.servers;
      if (!servers?.length) return <span className="text-muted-foreground">-</span>;
      return (
        <div className="space-y-0.5">
          {servers.map((server, index) => (
            <div key={index} className="font-mono text-xs">{server.url}</div>
          ))}
        </div>
      );
    },
  },
  {
    header: "Health Check",
    accessor: (s) => (
      <Badge variant={s.loadBalancer?.healthCheck ? "success" : "secondary"}>
        {s.loadBalancer?.healthCheck ? "Enabled" : "None"}
      </Badge>
    ),
  },
];

export default function ServicesPage() {
  return (
    <ResourceView
      kind="service"
      title="HTTP Services"
      description="Manage and monitor Traefik HTTP services"
      columns={columns}
    />
  );
}
