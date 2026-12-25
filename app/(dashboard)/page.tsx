"use client";

import { Route, Server, Layers, Globe } from "lucide-react";
import { StatusBadge } from "@/components/dashboard/resource-badges";
import { StatusCard } from "@/components/dashboard/status-card";
import { useRouters, useServices, useMiddlewares, useEntrypoints } from "@/hooks/use-traefik";
import { useServerScope } from "@/hooks/use-server-scope";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function DashboardPage() {
  const { serverId } = useServerScope();
  const { data: routers, error: routersError } = useRouters();
  const { data: services, error: servicesError } = useServices();
  const { data: middlewares, error: middlewaresError } = useMiddlewares();
  const { data: entrypoints, error: entrypointsError } = useEntrypoints();
  const error = routersError ?? servicesError ?? middlewaresError ?? entrypointsError;
  // Each card fills in on its own, so one slow list does not hold back the rest.
  const count = (list: unknown[] | undefined) => list?.length ?? (error ? "-" : "...");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Overview of your Traefik instance
        </p>
      </div>

      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p role="alert" className="text-sm text-destructive">
              {error.message}. {serverId
                ? "Check this server and its agent in Settings."
                : "Check that TRAEFIK_API_URL points to the Traefik API."}
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatusCard
          title="Routers"
          value={count(routers)}
          description={
            routers
              ? `${routers.filter((r) => r.status === "enabled").length} enabled`
              : undefined
          }
          icon={Route}
          variant="default"
        />
        <StatusCard
          title="Services"
          value={count(services)}
          description={
            services
              ? `${services.filter((s) => s.status === "enabled").length} enabled`
              : undefined
          }
          icon={Server}
          variant="default"
        />
        <StatusCard
          title="Middlewares"
          value={count(middlewares)}
          icon={Layers}
          variant="default"
        />
        <StatusCard
          title="Entrypoints"
          value={count(entrypoints)}
          icon={Globe}
          variant="default"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Routers</CardTitle>
          </CardHeader>
          <CardContent>
            {!routers ? (
              <p className="text-sm text-muted-foreground">{routersError ? "Not available" : "Loading..."}</p>
            ) : routers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No routers found</p>
            ) : (
              <div className="space-y-3">
                {routers.slice(0, 5).map((router) => (
                  <div
                    key={router.name}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{router.name}</p>
                      <p className="text-xs text-muted-foreground font-mono">
                        {router.rule}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={router.status} />
                      <Badge variant="outline">{router.provider}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Entrypoints</CardTitle>
          </CardHeader>
          <CardContent>
            {!entrypoints ? (
              <p className="text-sm text-muted-foreground">{entrypointsError ? "Not available" : "Loading..."}</p>
            ) : entrypoints.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No entrypoints found
              </p>
            ) : (
              <div className="space-y-3">
                {entrypoints.map((ep) => (
                  <div
                    key={ep.name}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div>
                      <p className="text-sm font-medium">{ep.name}</p>
                      <p className="text-xs text-muted-foreground font-mono">
                        {ep.address}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
