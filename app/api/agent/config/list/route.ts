import { NextRequest, NextResponse } from "next/server";
import { requireAgentAuth } from "@/lib/agent-middleware";
import { configStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";

export async function GET(request: NextRequest) {
  const authError = requireAgentAuth(request);
  if (authError) return authError;

  try {
    const files = await configStore.list();
    return NextResponse.json(files);
  } catch (error) {
    return errorResponse(error, "list config files");
  }
}
