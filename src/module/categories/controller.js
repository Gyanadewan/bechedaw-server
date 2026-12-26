import { getPopularCategoriesFromDB } from "./model.js";

// GET /api/categories/popular?limit=6
// Top categories ranked by available product count. `limit` defaults to
// the homepage's 6 cards and is clamped to a sane range.
export async function getPopularCategories(req, res) {
  try {
    const parsed = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(parsed)
      ? Math.min(Math.max(parsed, 1), 20)
      : 6;

    const categories = await getPopularCategoriesFromDB(limit);
    res.status(200).json(categories);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch popular categories", error: error.message });
  }
}
