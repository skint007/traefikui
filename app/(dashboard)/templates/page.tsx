"use client";

import { Plus } from "lucide-react";
import { FilenameDialog } from "@/components/documents/filename-dialog";
import { YamlWorkspace } from "@/components/documents/yaml-workspace";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { templateFiles } from "@/hooks/file-source";
import { extractVariables } from "@/lib/config/template-utils";
import { toYamlFilename } from "@/lib/documents/yaml-filename";

const source = templateFiles();

const starterContent = (path: string) =>
  `# Template: ${path}\n# Use {{variable_name}} for placeholders\n`;

export default function TemplatesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Templates</h1>
        <p className="text-muted-foreground">
          Manage YAML templates with variable placeholders
        </p>
      </div>
      <YamlWorkspace
        source={source}
        noun="template"
        listTitle="Template Files"
        emptyMessage="No templates found. Create one to get started."
        createLabel="New Template"
        createIcon={Plus}
        createDialog={({ actions, onCreated, onClose }) => (
          <FilenameDialog
            title="New template"
            description="Create a new YAML template file"
            label="Template name"
            submitLabel="Create"
            pendingLabel="Creating..."
            placeholder="e.g. web-service.yaml"
            toPath={toYamlFilename}
            onSubmit={async (path) => {
              await actions.create(path, starterContent(path));
              onCreated(path);
            }}
            onClose={onClose}
          />
        )}
        draftDetails={(draft) => <DetectedVariables draft={draft} />}
      />
    </div>
  );
}

function DetectedVariables({ draft }: { draft: string }) {
  const variables = extractVariables(draft);
  if (variables.length === 0) return null;

  return (
    <Card>
      <CardContent className="pt-4">
        <p className="mb-2 text-sm text-muted-foreground">Detected variables:</p>
        <div className="flex flex-wrap gap-2">
          {variables.map((name) => (
            <Badge key={name} variant="secondary">{`{{${name}}}`}</Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
