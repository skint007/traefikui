import { NextRequest, NextResponse } from "next/server";
import { templateStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { requireSession } from "@/lib/require-session";

export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const filePath = request.nextUrl.searchParams.get("path");
    if (!filePath) {
      return NextResponse.json(
        { error: "Missing 'path' query parameter" },
        { status: 400 }
      );
    }

    const data = await templateStore.read(filePath);
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error, "read template");
  }
}
