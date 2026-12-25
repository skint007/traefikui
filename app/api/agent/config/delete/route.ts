import { NextRequest, NextResponse } from "next/server";
import { requireAgentAuth } from "@/lib/agent-middleware";
import { configStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";

export async function POST(request: NextRequest) {
  const authError = requireAgentAuth(request);
  if (authError) return authError;

  try {
    const { filePath } = await request.json();
    if (!filePath) {
      return NextResponse.json(
        { error: "Missing 'filePath' in request body" },
        { status: 400 }
      );
    }

    await configStore.remove(filePath);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "delete config file");
  }
}
