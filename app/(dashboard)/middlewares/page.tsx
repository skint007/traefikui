"use client";

import type { Column } from "@/components/dashboard/data-table";
import { ResourceView } from "@/components/dashboard/resource-view";
import { middlewareType } from "@/lib/traefik/resources";
import type { TraefikMiddleware } from "@/lib/traefik/types";

const columns: Column<TraefikMiddleware>[] = [
  {
    header: "Type",
    accessor: (m) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{middlewareType(m)}</code>,
  },
];

export default function MiddlewaresPage() {
  return (
    <ResourceView
      kind="middleware"
      title="HTTP Middlewares"
      description="Manage and monitor Traefik HTTP middlewares"
      columns={columns}
    />
  );
}
