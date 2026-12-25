import { NextRequest, NextResponse } from "next/server";
import { requireAgentAuth } from "@/lib/agent-middleware";
import { configStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";

export async function POST(request: NextRequest) {
  const authError = requireAgentAuth(request);
  if (authError) return authError;

  try {
    const { oldPath, newPath } = await request.json();
    if (!oldPath || !newPath) {
      return NextResponse.json(
        { error: "Missing 'oldPath' or 'newPath' in request body" },
        { status: 400 }
      );
    }

    await configStore.move(oldPath, newPath);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "rename config file");
  }
}
