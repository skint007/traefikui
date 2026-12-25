const STATUS = {
  "invalid-request": 400,
  "invalid-path": 400,
  "invalid-yaml": 400,
  "not-found": 404,
  exists: 409,
  conflict: 409,
} as const;

export type PublicErrorCode = keyof typeof STATUS;

export function isPublicErrorCode(value: unknown): value is PublicErrorCode {
  return typeof value === "string" && Object.hasOwn(STATUS, value);
}

/** An expected failure whose message is safe and useful to show to the user. */
export class PublicError extends Error {
  readonly status: number;

  constructor(readonly code: PublicErrorCode, message: string) {
    super(message);
    this.name = "PublicError";
    this.status = STATUS[code];
  }
}
