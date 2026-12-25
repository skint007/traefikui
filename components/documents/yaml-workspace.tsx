"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, FileCode, Pencil, Trash2, type LucideIcon } from "lucide-react";
import { DocumentEditor } from "@/components/documents/document-editor";
import { FilenameDialog } from "@/components/documents/filename-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { fileActions, type FileSource } from "@/hooks/file-source";
import { copyFilename, renameFilename, withoutExtension } from "@/lib/documents/yaml-filename";

type FileDialog = { action: "rename" | "duplicate" | "delete"; path: string };
type OpenDocument = { id: number; path: string };

interface YamlWorkspaceProps {
  source: FileSource;
  /** What one file is called, such as "config file". */
  noun: string;
  listTitle: string;
  emptyMessage: string;
  createLabel: string;
  createIcon: LucideIcon;
  createDialog: (dialog: {
    actions: ReturnType<typeof fileActions>;
    onCreated: (path: string) => void;
    onClose: () => void;
  }) => ReactNode;
  canDuplicate?: boolean;
  /** Opens this file, for links from other pages. */
  linkedPath?: string | null;
  draftDetails?: (draft: string) => ReactNode;
}

/** Lists the YAML files of one source and edits one of them at a time. */
export function YamlWorkspace({
  source,
  noun,
  listTitle,
  emptyMessage,
  createLabel,
  createIcon: CreateIcon,
  createDialog,
  canDuplicate = false,
  linkedPath,
  draftDetails,
}: YamlWorkspaceProps) {
  const queryClient = useQueryClient();
  const actions = useMemo(() => fileActions(queryClient, source), [queryClient, source]);
  const files = useQuery(source.list());
  const [opened, setOpened] = useState<OpenDocument | null>(null);
  const [dialog, setDialog] = useState<FileDialog | null>(null);
  const [creating, setCreating] = useState(false);

  // A Document belongs to the source it was opened from. Close it, and anything
  // aimed at the old source, when the source changes.
  const [currentSource, setCurrentSource] = useState(source);
  if (currentSource !== source) {
    setCurrentSource(source);
    setOpened(null);
    setDialog(null);
    setCreating(false);
  }

  const open = (path: string) => setOpened((last) => ({ id: (last?.id ?? 0) + 1, path }));

  useEffect(() => {
    if (linkedPath) open(linkedPath);
    // Only a new link opens a file. Switching source must not reopen an old one.
  }, [linkedPath]);

  const fileButtons = [
    { action: "rename", title: "Rename", icon: Pencil },
    ...(canDuplicate ? [{ action: "duplicate", title: "Duplicate", icon: Copy } as const] : []),
    { action: "delete", title: "Delete", icon: Trash2 },
  ] as const;

  return (
    <>
      {opened ? (
        <DocumentEditor
          key={opened.id}
          source={source}
          actions={actions}
          path={opened.path}
          onClose={() => setOpened(null)}
          onRename={() => setDialog({ action: "rename", path: opened.path })}
          onDuplicate={canDuplicate ? () => setDialog({ action: "duplicate", path: opened.path }) : undefined}
          onDelete={() => setDialog({ action: "delete", path: opened.path })}
          draftDetails={draftDetails}
        />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <FileCode className="h-5 w-5" />
                {listTitle}
              </CardTitle>
              <Button size="sm" onClick={() => setCreating(true)}>
                <CreateIcon className="mr-1 h-4 w-4" />
                {createLabel}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {files.isError && (
              <p role="alert" className="text-sm text-destructive">
                Could not refresh the file list: {files.error.message}
              </p>
            )}
            {files.isPending ? (
              <p className="text-sm text-muted-foreground">Loading files...</p>
            ) : files.data?.length === 0 ? (
              <p className="text-sm text-muted-foreground">{emptyMessage}</p>
            ) : (
              <div className="space-y-1">
                {files.data?.map((path) => (
                  <div
                    key={path}
                    className="group flex items-center justify-between rounded-lg px-3 py-2.5 transition-colors hover:bg-muted"
                  >
                    <button
                      onClick={() => open(path)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left text-sm"
                    >
                      <FileCode className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <code className="break-all">{path}</code>
                    </button>
                    <div className="flex items-center gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                      {fileButtons.map(({ action, title, icon: Icon }) => (
                        <Button
                          key={action}
                          variant="ghost"
                          size="icon"
                          className={action === "delete" ? "h-8 w-8 text-destructive hover:text-destructive" : "h-8 w-8"}
                          onClick={() => setDialog({ action, path })}
                          title={title}
                          aria-label={`${title} ${path}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {creating && createDialog({ actions, onCreated: open, onClose: () => setCreating(false) })}

      {dialog?.action === "rename" && (
        <FilenameDialog
          title={`Rename ${noun}`}
          description={<>Rename <code>{dialog.path}</code></>}
          label="New name"
          submitLabel="Rename"
          pendingLabel="Renaming..."
          initialValue={withoutExtension(dialog.path)}
          toPath={(input) => renameFilename(dialog.path, input)}
          onSubmit={async (path) => {
            if (path === dialog.path) return;
            await actions.rename(dialog.path, path);
            // The Document stays open, so its draft moves with it.
            setOpened((last) => last?.path === dialog.path ? { ...last, path } : last);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.action === "duplicate" && (
        <FilenameDialog
          title={`Duplicate ${noun}`}
          description={<>Create a copy of <code>{dialog.path}</code></>}
          label="New filename"
          submitLabel="Duplicate"
          pendingLabel="Duplicating..."
          initialValue={copyFilename(dialog.path)}
          toPath={(input) => renameFilename(dialog.path, input)}
          onSubmit={(path) => actions.duplicate(dialog.path, path)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.action === "delete" && (
        <ConfirmDialog
          title={`Delete ${noun}`}
          description={<>Delete <code>{dialog.path}</code>? This cannot be undone.</>}
          confirmLabel="Delete"
          pendingLabel="Deleting..."
          onConfirm={async () => {
            await actions.remove(dialog.path);
            setOpened((last) => last?.path === dialog.path ? null : last);
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
