"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Route, Server, Layers, Globe } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusCard } from "@/components/dashboard/status-card";
import { DataTable, SearchInput, type Column } from "@/components/dashboard/data-table";
import { ProviderBadge, StatusBadge } from "@/components/dashboard/resource-badges";
import {
  useAllServersResources,
  type GlobalResource,
} from "@/hooks/use-all-servers";
import type { ResourceKind } from "@/lib/config/resource-files";
import { compareText } from "@/lib/traefik/resources";
import { useUIStore } from "@/store/ui-store";

const TYPE_CONFIG: Record<
  ResourceKind,
  { label: string; icon: typeof Route; color: string; page: string }
> = {
  router: {
    label: "Router",
    icon: Route,
    color: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
    page: "/routers",
  },
  service: {
    label: "Service",
    icon: Server,
    color: "bg-purple-500/15 text-purple-700 dark:text-purple-400",
    page: "/services",
  },
  middleware: {
    label: "Middleware",
    icon: Layers,
    color: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    page: "/middlewares",
  },
};

function TypeBadge({ type }: { type: ResourceKind }) {
  const config = TYPE_CONFIG[type];
  const Icon = config.icon;
  return (
    <Badge variant="outline" className={`gap-1 ${config.color} border-0`}>
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
}

function ServerBadge({ name }: { name: string }) {
  return (
    <Badge variant="secondary" className="gap-1 text-xs">
      <Globe className="h-3 w-3" />
      {name}
    </Badge>
  );
}

type FilterType = ResourceKind | "all";

export default function GlobalOverviewPage() {
  const { resources, serverCounts, isLoading } = useAllServersResources();
  const setActiveServerId = useUIStore((s) => s.setActiveServerId);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<FilterType>("all");

  // Sort once per refresh. Filtering keeps the order, so typing stays cheap.
  const sorted = useMemo(() => [...resources].sort((a, b) =>
    compareText(a.serverName, b.serverName) ||
    compareText(a.type, b.type) ||
    compareText(a.name, b.name)
  ), [resources]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sorted.filter((r) =>
      (typeFilter === "all" || r.type === typeFilter) &&
      (!query || [r.name, r.detail, r.serverName, r.provider]
        .some((text) => text?.toLowerCase().includes(query)))
    );
  }, [sorted, search, typeFilter]);

  const totalRouters = Object.values(serverCounts).reduce(
    (sum, c) => sum + c.routers,
    0
  );
  const totalServices = Object.values(serverCounts).reduce(
    (sum, c) => sum + c.services,
    0
  );
  const totalMiddlewares = Object.values(serverCounts).reduce(
    (sum, c) => sum + c.middlewares,
    0
  );
  const totalServers = Object.keys(serverCounts).length;

  const columns: Column<GlobalResource>[] = [
    { header: "Name", accessor: (r) => r.name, className: "font-medium" },
    { header: "Type", accessor: (r) => <TypeBadge type={r.type} /> },
    { header: "Instance", accessor: (r) => <ServerBadge name={r.serverName} /> },
    {
      header: "Detail",
      accessor: (r) => r.detail && (
        <code className="block max-w-[300px] truncate rounded bg-muted px-1.5 py-0.5 text-xs">
          {r.detail}
        </code>
      ),
    },
    { header: "Status", accessor: (r) => <StatusBadge status={r.status} /> },
    { header: "Provider", accessor: (r) => <ProviderBadge provider={r.provider} /> },
    {
      header: "Action",
      accessor: (r) => (
        <Link
          href={`${TYPE_CONFIG[r.type].page}?search=${encodeURIComponent(r.name)}`}
          onClick={() => setActiveServerId(r.serverId)}
          className="text-xs text-primary hover:underline"
        >
          View
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Global Overview</h1>
        <p className="text-muted-foreground">
          All resources across all Traefik instances
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatusCard
          title="Total Routers"
          value={isLoading ? "..." : totalRouters}
          description={`Across ${totalServers} instance${totalServers !== 1 ? "s" : ""}`}
          icon={Route}
          variant="default"
        />
        <StatusCard
          title="Total Services"
          value={isLoading ? "..." : totalServices}
          description={`Across ${totalServers} instance${totalServers !== 1 ? "s" : ""}`}
          icon={Server}
          variant="default"
        />
        <StatusCard
          title="Total Middlewares"
          value={isLoading ? "..." : totalMiddlewares}
          description={`Across ${totalServers} instance${totalServers !== 1 ? "s" : ""}`}
          icon={Layers}
          variant="default"
        />
        <StatusCard
          title="Instances"
          value={isLoading ? "..." : totalServers}
          description={`${Object.values(serverCounts).filter((c) => !c.errors).length} healthy`}
          icon={Globe}
          variant="default"
        />
      </div>

      {/* Per-server breakdown */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Object.entries(serverCounts).map(([key, counts]) => (
          <Card key={key}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Globe className="h-4 w-4 text-muted-foreground" />
                {counts.name}
                {counts.errors > 0 && (
                  <Badge variant="destructive" className="ml-auto text-xs">
                    Error
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                <div className="flex items-center gap-1.5">
                  <Route className="h-3.5 w-3.5 text-blue-500" />
                  <span className="text-muted-foreground">Routers:</span>
                  <span className="font-medium">{counts.routers}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-purple-500" />
                  <span className="text-muted-foreground">Services:</span>
                  <span className="font-medium">{counts.services}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-amber-500" />
                  <span className="text-muted-foreground">Middlewares:</span>
                  <span className="font-medium">{counts.middlewares}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Search and filter */}
      <Card>
        <CardHeader>
          <CardTitle>Search Resources</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search by name, rule, server, or provider..."
              className="flex-1"
            />
            <div className="flex flex-wrap gap-1.5">
              {(["all", "router", "service", "middleware"] as const).map(
                (t) => (
                  <Button
                    key={t}
                    variant={typeFilter === t ? "default" : "outline"}
                    size="sm"
                    onClick={() => setTypeFilter(t)}
                  >
                    {t === "all" ? "All" : TYPE_CONFIG[t].label + "s"}
                  </Button>
                )
              )}
            </div>
          </div>

          {/* Results count */}
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? "Loading resources..."
              : `${filtered.length} result${filtered.length !== 1 ? "s" : ""}${search || typeFilter !== "all" ? " found" : " total"}`}
          </p>

          {!isLoading && (
            <DataTable
              rows={filtered}
              columns={columns}
              getRowKey={(r) => JSON.stringify([r.serverId, r.type, r.provider, r.name])}
              resetKey={JSON.stringify([search, typeFilter])}
              emptyMessage={search || typeFilter !== "all"
                ? "No matching resources found"
                : "No resources found across any instance"}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
