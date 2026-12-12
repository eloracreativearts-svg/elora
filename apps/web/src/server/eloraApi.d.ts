// Typed by hand so the web build does not type-check the whole API again: it
// has its own check (npm run typecheck, and the "api" CI job), and the
// googleapis types make the web build run out of memory.
import type { NextApiHandler } from "next";

declare const handler: NextApiHandler;
export default handler;
