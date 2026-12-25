"use client";

import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { FilePlus } from "lucide-react";
import { NewFromTemplateDialog } from "@/components/config/new-from-template-dialog";
import { YamlWorkspace } from "@/components/documents/yaml-workspace";
import { configFiles } from "@/hooks/file-source";
import { useHydrated } from "@/hooks/use-hydrated";
import { useUIStore } from "@/store/ui-store";

export default function ConfigPage() {
  const hydrated = useHydrated();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Config Files</h1>
        <p className="text-muted-foreground">
          Browse and edit Traefik YAML configuration files
        </p>
      </div>
      {/* A linked file must open on the stored server, not on the default one. */}
      {hydrated && <Suspense><ConfigWorkspace /></Suspense>}
    </div>
  );
}

function ConfigWorkspace() {
  const activeServerId = useUIStore((s) => s.activeServerId);
  const source = useMemo(() => configFiles(activeServerId), [activeServerId]);
  const linkedPath = useSearchParams().get("file");

  return (
    <YamlWorkspace
      source={source}
      noun="config file"
      listTitle="Configuration Files"
      emptyMessage="No configuration files found in config directory"
      createLabel="New from Template"
      createIcon={FilePlus}
      createDialog={(dialog) => <NewFromTemplateDialog {...dialog} />}
      canDuplicate
      linkedPath={linkedPath}
    />
  );
}
