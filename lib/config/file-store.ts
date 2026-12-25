import { createHash, randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as yaml from "yaml";
import { PublicError } from "@/lib/public-error";

export interface StoredFile {
  content: string;
  /** Identifies this exact content. Send it back with a save to detect other changes. */
  revision: string;
}

interface FileStoreOptions {
  root: string;
  /** Include files in subdirectories when listing. */
  recursive: boolean;
  /** Reject text that is not valid YAML when creating or saving. */
  requireValidYaml?: boolean;
  /** Called after every successful change. */
  onChange?: () => void;
}

const isYamlFile = (name: string) => /\.ya?ml$/.test(name);
const revisionOf = (content: string) => createHash("sha256").update(content).digest("base64url");
const errorCode = (error: unknown) => (error as NodeJS.ErrnoException | undefined)?.code;

function parseError(content: string): string | undefined {
  try {
    yaml.parse(content);
    return undefined;
  } catch (error) {
    // The rest of the message repeats the source around the error.
    const [firstLine] = (error instanceof Error ? error.message : "parse error").split("\n");
    return `Invalid YAML: ${firstLine.replace(/:$/, "")}`;
  }
}

/** Replaces the file in one step, so Traefik never reads half of it. */
async function replaceFile(file: string, content: string): Promise<void> {
  const original = await fs.stat(file);
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temporary, content, { flag: "wx" });
    // Replacing a file gives it a new owner. Keep the original one or do not replace.
    await fs.chown(temporary, original.uid, original.gid);
    await fs.chmod(temporary, original.mode);
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => undefined);
    // Not allowed here, or the file itself is a mount point: write in place.
    if (!["EACCES", "EPERM", "EROFS", "EBUSY", "EXDEV"].includes(errorCode(error) ?? "")) throw error;
    await fs.writeFile(file, content);
  }
}

/**
 * YAML files under one directory. Paths are relative to it and cannot leave it.
 * Only save can replace a file. Every expected failure is a PublicError.
 */
export function createFileStore({ root, recursive, requireValidYaml, onChange }: FileStoreOptions) {
  const base = path.resolve(root);

  const resolve = (file: string): string => {
    if (typeof file !== "string" || path.isAbsolute(file) || !isYamlFile(file)) {
      throw new PublicError("invalid-path", "The filename must be a relative path ending in .yaml or .yml");
    }
    const resolved = path.resolve(base, file);
    if (!resolved.startsWith(base + path.sep)) {
      throw new PublicError("invalid-path", "The file must be inside the managed directory");
    }
    return resolved;
  };

  const checkYaml = (content: string) => {
    const problem = requireValidYaml ? parseError(content) : undefined;
    if (problem) throw new PublicError("invalid-yaml", problem);
  };

  const named = async <T>(file: string, work: Promise<T>): Promise<T> => {
    try {
      return await work;
    } catch (error) {
      if (errorCode(error) === "ENOENT") throw new PublicError("not-found", `File "${file}" was not found`);
      if (errorCode(error) === "EEXIST") throw new PublicError("exists", `File "${file}" already exists`);
      throw error;
    }
  };

  // Changes run one at a time, so a check still holds when the write follows it.
  let last: Promise<unknown> = Promise.resolve();
  const change = <T>(work: () => Promise<T>): Promise<T> => {
    const result = last.then(work).then((value) => {
      onChange?.();
      return value;
    });
    last = result.catch(() => undefined);
    return result;
  };

  const requireFree = async (file: string, resolved: string) => {
    const taken = await fs.access(resolved).then(() => true, () => false);
    if (taken) throw new PublicError("exists", `File "${file}" already exists`);
    await fs.mkdir(path.dirname(resolved), { recursive: true });
  };

  return {
    async list(): Promise<string[]> {
      const walk = async (directory: string): Promise<string[]> => {
        const entries = await fs.readdir(directory, { withFileTypes: true });
        const found = await Promise.all(entries.map(async (entry) => {
          const full = path.join(directory, entry.name);
          if (entry.isDirectory()) {
            if (!recursive) return [];
            return walk(full).catch((error: unknown) => {
              // One closed subdirectory should not hide every other file.
              console.warn(`Skipping ${path.relative(base, full)}:`, errorCode(error));
              return [];
            });
          }
          return isYamlFile(entry.name) ? [path.relative(base, full)] : [];
        }));
        return found.flat();
      };
      try {
        return (await walk(base)).sort();
      } catch (error) {
        if (errorCode(error) === "ENOENT") return [];
        throw error;
      }
    },

    async read(file: string): Promise<StoredFile> {
      const content = await named(file, fs.readFile(resolve(file), "utf8"));
      return { content, revision: revisionOf(content) };
    },

    /** Fails if the file exists. */
    async create(file: string, content: string): Promise<{ revision: string }> {
      const resolved = resolve(file);
      checkYaml(content);
      return change(async () => {
        await fs.mkdir(path.dirname(resolved), { recursive: true });
        await named(file, fs.writeFile(resolved, content, { flag: "wx" }));
        return { revision: revisionOf(content) };
      });
    },

    /** Replaces the file. With expectedRevision, fails if its content is no longer that revision. */
    async save(
      file: string,
      content: string,
      { expectedRevision }: { expectedRevision?: string } = {},
    ): Promise<{ revision: string }> {
      const resolved = resolve(file);
      checkYaml(content);
      return change(async () => {
        const current = await fs.readFile(resolved, "utf8").catch((error: unknown) => {
          if (errorCode(error) === "ENOENT") return undefined;
          throw error;
        });
        if (expectedRevision !== undefined && (current === undefined || revisionOf(current) !== expectedRevision)) {
          throw new PublicError("conflict", `File "${file}" was changed by something else`);
        }
        if (current === undefined) {
          await fs.mkdir(path.dirname(resolved), { recursive: true });
          await fs.writeFile(resolved, content);
        } else {
          await replaceFile(await fs.realpath(resolved), content);
        }
        return { revision: revisionOf(content) };
      });
    },

    async move(from: string, to: string): Promise<void> {
      const source = resolve(from);
      const target = resolve(to);
      return change(async () => {
        await named(from, fs.access(source));
        await requireFree(to, target);
        await fs.rename(source, target);
      });
    },

    async copy(from: string, to: string): Promise<void> {
      const source = resolve(from);
      const target = resolve(to);
      return change(async () => {
        await named(from, fs.access(source));
        await requireFree(to, target);
        await fs.copyFile(source, target, fs.constants.COPYFILE_EXCL);
      });
    },

    async remove(file: string): Promise<void> {
      const resolved = resolve(file);
      return change(() => named(file, fs.unlink(resolved)));
    },
  };
}
