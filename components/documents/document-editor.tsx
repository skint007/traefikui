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
import { APIRequestError } from "@/lib/client-request";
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

const errorText = (error: unknown) => error instanceof Error ? error.message : "Request failed";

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

  const { content, revision } = file.data ?? {};
  useEffect(() => {
    if (content !== undefined) dispatch({ type: "loaded", content, revision });
  }, [content, revision]);

  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);

  const edit = useCallback((draft: string) => dispatch({ type: "edited", draft }), []);

  const save = async (expectedRevision?: string) => {
    const draft = session.draft;
    dispatch({ type: "saveStarted" });
    try {
      const saved = await actions.save(path, draft, expectedRevision);
      dispatch({ type: "saved", content: draft, revision: saved });
    } catch (error) {
      if (error instanceof APIRequestError && error.code === "conflict") dispatch({ type: "conflicted" });
      else dispatch({ type: "saveFailed", message: errorText(error) });
    }
  };

  const reload = async () => {
    const { data, error } = await file.refetch();
    if (data && !error) dispatch({ type: "reloaded", content: data.content, revision: data.revision });
    else dispatch({ type: "saveFailed", message: `Could not reload: ${errorText(error)}` });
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
          <Button onClick={() => void save(session.revision)} disabled={!dirty || saving || session.changedOnDisk}>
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

      {session.changedOnDisk && (
        <Card className="border-yellow-500">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
            <p role="alert" className="text-sm">
              This file changed on disk while you were editing.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => void reload()} disabled={saving}>
                Reload
              </Button>
              <Button variant="destructive" size="sm" onClick={() => void save()} disabled={saving}>
                Overwrite
              </Button>
            </div>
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
