import { NextRequest, NextResponse } from "next/server";
import { requireAgentAuth } from "@/lib/agent-middleware";
import { resourceFiles } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";

export async function GET(request: NextRequest) {
  const authError = requireAgentAuth(request);
  if (authError) return authError;

  try {
    const map = await resourceFiles();
    return NextResponse.json(map);
  } catch (error) {
    return errorResponse(error, "build resource map");
  }
}
