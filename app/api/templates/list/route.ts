import { NextResponse } from "next/server";
import { templateStore } from "@/lib/config/stores";
import { errorResponse } from "@/lib/error-response";
import { requireSession } from "@/lib/require-session";

export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  try {
    const files = await templateStore.list();
    return NextResponse.json(files);
  } catch (error) {
    return errorResponse(error, "list templates");
  }
}
