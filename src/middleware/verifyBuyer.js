import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";

// Better Auth stores user ids as strings; older/imported docs may use
// ObjectId. Mirror the id handling in `verifySeller.js`.
function userIdQuery(id) {
  const query = [{ _id: id }];
  if (typeof id === "string" && ObjectId.isValid(id)) {
    query.unshift({ _id: new ObjectId(id) });
  }
  return { $or: query };
}

// Runs after `verifyToken` for payment endpoints. Resolves the JWT
// subject (`sub`) to the Better Auth `user` document and requires the
// buyer role — only buyers may start a checkout. The buyer identity
// is read from the database (never the request body) and stored on
// `req.buyer` for the controller.
export async function verifyBuyer(req, res, next) {
  if (!req.user?.sub) {
    return res.status(401).json({ message: "Please log in first" });
  }

  try {
    const user = await getDB()
      .collection("user")
      .findOne(userIdQuery(req.user.sub));

    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }

    // Sign-ups that chose "Buy" are stored with role "user"; the
    // Next.js side normalizes that to "buyer" (see `normalizeRole`).
    const role = user.role === "user" ? "buyer" : user.role;

    if (role !== "buyer") {
      return res.status(403).json({ message: "Buyer access is required" });
    }

    req.buyer = {
      id: String(user._id),
      email: user.email || "",
      name: user.name || "",
    };
    next();
  } catch (error) {
    console.error("Buyer verification failed:", error.message);
    return res.status(500).json({ message: "Failed to verify buyer access" });
  }
}
