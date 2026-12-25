import { NextRequest, NextResponse } from "next/server";
import { configStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { PublicError } from "@/lib/public-error";
import { proxyToAgent } from "@/lib/server-proxy";
import { requireSession } from "@/lib/require-session";

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const body = await request.json();
    const { filePath, content, serverId, ifAbsent, expectedRevision } = body;

    if (!filePath || typeof content !== "string") {
      return NextResponse.json(
        { error: "Missing 'filePath' or 'content' in request body" },
        { status: 400 }
      );
    }

    if (serverId) {
      if (ifAbsent) {
        // Older agents ignore ifAbsent and would replace the file.
        const files = await proxyToAgent<string[]>(serverId, "/config/list", { signal: request.signal });
        if (files.includes(filePath)) throw new PublicError("exists", `File "${filePath}" already exists`);
      }
      const data = await proxyToAgent(serverId, "/config/write", {
        signal: request.signal,
        method: "POST",
        body: { filePath, content, ifAbsent, expectedRevision },
      });
      return NextResponse.json(data);
    }

    const { revision } = ifAbsent
      ? await configStore.create(filePath, content)
      : await configStore.save(filePath, content, { expectedRevision });
    return NextResponse.json({ success: true, revision });
  } catch (error) {
    return errorResponse(error, "write config file");
  }
}
