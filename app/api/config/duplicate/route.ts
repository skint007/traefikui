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
    const { sourcePath, destPath, serverId } = body;

    if (!sourcePath || !destPath) {
      return NextResponse.json(
        { error: "Missing 'sourcePath' or 'destPath' in request body" },
        { status: 400 }
      );
    }

    if (serverId) {
      const data = await proxyToAgent(serverId, "/config/duplicate", {
        signal: request.signal,
        method: "POST",
        body: { sourcePath, destPath },
      });
      return NextResponse.json(data);
    }

    await configStore.copy(sourcePath, destPath);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "duplicate config file");
  }
}
