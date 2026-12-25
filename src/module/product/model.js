import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";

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
