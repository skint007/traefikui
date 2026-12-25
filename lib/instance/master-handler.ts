import { NextResponse } from "next/server";
import { requireSession } from "@/lib/require-session";
import { operationHandler } from "./handler";
import { sharedInstance } from "./shared-instance";

/** Serves signed-in users. A serverId in the request selects a Server. */
export const masterHandler = (group: "config" | "traefik") => operationHandler(group, {
  authorize: async () => {
    const session = await requireSession();
    return session instanceof NextResponse ? session : null;
  },
  instanceFor: sharedInstance,
});
