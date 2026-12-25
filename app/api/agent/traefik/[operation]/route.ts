import { agentHandler } from "@/lib/instance/agent-handler";

const handler = agentHandler("traefik");

export { handler as GET, handler as POST };
