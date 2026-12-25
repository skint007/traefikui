import { NextResponse, type NextRequest } from "next/server";
import { getLocalInstanceName } from "@/lib/app-settings";
import { db } from "@/lib/db";
import { server } from "@/lib/db/schema";
import { errorResponse } from "@/lib/error-response";
import { overviewOf } from "@/lib/instance/shared-instance";
import { revalidatedJSON } from "@/lib/json-response";
import { requireSession } from "@/lib/require-session";

/** Every Resource on every Instance, in one response. */
export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const [localName, servers] = await Promise.all([
      getLocalInstanceName(),
      db.select({ id: server.id, name: server.name }).from(server).all(),
    ]);
    return revalidatedJSON(request, await Promise.all([
      overviewOf(null, localName),
      ...servers.map(({ id, name }) => overviewOf(id, name)),
    ]));
  } catch (error) {
    return errorResponse(error, "load resources");
  }
}
