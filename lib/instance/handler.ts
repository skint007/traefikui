import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/error-response";
import { revalidatedJSON } from "@/lib/json-response";
import { PublicError } from "@/lib/public-error";
import { isOperation, operations, type Instance, type OperationName } from "./instance";

interface HandlerOptions {
  /** Returns a response to refuse the caller, or null to continue. */
  authorize: (request: NextRequest) => Promise<NextResponse | null>;
  instanceFor: (serverId: string | null) => Instance;
}

type RouteContext = { params: Promise<{ operation: string }> };

/** Serves one group of operations over HTTP: authorize, check the input, run, report. */
export function operationHandler(group: "config" | "traefik", { authorize, instanceFor }: HandlerOptions) {
  return async (request: NextRequest, { params }: RouteContext): Promise<NextResponse> => {
    const refused = await authorize(request);
    if (refused) return refused;

    const name = `${group}/${(await params).operation}`;
    if (!isOperation(name)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { method, input: schema, action } = operations[name];
    if (request.method !== method) {
      return NextResponse.json({ error: "Method not allowed" }, { status: 405, headers: { Allow: method } });
    }

    try {
      const raw: unknown = method === "GET"
        ? Object.fromEntries(request.nextUrl.searchParams)
        : await request.json().catch(() => null);
      const input = schema.safeParse(raw);
      if (!input.success) {
        const [issue] = input.error.issues;
        throw new PublicError("invalid-request", `Invalid ${issue.path.join(".") || "request"}: ${issue.message}`);
      }
      const { serverId } = raw as { serverId?: unknown };
      const instance = instanceFor(typeof serverId === "string" && serverId ? serverId : null);
      // The schema and the instance agree on the input because both use this name.
      const output = await instance.run<OperationName>(name, input.data as never, request.signal);
      return method === "GET" ? revalidatedJSON(request, output) : NextResponse.json(output);
    } catch (error) {
      return errorResponse(error, action, group === "traefik" ? 502 : 500);
    }
  };
}
