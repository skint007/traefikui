const EXTENSION = /\.ya?ml$/;

export function withoutExtension(path: string): string {
  return path.replace(EXTENSION, "");
}

/** Turns typed text into a filename the file list will show. Empty input stays empty. */
export function toYamlFilename(input: string, extension = ".yaml"): string {
  const name = input.trim();
  return !name || EXTENSION.test(name) ? name : `${name}${extension}`;
}

/** Keeps the original extension unless the user typed one. */
export function renameFilename(original: string, input: string): string {
  return toYamlFilename(input, original.match(EXTENSION)?.[0]);
}

export function copyFilename(original: string): string {
  return renameFilename(original, `${withoutExtension(original)}-copy`);
}
