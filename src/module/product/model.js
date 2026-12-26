import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Products store the category by name, but the popular-categories API may
// hand back a `categories` document id. Resolve such an id to its name so
// `GET /api/products?category=<id>` returns that category's products.
async function resolveCategoryName(category) {
  if (!ObjectId.isValid(category)) {
    return null;
  }
  try {
    const doc = await getDB()
      .collection("categories")
      .findOne({ _id: new ObjectId(category) });
    const name = doc?.name || doc?.category || doc?.title;
    return name ? String(name).trim() : null;
  } catch {
    return null;
  }
}

function productCollection() {
  return getDB().collection("products");
}

export function createProductInDB(productData) {
  return productCollection().insertOne(productData);
}

export function getAllProductsFromDB() {
  return productCollection().find().sort({ createdAt: -1 }).toArray();
}

export function getProductsBySellerFromDB(sellerId) {
  return productCollection()
    .find({ sellerId: String(sellerId) })
    .sort({ createdAt: -1 })
    .toArray();
}

// Filtered browse query shared by the public listings page: optional
// seller, category (name or category id, see above) and free-text search
// over title/category/location/description. Empty filters return every
// product, newest first — the same ordering as getAllProductsFromDB.
export async function getFilteredProductsFromDB({
  sellerId = "",
  category = "",
  q = "",
} = {}) {
  const filters = [];

  if (sellerId) {
    filters.push({ sellerId: String(sellerId) });
  }

  const categoryValue = String(category || "").trim();
  if (categoryValue) {
    const categoryNames = [categoryValue];
    const resolvedName = await resolveCategoryName(categoryValue);
    if (resolvedName && resolvedName !== categoryValue) {
      categoryNames.push(resolvedName);
    }
    filters.push({
      $or: [
        { category: { $in: categoryNames } },
        { categoryId: categoryValue },
      ],
    });
  }

  const term = String(q || "").trim();
  if (term) {
    const regex = new RegExp(escapeRegExp(term), "i");
    filters.push({
      $or: [
        { title: regex },
        { category: regex },
        { location: regex },
        { description: regex },
      ],
    });
  }

  const filter =
    filters.length === 0
      ? {}
      : filters.length === 1
        ? filters[0]
        : { $and: filters };

  return productCollection().find(filter).sort({ createdAt: -1 }).toArray();
}

export function getProductByIdFromDB(id) {
  return productCollection().findOne({ _id: new ObjectId(id) });
}

export function updateProductInDB(id, updateData) {
  return productCollection().updateOne(
    { _id: new ObjectId(id) },
    { $set: updateData }
  );
}

// Seller-scoped update: only the owning seller can modify the product.
export function updateProductForSellerInDB(id, sellerId, updateData) {
  return productCollection().updateOne(
    { _id: new ObjectId(id), sellerId: String(sellerId) },
    { $set: updateData }
  );
}

export function deleteProductFromDB(id) {
  return productCollection().deleteOne({ _id: new ObjectId(id) });
}

// Seller-scoped delete. Pass `null` sellerId for admin deletes (any owner).
export function deleteProductForSellerInDB(id, sellerId) {
  const filter = { _id: new ObjectId(id) };
  if (sellerId) {
    filter.sellerId = String(sellerId);
  }
  return productCollection().deleteOne(filter);
}
