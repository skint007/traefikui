import { NextRequest, NextResponse } from "next/server";
import { requireAgentAuth } from "@/lib/agent-middleware";
import { configStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";

export async function POST(request: NextRequest) {
  const authError = requireAgentAuth(request);
  if (authError) return authError;

  try {
    const { filePath, content, ifAbsent, expectedRevision } = await request.json();
    if (!filePath || typeof content !== "string") {
      return NextResponse.json(
        { error: "Missing 'filePath' or 'content' in request body" },
        { status: 400 }
      );
    }

    const { revision } = ifAbsent
      ? await configStore.create(filePath, content)
      : await configStore.save(filePath, content, { expectedRevision });
    return NextResponse.json({ success: true, revision });
  } catch (error) {
    return errorResponse(error, "write config file");
  }
}
