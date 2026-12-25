import { NextRequest, NextResponse } from "next/server";
import { templateStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { requireSession } from "@/lib/require-session";

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const body = await request.json();
    const { filePath } = body;

    if (!filePath) {
      return NextResponse.json(
        { error: "Missing 'filePath' in request body" },
        { status: 400 }
      );
    }

    await templateStore.remove(filePath);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "delete template");
  }
}
