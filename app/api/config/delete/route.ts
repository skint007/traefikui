import { NextRequest, NextResponse } from "next/server";
import { configStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { proxyToAgent } from "@/lib/server-proxy";
import { requireSession } from "@/lib/require-session";

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const body = await request.json();
    const { filePath, serverId } = body;

    if (!filePath) {
      return NextResponse.json(
        { error: "Missing 'filePath' in request body" },
        { status: 400 }
      );
    }

    if (serverId) {
      const data = await proxyToAgent(serverId, "/config/delete", {
        signal: request.signal,
        method: "POST",
        body: { filePath },
      });
      return NextResponse.json(data);
    }

    await configStore.remove(filePath);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "delete config file");
  }
}
