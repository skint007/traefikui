import { agentHandler } from "@/lib/instance/agent-handler";

const handler = agentHandler("config");

export { handler as GET, handler as POST };
