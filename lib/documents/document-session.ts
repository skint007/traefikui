/** One open Document: what is on disk, what the user typed, and what is being saved. */
export interface DocumentSession {
  /** The file as last loaded or saved. Null until the first load succeeds. */
  baseline: string | null;
  draft: string;
  /** The text of the save in flight. */
  saving: string | null;
  saveError: string | null;
  /** Something else changed the file while the draft had unsaved edits. */
  changedOnDisk: boolean;
}

export type DocumentEvent =
  | { type: "loaded"; content: string }
  | { type: "edited"; draft: string }
  | { type: "saveStarted" }
  | { type: "saved"; content: string }
  | { type: "saveFailed"; message: string }
  /** The user chose the disk version over their draft. */
  | { type: "reloaded"; content: string };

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
      const { content } = event;
      if (!isDirty(session)) {
        return { ...session, baseline: content, draft: content, changedOnDisk: false };
      }
      if (content === session.baseline) return { ...session, changedOnDisk: false };
      // A refetch can see our own save before its response arrives.
      if (content === session.saving || content === session.draft) {
        return { ...session, baseline: content, changedOnDisk: false };
      }
      return { ...session, changedOnDisk: true };
    }
    case "edited":
      // Before the first load there is no file for this text to belong to.
      return session.baseline === null ? session : { ...session, draft: event.draft };
    case "saveStarted":
      return { ...session, saving: session.draft, saveError: null };
    case "saved":
      return { ...session, baseline: event.content, saving: null, saveError: null, changedOnDisk: false };
    case "saveFailed":
      return { ...session, saving: null, saveError: event.message };
    case "reloaded":
      return { ...emptySession, baseline: event.content, draft: event.content };
  }
}
