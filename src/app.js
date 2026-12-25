import express from "express";
import cors from "cors";
import { databaseMiddleware } from "./middleware/databaseMiddleware.js";
import productRoutes from "./module/product/route.js";
import paymentRoutes from "./module/payment/route.js";

const app = express();

// The Next.js client (checkout page) calls this API from the browser
// with credentials, so the CORS config must echo the app origin
// instead of the default wildcard `*` (browsers reject credentialed
// responses to wildcard origins). Falls back to reflecting the
// request origin when CLIENT_URL is not configured.
app.use(
  cors({
    origin: process.env.CLIENT_URL || true,
    credentials: true,
  })
);
// Stripe webhooks must be verified against the exact raw request
// body, so this route gets the raw parser before the JSON parser.
app.use("/api/payments/webhook", express.raw({ type: "application/json" }));
app.use(express.json());

app.get("/", (req, res) => {
  res.send("Hello World from PH.. Modular Server");
});

// Ensure the database is ready before module routes run.
app.use(databaseMiddleware);

app.use("/api/products", productRoutes);
app.use("/api/payments", paymentRoutes);

export default app;