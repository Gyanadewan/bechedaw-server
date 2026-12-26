import { getDB } from "../../config/db.js";

function productCollection() {
  return getDB().collection("products");
}

// Popular categories are derived from the products collection: products
// store their category by name (`category`, validated against the fixed
// list in the product controller), so the category name is the identifier
// the products API filters by. Ranking is by product count (descending),
// then name for a deterministic order. The card image is the most recent
// non-empty product image in that category.
//
// If a deployment has a `categories` collection, its documents enrich the
// matching category (by name) with a description/image and its own id —
// the products filter resolves that id back to the category name.
export async function getPopularCategoriesFromDB(limit = 6) {
  const products = await productCollection()
    .find(
      { category: { $exists: true, $nin: [null, ""] } },
      { projection: { _id: 0, category: 1, categoryId: 1, imageUrl: 1 } },
    )
    .sort({ createdAt: -1 })
    .toArray();

  const byCategory = new Map();
  for (const product of products) {
    const name = String(product.category || "").trim();
    if (!name) {
      continue;
    }
    const entry =
      byCategory.get(name) ??
      {
        name,
        productCount: 0,
        imageUrl: "",
        categoryId: product.categoryId ? String(product.categoryId) : "",
      };
    entry.productCount += 1;
    if (!entry.categoryId && product.categoryId) {
      entry.categoryId = String(product.categoryId);
    }
    if (!entry.imageUrl && product.imageUrl) {
      entry.imageUrl = String(product.imageUrl);
    }
    byCategory.set(name, entry);
  }

  // Optional `categories` collection: enrich by category name when present.
  // A missing collection simply yields no documents.
  const catalogByName = new Map();
  try {
    const catalogDocs = await getDB().collection("categories").find({}).toArray();
    for (const doc of catalogDocs) {
      const catalogName = String(doc?.name || doc?.category || doc?.title || "").trim();
      if (catalogName) {
        catalogByName.set(catalogName, doc);
      }
    }
  } catch {
    catalogByName.clear();
  }

  return [...byCategory.values()]
    .sort(
      (a, b) =>
        b.productCount - a.productCount || a.name.localeCompare(b.name),
    )
    .slice(0, limit)
    .map((entry) => {
      const catalog = catalogByName.get(entry.name);
      const imageUrl = String(
        catalog?.imageUrl || catalog?.image || entry.imageUrl || "",
      );
      const id =
        entry.categoryId ||
        (catalog ? String(catalog._id || catalog.id || "") : "") ||
        entry.name;

      return {
        _id: id,
        id,
        name: entry.name,
        description: String(catalog?.description || catalog?.desc || ""),
        imageUrl,
        image: imageUrl,
        productCount: entry.productCount,
        count: entry.productCount,
      };
    });
}
