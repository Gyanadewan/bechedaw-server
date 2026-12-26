import {
  createProductInDB,
  getFilteredProductsFromDB,
  getProductByIdFromDB,
  updateProductForSellerInDB,
  deleteProductForSellerInDB,
} from "./model.js";

// Keep in sync with the Next.js client validation
// (`validateListingForm` in `src/app/dashboard/actions.js`,
// `LISTING_CATEGORIES`/`LISTING_CONDITIONS` in `@/lib/dashboard-data`).
const PRODUCT_CATEGORIES = [
  "Electronics",
  "Fashion",
  "Home & Living",
  "Vehicles",
  "Books & Media",
  "Sports & Outdoors",
  "Other",
];
const PRODUCT_CONDITIONS = ["Like New", "Good", "Fair"];

function isValidProductId(id) {
  return /^[0-9a-fA-F]{24}$/.test(id);
}

// Validates the listing fields sent by the client and returns only the
// fields a product document may contain. Identity/ownership fields
// (`sellerId`, `sellerEmail`, `status`, timestamps) are never taken
// from the request body — the controller stamps them from the
// authenticated seller (`req.seller`, set by `verifySeller`).
function parseProductBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Product data is required" };
  }

  const title = String(body.title ?? "").trim();
  if (title.length < 3 || title.length > 120) {
    return { error: "Title must be between 3 and 120 characters." };
  }

  const description = String(body.description ?? "").trim();
  if (description.length < 10 || description.length > 2000) {
    return { error: "Description must be between 10 and 2000 characters." };
  }

  const price = Number(body.price);
  if (!Number.isFinite(price) || price <= 0) {
    return { error: "Please enter a valid price greater than zero." };
  }

  const category = String(body.category ?? "").trim();
  if (!PRODUCT_CATEGORIES.includes(category)) {
    return { error: "Please choose a valid category." };
  }

  const condition = String(body.condition ?? "").trim();
  if (!PRODUCT_CONDITIONS.includes(condition)) {
    return { error: "Please choose a valid condition." };
  }

  const location = String(body.location ?? "").trim();
  if (location.length > 120) {
    return { error: "Location must be at most 120 characters." };
  }

  const imageUrl = String(body.imageUrl ?? "").trim();
  if (imageUrl.length > 1000) {
    return { error: "Image URL must be at most 1000 characters." };
  }
  if (imageUrl) {
    let parsed;
    try {
      parsed = new URL(imageUrl);
    } catch {
      return { error: "Please enter a valid image URL." };
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return { error: "Image URL must start with http:// or https://." };
    }
  }

  return { fields: { title, description, price, category, condition, location, imageUrl } };
}

export async function createProduct(req, res) {
  try {
    if (!req.seller) {
      return res.status(403).json({ message: "Seller access is required" });
    }

    const { fields, error } = parseProductBody(req.body);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const now = new Date();
    const productData = {
      ...fields,
      sellerId: req.seller.id,
      sellerEmail: req.seller.email,
      sellerName: req.seller.name,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    const result = await createProductInDB(productData);

    res.status(201).json({
      success: true,
      message: "Product created successfully",
      insertedId: result.insertedId,
      product: { _id: result.insertedId, ...productData },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to create product", error: error.message });
  }
}

export async function getAllProducts(req, res) {
  try {
    // Public browse filters: `?sellerId=`, `?category=` (name or category
    // id from /api/categories/popular) and `?q=`/`?search=` free text.
    // Omitting them returns every product, as before.
    const { sellerId, category, q, search } = req.query;
    const products = await getFilteredProductsFromDB({
      sellerId: sellerId || "",
      category: category || "",
      q: q || search || "",
    });
    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch products", error: error.message });
  }
}

export async function getProductById(req, res) {
  try {
    const { id } = req.params;

    if (!isValidProductId(id)) {
      return res.status(400).json({ message: "Invalid Product ID" });
    }

    const product = await getProductByIdFromDB(id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.status(200).json(product);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch product", error: error.message });
  }
}

export async function updateProduct(req, res) {
  try {
    if (!req.seller) {
      return res.status(403).json({ message: "Seller access is required" });
    }

    const { id } = req.params;

    if (!isValidProductId(id)) {
      return res.status(400).json({ message: "Invalid Product ID" });
    }

    const { fields, error } = parseProductBody(req.body);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const result = await updateProductForSellerInDB(id, req.seller.id, {
      ...fields,
      updatedAt: new Date(),
    });

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to update product", error: error.message });
  }
}

export async function deleteProduct(req, res) {
  try {
    const { id } = req.params;

    if (!isValidProductId(id)) {
      return res.status(400).json({ message: "Invalid Product ID" });
    }

    // Sellers delete only their own products; admins (passed through
    // `verifySeller` with `req.isAdmin`) may delete any product.
    const sellerId = req.isAdmin ? null : req.seller?.id;
    if (!req.isAdmin && !sellerId) {
      return res.status(403).json({ message: "Seller access is required" });
    }

    const result = await deleteProductForSellerInDB(id, sellerId);

    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.status(200).json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete product", error: error.message });
  }
}
