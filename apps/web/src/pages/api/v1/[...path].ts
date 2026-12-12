// Serves the Express API (apps/api) from the web app's own domain, so one
// Vercel project hosts both: every /api/v1/* request goes to the same handler
// the standalone API deployment uses.
import handler from "../../../server/eloraApi";

export const config = {
  api: {
    bodyParser: false, // Express and multer read the raw request body themselves
    externalResolver: true,
  },
};

export default handler;
