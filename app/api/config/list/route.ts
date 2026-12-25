import { NextRequest, NextResponse } from "next/server";
import { configStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { proxyToAgent } from "@/lib/server-proxy";
import { requireSession } from "@/lib/require-session";

export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  const serverId = request.nextUrl.searchParams.get("serverId");

  try {
    if (serverId) {
      const data = await proxyToAgent(serverId, "/config/list", { signal: request.signal });
      return NextResponse.json(data);
    }

    const files = await configStore.list();
    return NextResponse.json(files);
  } catch (error) {
    return errorResponse(error, "list config files");
  }
}
