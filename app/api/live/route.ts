import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Reports that the process can answer requests. It checks no dependencies. */
export function GET() {
  return NextResponse.json({ status: "ok" });
}
