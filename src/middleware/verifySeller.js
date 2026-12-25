import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";

// Better Auth stores user ids as strings; older/imported docs may use
// ObjectId. Mirror the id handling on the Next.js side (`userIdQuery`).
function userIdQuery(id) {
  const query = [{ _id: id }];
  if (typeof id === "string" && ObjectId.isValid(id)) {
    query.unshift({ _id: new ObjectId(id) });
  }
  return { $or: query };
}

// Runs after `verifyToken`. Resolves the JWT subject (`sub`) to the
// Better Auth `user` document and requires an approved seller, so a
// valid login alone (buyer or pending seller) cannot create listings.
// The seller identity is read from the database — never from the JWT
// claims or the request body — and stored on `req.seller` for the
// controller to stamp onto the product.
//
// Approval semantics mirror the Next.js dashboard: a seller with an
// explicit non-approved application status (pending/rejected/none) is
// blocked, while a legacy seller promoted by an admin with no status
// recorded is allowed. Admins pass through with `req.isAdmin` set so
// the delete route can let them remove any product; create/update
// still require `req.seller`.
export async function verifySeller(req, res, next) {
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

    if (role === "admin") {
      req.isAdmin = true;
      req.seller = null;
      return next();
    }

    if (role !== "seller") {
      return res.status(403).json({ message: "Seller access is required" });
    }

    const status = user.sellerApplicationStatus || user.sellerStatus;
    if (status && status !== "approved") {
      return res.status(403).json({
        message:
          "Your seller application must be approved before you can create listings.",
      });
    }

    req.seller = {
      id: String(user._id),
      email: user.email || "",
      name: user.name || "",
    };
    req.isAdmin = false;
    next();
  } catch (error) {
    console.error("Seller verification failed:", error.message);
    return res.status(500).json({ message: "Failed to verify seller access" });
  }
}
