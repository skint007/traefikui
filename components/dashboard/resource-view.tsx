"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { DataTable, SearchInput, type Column } from "@/components/dashboard/data-table";
import { ProviderBadge, StatusBadge } from "@/components/dashboard/resource-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { resourcePollingOptions } from "@/hooks/refresh-policy";
import { traefikQueries } from "@/hooks/traefik-queries";
import { useServerScope } from "@/hooks/use-server-scope";
import { findResourceFile, type ResourceKind } from "@/lib/config/resource-files";
import { filterTableRows } from "@/lib/table-pagination";
import { sortByProviderThenName, type Resource, type ResourceByKind } from "@/lib/traefik/resources";
import { useUIStore } from "@/store/ui-store";

interface ResourceViewProps<K extends ResourceKind> {
  kind: K;
  title: string;
  description: string;
  /** Shown between the name and the status, which every Resource has. */
  columns: Column<ResourceByKind[K]>[];
}

/** Lists one kind of Resource on the active server. */
export function ResourceView<K extends ResourceKind>(props: ResourceViewProps<K>) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{props.title}</h1>
        <p className="text-muted-foreground">{props.description}</p>
      </div>
      <Suspense><ResourceList {...props} /></Suspense>
    </div>
  );
}

const nameOf = (resource: Resource) => resource.name ?? "";

function ResourceList<K extends ResourceKind>({ kind, columns }: ResourceViewProps<K>) {
  const plural = `${kind}s` as const;
  const { serverId } = useServerScope();
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  // The kind picks both the query and the row type, which TypeScript cannot follow.
  const options = traefikQueries[plural](serverId) as unknown as UseQueryOptions<ResourceByKind[K][]>;
  const { data, error } = useQuery({ ...options, ...resourcePollingOptions(pollingInterval) });
  const { data: files } = useQuery(traefikQueries.resourceMap(serverId));

  const linkedSearch = useSearchParams().get("search");
  const [search, setSearch] = useState(linkedSearch ?? "");
  const sorted = useMemo(() => sortByProviderThenName(data ?? []), [data]);
  const rows = useMemo(() => filterTableRows({
    data: sorted,
    search,
    searchField: nameOf,
    prioritizeExactMatch: search === linkedSearch,
  }), [sorted, search, linkedSearch]);

  const allColumns: Column<ResourceByKind[K]>[] = [
    { header: "Name", accessor: (row) => <span className="font-medium">{row.name}</span> },
    ...columns,
    { header: "Status", accessor: (row) => <StatusBadge status={row.status} /> },
    {
      header: "Provider",
      accessor: (row) => (
        <ProviderBadge provider={row.provider} configFile={findResourceFile(files, kind, row.name)} />
      ),
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>All <span className="capitalize">{plural}</span></CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {data ? `Could not refresh. Showing the last known ${plural}: ` : `Failed to load ${plural}: `}
            {error.message}
          </p>
        )}
        {data ? (
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Filter by name..." className="max-w-sm" />
            <DataTable
              rows={rows}
              columns={allColumns}
              getRowKey={(row) => JSON.stringify([serverId, row.provider, row.name])}
              resetKey={JSON.stringify([serverId, search])}
              emptyMessage={search ? "No matching results" : `No ${plural} found`}
            />
          </>
        ) : !error && (
          <p className="text-sm text-muted-foreground">Loading {plural}...</p>
        )}
      </CardContent>
    </Card>
  );
}
