import express from "express";
import {
  createProduct,
  getAllProducts,
  getProductById,
  updateProduct,
  deleteProduct,
} from "./controller.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifySeller } from "../../middleware/verifySeller.js";

const router = express.Router();

// Browsing is public; creating/updating/deleting requires a valid
// Better Auth JWT (verifyToken) for an approved seller (verifySeller).
// Admins pass verifySeller with `req.isAdmin` and may delete any product.
router.post("/", verifyToken, verifySeller, createProduct);
router.get("/", getAllProducts);
router.get("/:id", getProductById);
router.put("/:id", verifyToken, verifySeller, updateProduct);
router.delete("/:id", verifyToken, verifySeller, deleteProduct);

export default router;
