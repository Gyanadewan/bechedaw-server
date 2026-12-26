
import express from "express";
import cors from "cors";
import { databaseMiddleware } from "./middleware/databaseMiddleware.js";
import productRoutes from "./module/product/route.js";
import categoryRoutes from "./module/categories/route.js";
import paymentRoutes from "./module/payment/route.js";
import orderRoutes from "./module/orders/route.js";

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || true,
    credentials: true,
  })
);

app.use(express.json());

app.get("/", (req, res) => {
  res.send("Hello World from PH.. Modular Server");
});

// Ensure the database is ready before module routes run.
app.use(databaseMiddleware);

app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/orders", orderRoutes);

export default app;
