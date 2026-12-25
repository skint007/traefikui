"use client";

import { useCallback, useEffect, useReducer, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Copy, Pencil, Save, Trash2 } from "lucide-react";
import { DeferredYamlEditor } from "@/components/editors/deferred-yaml-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { fileActions, FileSource } from "@/hooks/file-source";
import { documentSession, emptySession, isDirty } from "@/lib/documents/document-session";
import { useDraftGuard } from "@/store/draft-guard";

interface DocumentEditorProps {
  source: FileSource;
  actions: ReturnType<typeof fileActions>;
  path: string;
  onClose: () => void;
  onRename: () => void;
  onDuplicate?: () => void;
  onDelete: () => void;
  draftDetails?: (draft: string) => ReactNode;
}

/** Edits one Document. The parent gives each opened file its own key. */
export function DocumentEditor({
  source,
  actions,
  path,
  onClose,
  onRename,
  onDuplicate,
  onDelete,
  draftDetails,
}: DocumentEditorProps) {
  const file = useQuery(source.file(path));
  const [session, dispatch] = useReducer(documentSession, emptySession);
  const dirty = isDirty(session);
  const saving = session.saving !== null;
  const { pending, setDirty, leave, stay, discard } = useDraftGuard();

  const content = file.data?.content;
  useEffect(() => {
    if (content !== undefined) dispatch({ type: "loaded", content });
  }, [content]);

  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);

  const edit = useCallback((draft: string) => dispatch({ type: "edited", draft }), []);

  const save = async () => {
    const draft = session.draft;
    dispatch({ type: "saveStarted" });
    try {
      await actions.save(path, draft);
      dispatch({ type: "saved", content: draft });
    } catch (error) {
      dispatch({ type: "saveFailed", message: error instanceof Error ? error.message : "Save failed" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => leave(onClose, "Discard")}>
            <ArrowLeft className="mr-1 h-4 w-4" />
            Back
          </Button>
          <code className="rounded bg-muted px-2 py-1 text-sm">{path}</code>
          {dirty && <Badge variant="warning">Unsaved changes</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={onRename} disabled={saving}>
            <Pencil className="mr-1 h-4 w-4" />
            Rename
          </Button>
          {onDuplicate && (
            <Button variant="outline" size="sm" onClick={onDuplicate}>
              <Copy className="mr-1 h-4 w-4" />
              Duplicate
            </Button>
          )}
          <Button variant="destructive" size="sm" onClick={onDelete} disabled={saving}>
            <Trash2 className="mr-1 h-4 w-4" />
            Delete
          </Button>
          <Button onClick={save} disabled={!dirty || saving}>
            <Save className="mr-1 h-4 w-4" />
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {session.saveError && (
        <Card className="border-destructive">
          <CardContent className="pt-4">
            <p role="alert" className="text-sm text-destructive">{session.saveError}</p>
          </CardContent>
        </Card>
      )}

      {session.changedOnDisk && content !== undefined && (
        <Card className="border-yellow-500">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <p role="alert" className="text-sm">
              This file changed on disk while you were editing. Saving replaces that change.
            </p>
            <Button variant="outline" size="sm" onClick={() => dispatch({ type: "reloaded", content })}>
              Reload
            </Button>
          </CardContent>
        </Card>
      )}

      {session.baseline !== null ? (
        <>
          {draftDetails?.(session.draft)}
          <DeferredYamlEditor value={session.draft} onChange={edit} height="600px" />
        </>
      ) : file.isError ? (
        <Card className="border-destructive">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
            <p role="alert" className="text-sm text-destructive">
              Could not open {path}: {file.error.message}
            </p>
            <Button variant="outline" size="sm" onClick={() => void file.refetch()} disabled={file.isFetching}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Loading {path}...</p>
          </CardContent>
        </Card>
      )}

      {pending && (
        <ConfirmDialog
          title="Discard unsaved changes?"
          description={<>Your edits to <code>{path}</code> have not been saved.</>}
          confirmLabel={pending.confirmLabel}
          cancelLabel="Stay"
          onConfirm={discard}
          onClose={stay}
        />
      )}
    </div>
  );
}
