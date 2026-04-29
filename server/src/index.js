import express from "express";
import cors from "cors";
import { readData, withDataLock } from "./store.js";

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

app.get("/api/menu", async (_req, res) => {
  const data = await readData();
  res.json(data.menu);
});

app.post("/api/menu", async (req, res) => {
  const { name, price, stock } = req.body;
  if (!name || typeof price !== "number" || typeof stock !== "number") {
    return res.status(400).json({ message: "name, price, stock 必填且类型正确" });
  }

  const created = await withDataLock(async (data) => {
    const item = { id: makeId("m"), name, price, stock };
    data.menu.push(item);
    return item;
  });

  res.status(201).json(created);
});

app.put("/api/menu/:id", async (req, res) => {
  const { id } = req.params;
  const { name, price, stock } = req.body;

  const updated = await withDataLock(async (data) => {
    const index = data.menu.findIndex((item) => item.id === id);
    if (index < 0) return null;

    data.menu[index] = {
      ...data.menu[index],
      ...(name !== undefined ? { name } : {}),
      ...(price !== undefined ? { price } : {}),
      ...(stock !== undefined ? { stock } : {})
    };
    return data.menu[index];
  });

  if (!updated) return res.status(404).json({ message: "菜品不存在" });
  res.json(updated);
});

app.delete("/api/menu/:id", async (req, res) => {
  const { id } = req.params;
  const removed = await withDataLock(async (data) => {
    const before = data.menu.length;
    data.menu = data.menu.filter((item) => item.id !== id);
    return before !== data.menu.length;
  });

  if (!removed) return res.status(404).json({ message: "菜品不存在" });
  res.status(204).send();
});

app.get("/api/orders", async (_req, res) => {
  const data = await readData();
  res.json(data.orders);
});

app.post("/api/orders", async (req, res) => {
  const { customerName, items } = req.body;
  if (!customerName || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: "customerName 和 items 必填" });
  }

  try {
    const order = await withDataLock(async (data) => {
      const menuMap = new Map(data.menu.map((item) => [item.id, item]));
      let totalAmount = 0;
      const normalizedItems = [];

      for (const row of items) {
        const menuItem = menuMap.get(row.menuItemId);
        if (!menuItem) throw new Error(`菜品不存在: ${row.menuItemId}`);
        if (!Number.isInteger(row.qty) || row.qty <= 0) {
          throw new Error("数量必须是正整数");
        }
        if (menuItem.stock < row.qty) {
          throw new Error(`${menuItem.name} 库存不足`);
        }
        menuItem.stock -= row.qty;
        const lineTotal = menuItem.price * row.qty;
        totalAmount += lineTotal;
        normalizedItems.push({
          menuItemId: menuItem.id,
          name: menuItem.name,
          price: menuItem.price,
          qty: row.qty,
          lineTotal
        });
      }

      const created = {
        id: makeId("o"),
        customerName,
        status: "pending",
        items: normalizedItems,
        totalAmount,
        createdAt: new Date().toISOString()
      };
      data.orders.unshift(created);
      return created;
    });

    res.status(201).json(order);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.patch("/api/orders/:id/status", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const allowed = ["pending", "preparing", "delivering", "completed", "cancelled"];
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: "非法状态" });
  }

  const updated = await withDataLock(async (data) => {
    const order = data.orders.find((item) => item.id === id);
    if (!order) return null;
    order.status = status;
    return order;
  });

  if (!updated) return res.status(404).json({ message: "订单不存在" });
  res.json(updated);
});

app.get("/api/stats", async (_req, res) => {
  const data = await readData();
  const completedOrders = data.orders.filter((o) => o.status === "completed");
  const totalRevenue = completedOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  res.json({
    menuCount: data.menu.length,
    orderCount: data.orders.length,
    completedOrderCount: completedOrders.length,
    totalRevenue
  });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
