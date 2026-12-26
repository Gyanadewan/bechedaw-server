import {
  getMyOrdersFromDB,
  getOrderByIdFromDB,
} from "./model.js";
import { ObjectId } from "mongodb";

// `verifyBuyer` (after `verifyToken`) resolves the JWT subject
// (`sub`, see `verifyToken.js`) to the database user and stores its id
// as `req.buyer.id` — the same id the payment confirmation stamps on
// orders. The JWT payload itself has no `id` claim.
function getBuyerId(req) {
  return String(req.buyer?.id || req.user?.sub || req.user?.id || "");
}

// Get logged-in buyer's orders
export async function getMyOrders(req, res) {
  try {
    const buyerId = getBuyerId(req);
    const orders = await getMyOrdersFromDB(buyerId);

    return res.status(200).json({
      success: true,
      message: "Orders fetched successfully",
      data: orders,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

// Get a single order
export async function getOrderById(req, res) {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const buyerId = getBuyerId(req);
    const order = await getOrderByIdFromDB(id, buyerId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Order fetched successfully",
      data: order,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}