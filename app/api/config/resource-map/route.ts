import { NextRequest, NextResponse } from "next/server";
import { resourceFiles } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { proxyToAgent } from "@/lib/server-proxy";
import { requireSession } from "@/lib/require-session";

export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const serverId = request.nextUrl.searchParams.get("serverId");

    if (serverId) {
      const data = await proxyToAgent(serverId, "/config/resource-map", { signal: request.signal });
      return NextResponse.json(data);
    }

    const map = await resourceFiles();
    return NextResponse.json(map);
  } catch (error) {
    return errorResponse(error, "build resource map");
  }
}
