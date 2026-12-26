import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";

import {
  getMyOrders,
  getOrderById,
} from "./controller.js";

const router = express.Router();

// Get logged-in buyer's orders. `verifyBuyer` mirrors the payment
// routes: it requires the buyer role and sets the canonical buyer id
// (`req.buyer.id`) the controller filters orders by.
router.get("/me", verifyToken, verifyBuyer, getMyOrders);

// Get a single order (own orders only; enforced in the query)
router.get("/:id", verifyToken, verifyBuyer, getOrderById);

export default router;