import express from "express";
import { getPopularCategories } from "./controller.js";

const router = express.Router();

// Browsing is public, like GET /api/products.
router.get("/popular", getPopularCategories);

export default router;
