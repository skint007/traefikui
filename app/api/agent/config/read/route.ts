import { NextRequest, NextResponse } from "next/server";
import { requireAgentAuth } from "@/lib/agent-middleware";
import { readConfig } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";

export async function GET(request: NextRequest) {
  const authError = requireAgentAuth(request);
  if (authError) return authError;

  try {
    const filePath = request.nextUrl.searchParams.get("path");
    if (!filePath) {
      return NextResponse.json(
        { error: "Missing 'path' query parameter" },
        { status: 400 }
      );
    }

    const data = await readConfig(filePath);
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error, "read config file");
  }
}
