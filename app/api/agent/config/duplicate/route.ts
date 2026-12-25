import { NextRequest, NextResponse } from "next/server";
import { requireAgentAuth } from "@/lib/agent-middleware";
import { configStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";

export async function POST(request: NextRequest) {
  const authError = requireAgentAuth(request);
  if (authError) return authError;

  try {
    const { sourcePath, destPath } = await request.json();
    if (!sourcePath || !destPath) {
      return NextResponse.json(
        { error: "Missing 'sourcePath' or 'destPath' in request body" },
        { status: 400 }
      );
    }

    await configStore.copy(sourcePath, destPath);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "duplicate config file");
  }
}
