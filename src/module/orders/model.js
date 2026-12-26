import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";

// The payment confirmation (`src/module/payment/model.js`) writes
// orders to the `orders` collection, so reads here must use the same
// collection.
function orderCollection() {
  return getDB().collection("orders");
}

function productCollection() {
  return getDB().collection("products");
}

// Orders recorded by the payment confirmation carry the product title and
// total, but older records may not have the product image/price. Fill
// those display fields from the product document (and default the
// quantity, which is always 1 at checkout) without modifying the
// stored order.
async function attachProductDetails(orders) {
  const list = Array.isArray(orders) ? orders : [orders];
  const productIds = [
    ...new Set(
      list
        .map((order) => order.productId || order.listingId)
        .filter((id) => id && ObjectId.isValid(String(id)))
        .map((id) => new ObjectId(id)),
    ),
  ];

  const products = productIds.length
    ? await productCollection()
        .find({ _id: { $in: productIds } })
        .toArray()
    : [];
  const productById = new Map(
    products.map((product) => [String(product._id), product]),
  );

  const enriched = list.map((order) => {
    if (!order) {
      return order;
    }
    const productId = String(order.productId || order.listingId || "");
    const product = productById.get(productId);
    const quantity = Number(order.quantity) || 1;
    const totalAmount = order.totalAmount ?? order.total ?? null;
    const price =
      order.price ??
      product?.price ??
      (totalAmount != null ? Number(totalAmount) / quantity : null);

    return {
      ...order,
      title: order.title || product?.title || "BecheDaw listing",
      imageUrl: order.imageUrl || product?.imageUrl || "",
      price: price != null ? Number(price) : null,
      quantity,
      totalAmount,
    };
  });

  return Array.isArray(orders) ? enriched : enriched[0];
}

// Create order after successful Stripe payment
export function createOrderInDB(orderData) {
  return orderCollection().insertOne({
    ...orderData,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

// Get all orders of a buyer
export async function getMyOrdersFromDB(buyerId) {
  const orders = await orderCollection()
    .find({ buyerId: String(buyerId) })
    .sort({ createdAt: -1 })
    .toArray();
  return attachProductDetails(orders);
}

// Get a specific order of a buyer. The buyerId filter is part of the
// query, so another buyer's order is indistinguishable from a missing
// one and is never returned.
export async function getOrderByIdFromDB(orderId, buyerId) {
  const order = await orderCollection().findOne({
    _id: new ObjectId(orderId),
    buyerId: String(buyerId),
  });
  return order ? attachProductDetails(order) : null;
}
