import { NextRequest, NextResponse } from "next/server";
import { templateStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { requireSession } from "@/lib/require-session";

export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const body = await request.json();
    const { filePath, content, ifAbsent, expectedRevision } = body;

    if (!filePath || typeof content !== "string") {
      return NextResponse.json(
        { error: "Missing 'filePath' or 'content' in request body" },
        { status: 400 }
      );
    }

    const { revision } = ifAbsent
      ? await templateStore.create(filePath, content)
      : await templateStore.save(filePath, content, { expectedRevision });
    return NextResponse.json({ success: true, revision });
  } catch (error) {
    return errorResponse(error, "write template");
  }
}
