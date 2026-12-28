// Vercel serverless entry point.
// Exports the existing Express app (src/app.js) as the request handler.
// Importing src/app.js directly (instead of server.js) avoids the local
// `app.listen()` call in server.js, which must never run on Vercel.
import app from "../src/app.js";

export default app;
