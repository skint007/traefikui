import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/** Sends JSON, or an empty 304 when the browser already has exactly this content. */
export function revalidatedJSON(request: NextRequest, data: unknown): NextResponse {
  const body = JSON.stringify(data);
  const etag = `W/"${createHash("sha256").update(body).digest("base64url")}"`;
  // Only for this user, and only after asking the server again.
  const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
  if (request.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  return new NextResponse(body, { headers: { ...headers, "Content-Type": "application/json" } });
}
