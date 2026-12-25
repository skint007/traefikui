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
    const { oldPath, newPath, serverId } = body;

    if (!oldPath || !newPath) {
      return NextResponse.json(
        { error: "Missing 'oldPath' or 'newPath' in request body" },
        { status: 400 }
      );
    }

    if (serverId) {
      const data = await proxyToAgent(serverId, "/config/rename", {
        signal: request.signal,
        method: "POST",
        body: { oldPath, newPath },
      });
      return NextResponse.json(data);
    }

    await configStore.move(oldPath, newPath);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "rename config file");
  }
}
