import { masterHandler } from "@/lib/instance/master-handler";

const handler = masterHandler("traefik");

export { handler as GET, handler as POST };
