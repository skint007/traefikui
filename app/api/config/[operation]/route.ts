import { masterHandler } from "@/lib/instance/master-handler";

const handler = masterHandler("config");

export { handler as GET, handler as POST };
