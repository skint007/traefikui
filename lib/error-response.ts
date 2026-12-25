import { NextResponse } from "next/server";
import { PublicError } from "@/lib/public-error";
import { requestErrorMessage, requestErrorStatus } from "@/lib/request-deadline";

/** Sends expected failures as they are and hides the details of all others. */
export function errorResponse(error: unknown, action: string, status = 500): NextResponse {
  if (error instanceof PublicError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  console.error(`Failed to ${action}:`, error instanceof Error ? error.message : "unknown");
  return NextResponse.json(
    { error: requestErrorMessage(error, `Failed to ${action}`) },
    { status: requestErrorStatus(error, status) },
  );
}
