import { NextRequest, NextResponse } from "next/server";
import { templateStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { requireSession } from "@/lib/require-session";

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const body = await request.json();
    const { oldPath, newPath } = body;

    if (!oldPath || !newPath) {
      return NextResponse.json(
        { error: "Missing 'oldPath' or 'newPath' in request body" },
        { status: 400 }
      );
    }

    await templateStore.move(oldPath, newPath);
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "rename template file");
  }
}
