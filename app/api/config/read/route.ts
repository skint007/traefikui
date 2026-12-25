import { NextRequest, NextResponse } from "next/server";
import { readConfig } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { proxyToAgent } from "@/lib/server-proxy";
import { requireSession } from "@/lib/require-session";

export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  const filePath = request.nextUrl.searchParams.get("path");
  const serverId = request.nextUrl.searchParams.get("serverId");

  if (!filePath) {
    return NextResponse.json(
      { error: "Missing 'path' query parameter" },
      { status: 400 }
    );
  }

  try {
    if (serverId) {
      const data = await proxyToAgent(serverId, `/config/read?path=${encodeURIComponent(filePath)}`, { signal: request.signal });
      return NextResponse.json(data);
    }

    const result = await readConfig(filePath);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, "read config file");
  }
}
