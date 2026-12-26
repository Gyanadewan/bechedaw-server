
import express from "express";

import {
  createCheckoutSession,
  confirmCheckoutSession,
} from "./controller.js";

import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";

const router = express.Router();

// Create Stripe Checkout Session
router.post(
  "/create-checkout-session",
  verifyToken,
  verifyBuyer,
  createCheckoutSession
);

// Confirm payment after returning from Stripe
router.post(
  "/confirm-checkout-session",
  verifyToken,
  verifyBuyer,
  confirmCheckoutSession
);

export default router;
