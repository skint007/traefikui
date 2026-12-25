"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { templateFiles, type fileActions } from "@/hooks/file-source";
import { extractVariables, applyVariables } from "@/lib/config/template-utils";
import { toYamlFilename } from "@/lib/documents/yaml-filename";

const templates = templateFiles();

interface NewFromTemplateDialogProps {
  actions: ReturnType<typeof fileActions>;
  onCreated: (filePath: string) => void;
  onClose: () => void;
}

/** Mount it only while it is needed, so templates load on demand. */
export function NewFromTemplateDialog({ actions, onCreated, onClose }: NewFromTemplateDialogProps) {
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [variables, setVariables] = useState<Record<string, string>>({});

  const files = useQuery(templates.list());
  const template = useQuery({
    ...templates.file(selectedTemplate ?? ""),
    enabled: selectedTemplate !== null,
  });
  const variableNames = template.data ? extractVariables(template.data.content) : [];
  const path = toYamlFilename(fileName);
  const loadError = files.error ?? template.error;

  const create = useMutation({
    mutationFn: async (content: string) => {
      await actions.create(path, content);
      onCreated(path);
    },
    onSuccess: onClose,
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!template.data || !path || create.isPending) return;
    const values = Object.fromEntries(variableNames.map((name) => [name, variables[name] ?? ""]));
    create.mutate(applyVariables(template.data.content, values));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New from Template</DialogTitle>
          <DialogDescription>
            Create a new config file from a template
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="template">Template</Label>
              <Select
                value={selectedTemplate ?? ""}
                onValueChange={(v) => setSelectedTemplate(v || null)}
              >
                <SelectTrigger id="template">
                  <SelectValue placeholder="Select a template..." />
                </SelectTrigger>
                <SelectContent>
                  {files.data?.map((file) => (
                    <SelectItem key={file} value={file}>
                      {file}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {files.data?.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No templates yet. Add one on the Templates page.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="file-name">Filename</Label>
              <Input
                id="file-name"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="e.g. my-service.yaml"
              />
            </div>

            {variableNames.length > 0 && (
              <div className="space-y-3">
                <Label className="text-sm font-medium">Template Variables</Label>
                {variableNames.map((name) => (
                  <div key={name} className="space-y-1">
                    <Label htmlFor={`var-${name}`} className="text-xs text-muted-foreground">
                      {`{{${name}}}`}
                    </Label>
                    <Input
                      id={`var-${name}`}
                      value={variables[name] ?? ""}
                      onChange={(e) =>
                        setVariables((prev) => ({
                          ...prev,
                          [name]: e.target.value,
                        }))
                      }
                      placeholder={name}
                    />
                  </div>
                ))}
              </div>
            )}

            {(loadError ?? create.error) && (
              <p role="alert" className="text-sm text-destructive">
                {(loadError ?? create.error)?.message}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!template.data || !path || create.isPending}>
              {create.isPending ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
