/** One open Document: what is on disk, what the user typed, and what is being saved. */
export interface DocumentSession {
  /** The file as last loaded or saved. Null until the first load succeeds. */
  baseline: string | null;
  /** The revision of the baseline, when the Instance reports one. */
  revision?: string;
  draft: string;
  /** The text of the save in flight. */
  saving: string | null;
  saveError: string | null;
  /** Something else changed the file while the draft had unsaved edits. */
  changedOnDisk: boolean;
}

export type DocumentEvent =
  | { type: "loaded"; content: string; revision?: string }
  | { type: "edited"; draft: string }
  | { type: "saveStarted" }
  | { type: "saved"; content: string; revision?: string }
  | { type: "saveFailed"; message: string }
  /** The save was refused because the file is no longer the baseline. */
  | { type: "conflicted" }
  /** The user chose the disk version over their draft. */
  | { type: "reloaded"; content: string; revision?: string };

export const emptySession: DocumentSession = {
  baseline: null,
  draft: "",
  saving: null,
  saveError: null,
  changedOnDisk: false,
};

export function isDirty(session: DocumentSession): boolean {
  return session.baseline !== null && session.draft !== session.baseline;
}

export function documentSession(session: DocumentSession, event: DocumentEvent): DocumentSession {
  switch (event.type) {
    case "loaded": {
      const { content, revision } = event;
      if (!isDirty(session)) {
        return { ...session, baseline: content, revision, draft: content, changedOnDisk: false };
      }
      if (content === session.baseline) return { ...session, changedOnDisk: false };
      // A refetch can see our own save before its response arrives.
      if (content === session.saving || content === session.draft) {
        return { ...session, baseline: content, revision, changedOnDisk: false };
      }
      return { ...session, changedOnDisk: true };
    }
    case "edited":
      // Before the first load there is no file for this text to belong to.
      return session.baseline === null ? session : { ...session, draft: event.draft };
    case "saveStarted":
      return { ...session, saving: session.draft, saveError: null };
    case "saved":
      return { ...session, baseline: event.content, revision: event.revision, saving: null, saveError: null, changedOnDisk: false };
    case "saveFailed":
      return { ...session, saving: null, saveError: event.message };
    case "conflicted":
      return { ...session, saving: null, changedOnDisk: true };
    case "reloaded":
      return { ...emptySession, baseline: event.content, revision: event.revision, draft: event.content };
  }
}
