import express from "express";
import { createCheckoutSession, handleStripeWebhook } from "./controller.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";

const router = express.Router();

// Creating a session requires a valid Better Auth JWT (verifyToken)
// for a buyer account (verifyBuyer). The webhook is unauthenticated
// by design — Stripe signs it instead (see `handleStripeWebhook`).
router.post(
  "/create-checkout-session",
  verifyToken,
  verifyBuyer,
  createCheckoutSession
);
router.post("/webhook", handleStripeWebhook);

export default router;

