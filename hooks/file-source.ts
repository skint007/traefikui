import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { fetchAPI, resourceRetryOptions } from "@/lib/client-request";
import { invalidateServerConfig } from "@/hooks/config-invalidation";

export interface YamlFile {
  content: string;
  /** Older agents do not send one. */
  revision?: string;
  /** Config files only. Absent when the YAML is broken. */
  parsed?: unknown;
  invalid?: boolean;
}

const filesQuery = (queryKey: readonly unknown[], url: string) => queryOptions({
  ...resourceRetryOptions,
  queryKey,
  queryFn: ({ signal }) => fetchAPI<string[]>(url, { signal }),
});
const fileQuery = (queryKey: readonly unknown[], url: string) => queryOptions({
  ...resourceRetryOptions,
  queryKey,
  queryFn: ({ signal }) => fetchAPI<YamlFile>(url, { signal }),
});

/**
 * A place that holds YAML files. It is bound to one Instance when created, so
 * work started on it cannot move to another one.
 */
export interface FileSource {
  list(): ReturnType<typeof filesQuery>;
  file(path: string): ReturnType<typeof fileQuery>;
  post(operation: string, body: Record<string, unknown>): Promise<{ revision?: string }>;
  /** Refetches whatever a change to these files affects. */
  refresh(client: QueryClient): Promise<void>;
}

function postJSON(url: string, body: unknown) {
  return fetchAPI<{ revision?: string }>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Config files of one Instance. A null server id means the local Instance. */
export function configFiles(serverId: string | null): FileSource {
  const target: Record<string, string> = serverId ? { serverId } : {};
  const url = (operation: string, params: Record<string, string> = {}) => {
    const query = new URLSearchParams({ ...params, ...target }).toString();
    return `/api/config/${operation}${query ? `?${query}` : ""}`;
  };
  // invalidateServerConfig matches on the trailing server id.
  return {
    list: () => filesQuery(["config", "files", serverId], url("list")),
    file: (path) => fileQuery(["config", "file", path, serverId], url("read", { path })),
    post: (operation, body) => postJSON(`/api/config/${operation}`, { ...body, ...target }),
    refresh: (client) => invalidateServerConfig(client, serverId),
  };
}

/** Templates always live on the Master. */
export function templateFiles(): FileSource {
  return {
    list: () => filesQuery(["templates", "files"], "/api/templates/list"),
    file: (path) => fileQuery(
      ["templates", "file", path],
      `/api/templates/read?${new URLSearchParams({ path })}`,
    ),
    post: (operation, body) => postJSON(`/api/templates/${operation}`, body),
    refresh: (client) => client.invalidateQueries({ queryKey: ["templates"] }),
  };
}

/**
 * Changes files and keeps the query cache in step. Each action finishes when
 * the server confirms it. Refetching continues in the background.
 */
export function fileActions(client: QueryClient, source: FileSource) {
  const refresh = () => {
    // A failed refetch is reported by the query that needed it.
    void source.refresh(client).catch(() => undefined);
  };
  const write = async (path: string, content: string, options: Record<string, unknown>) => {
    const { revision } = await source.post("write", { filePath: path, content, ...options });
    const { queryKey } = source.file(path);
    // A read that started before the save would otherwise restore the old text.
    await client.cancelQueries({ queryKey, exact: true });
    client.setQueryData(queryKey, (file) => ({ ...file, content, revision }));
    refresh();
    return revision;
  };

  return {
    /** With a revision, fails with code "conflict" if the file is no longer that revision. */
    save(path: string, content: string, expectedRevision?: string) {
      return write(path, content, { expectedRevision });
    },
    /** Fails with code "exists" instead of replacing a file. */
    async create(path: string, content: string) {
      await write(path, content, { ifAbsent: true });
    },
    async rename(oldPath: string, newPath: string) {
      await source.post("rename", { oldPath, newPath });
      const file = client.getQueryData(source.file(oldPath).queryKey);
      if (file) client.setQueryData(source.file(newPath).queryKey, file);
      client.removeQueries({ queryKey: source.file(oldPath).queryKey, exact: true });
      refresh();
    },
    async duplicate(sourcePath: string, destPath: string) {
      await source.post("duplicate", { sourcePath, destPath });
      refresh();
    },
    async remove(path: string) {
      await source.post("delete", { filePath: path });
      client.removeQueries({ queryKey: source.file(path).queryKey, exact: true });
      refresh();
    },
  };
}
