import { describe, expect, it } from "vitest";
import {
  documentSession,
  emptySession,
  isDirty,
  type DocumentEvent,
} from "../document-session";

const after = (...events: DocumentEvent[]) => events.reduce(documentSession, emptySession);
const loaded = (content: string): DocumentEvent => ({ type: "loaded", content });
const edited = (draft: string): DocumentEvent => ({ type: "edited", draft });

describe("document session", () => {
  it("shows the file once it loads and follows later disk changes while clean", () => {
    expect(emptySession.baseline).toBeNull();
    expect(after(loaded("a: 1"))).toMatchObject({ draft: "a: 1", changedOnDisk: false });
    const followed = after(loaded("a: 1"), loaded("a: 2"));
    expect(followed).toMatchObject({ draft: "a: 2", changedOnDisk: false });
    expect(isDirty(followed)).toBe(false);
  });

  it("ignores edits before the file has loaded, so a failed load has nothing to save", () => {
    const session = after(edited("text from another file"));
    expect(session.draft).toBe("");
    expect(isDirty(session)).toBe(false);
  });

  it("is dirty only while the draft differs from the file", () => {
    expect(isDirty(after(loaded("a: 1"), edited("a: 2")))).toBe(true);
    expect(isDirty(after(loaded("a: 1"), edited("a: 2"), edited("a: 1")))).toBe(false);
  });

  it("keeps keystrokes typed while a save is in flight", () => {
    const session = after(
      loaded("a: 1"),
      edited("a: 2"),
      { type: "saveStarted" },
      edited("a: 2\nb: 3"),
      { type: "saved", content: "a: 2" },
    );
    expect(session.draft).toBe("a: 2\nb: 3");
    expect(session.saving).toBeNull();
    expect(isDirty(session)).toBe(true);
  });

  it("is clean after a save with no further edits", () => {
    const session = after(loaded("a: 1"), edited("a: 2"), { type: "saveStarted" }, { type: "saved", content: "a: 2" });
    expect(isDirty(session)).toBe(false);
  });

  it("keeps the draft and reports the message when a save fails", () => {
    const session = after(
      loaded("a: 1"),
      edited("a: ["),
      { type: "saveStarted" },
      { type: "saveFailed", message: "Invalid YAML" },
    );
    expect(session).toMatchObject({ draft: "a: [", saving: null, saveError: "Invalid YAML" });
    expect(isDirty(session)).toBe(true);
  });

  it("flags a disk change under a draft without touching the draft", () => {
    const session = after(loaded("a: 1"), edited("a: 2"), loaded("a: 9"));
    expect(session).toMatchObject({ draft: "a: 2", changedOnDisk: true });
  });

  it("loads the disk version on request", () => {
    const session = after(loaded("a: 1"), edited("a: 2"), loaded("a: 9"), { type: "reloaded", content: "a: 9" });
    expect(session).toMatchObject({ draft: "a: 9", changedOnDisk: false });
    expect(isDirty(session)).toBe(false);
  });

  it("saves against the version the draft started from, not a newer one on disk", () => {
    const session = after(
      { type: "loaded", content: "a: 1", revision: "r1" },
      edited("a: 2"),
      { type: "loaded", content: "a: 9", revision: "r9" },
    );
    expect(session.revision).toBe("r1");
  });

  it("keeps the draft when a save is refused, and moves on once it is forced", () => {
    const refused = after(
      { type: "loaded", content: "a: 1", revision: "r1" },
      edited("a: 2"),
      { type: "saveStarted" },
      { type: "conflicted" },
    );
    expect(refused).toMatchObject({ draft: "a: 2", saving: null, changedOnDisk: true });
    const forced = documentSession(
      documentSession(refused, { type: "saveStarted" }),
      { type: "saved", content: "a: 2", revision: "r2" },
    );
    expect(forced).toMatchObject({ revision: "r2", changedOnDisk: false });
    expect(isDirty(forced)).toBe(false);
  });

  it("does not mistake its own save, seen early through a refetch, for an outside change", () => {
    const session = after(loaded("a: 1"), edited("a: 2"), { type: "saveStarted" }, edited("a: 3"), loaded("a: 2"));
    expect(session.changedOnDisk).toBe(false);
  });
});
