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
  const { name, price, stock, categoryId, status, lowStockThreshold } = req.body;
  if (!name || typeof price !== "number" || typeof stock !== "number") {
    return res.status(400).json({ message: "name, price, stock 必填且类型正确" });
  }

  const created = await withDataLock(async (data) => {
    const item = {
      id: makeId("m"),
      name,
      price,
      stock,
      categoryId: categoryId || null,
      status: status || "active",
      lowStockThreshold: lowStockThreshold !== undefined ? lowStockThreshold : 10
    };
    data.menu.push(item);
    return item;
  });

  res.status(201).json(created);
});

app.put("/api/menu/:id", async (req, res) => {
  const { id } = req.params;
  const { name, price, stock, categoryId, status, lowStockThreshold } = req.body;

  const updated = await withDataLock(async (data) => {
    const index = data.menu.findIndex((item) => item.id === id);
    if (index < 0) return null;

    data.menu[index] = {
      ...data.menu[index],
      ...(name !== undefined ? { name } : {}),
      ...(price !== undefined ? { price } : {}),
      ...(stock !== undefined ? { stock } : {}),
      ...(categoryId !== undefined ? { categoryId } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(lowStockThreshold !== undefined ? { lowStockThreshold } : {})
    };
    return data.menu[index];
  });

  if (!updated) return res.status(404).json({ message: "菜品不存在" });
  res.json(updated);
});

app.patch("/api/menu/batch-price", async (req, res) => {
  const { menuItemIds, priceAdjust } = req.body;
  if (!Array.isArray(menuItemIds) || menuItemIds.length === 0) {
    return res.status(400).json({ message: "menuItemIds 必填且不能为空数组" });
  }
  if (typeof priceAdjust !== "number") {
    return res.status(400).json({ message: "priceAdjust 必填" });
  }

  const updated = await withDataLock(async (data) => {
    const updatedItems = [];
    for (const id of menuItemIds) {
      const index = data.menu.findIndex((item) => item.id === id);
      if (index >= 0) {
        data.menu[index].price = Math.max(0, data.menu[index].price + priceAdjust);
        updatedItems.push(data.menu[index]);
      }
    }
    return updatedItems;
  });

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

app.get("/api/categories", async (_req, res) => {
  const data = await readData();
  res.json(data.categories || []);
});

app.post("/api/categories", async (req, res) => {
  const { name, sort } = req.body;
  if (!name) {
    return res.status(400).json({ message: "name 必填" });
  }

  const created = await withDataLock(async (data) => {
    if (!data.categories) data.categories = [];
    const item = {
      id: makeId("c"),
      name,
      sort: sort || data.categories.length + 1
    };
    data.categories.push(item);
    return item;
  });

  res.status(201).json(created);
});

app.put("/api/categories/:id", async (req, res) => {
  const { id } = req.params;
  const { name, sort } = req.body;

  const updated = await withDataLock(async (data) => {
    if (!data.categories) return null;
    const index = data.categories.findIndex((item) => item.id === id);
    if (index < 0) return null;

    data.categories[index] = {
      ...data.categories[index],
      ...(name !== undefined ? { name } : {}),
      ...(sort !== undefined ? { sort } : {})
    };
    return data.categories[index];
  });

  if (!updated) return res.status(404).json({ message: "分类不存在" });
  res.json(updated);
});

app.delete("/api/categories/:id", async (req, res) => {
  const { id } = req.params;
  const removed = await withDataLock(async (data) => {
    if (!data.categories) return false;
    const before = data.categories.length;
    data.categories = data.categories.filter((item) => item.id !== id);
    for (const menu of data.menu) {
      if (menu.categoryId === id) {
        menu.categoryId = null;
      }
    }
    return before !== data.categories.length;
  });

  if (!removed) return res.status(404).json({ message: "分类不存在" });
  res.status(204).send();
});

app.get("/api/coupons", async (_req, res) => {
  const data = await readData();
  res.json(data.coupons || []);
});

app.post("/api/coupons", async (req, res) => {
  const { name, type, discountAmount, discountPercent, minAmount, maxDiscount, status, expireAt } = req.body;
  if (!name || !type) {
    return res.status(400).json({ message: "name, type 必填" });
  }
  if (type === "discount" && typeof discountAmount !== "number") {
    return res.status(400).json({ message: "满减类型需要 discountAmount" });
  }
  if (type === "percent" && (typeof discountPercent !== "number" || discountPercent <= 0 || discountPercent > 1)) {
    return res.status(400).json({ message: "折扣类型需要 discountPercent (0-1]" });
  }

  const created = await withDataLock(async (data) => {
    if (!data.coupons) data.coupons = [];
    const item = {
      id: makeId("cp"),
      name,
      type,
      discountAmount: discountAmount !== undefined ? discountAmount : null,
      discountPercent: discountPercent !== undefined ? discountPercent : null,
      minAmount: minAmount !== undefined ? minAmount : 0,
      maxDiscount: maxDiscount !== undefined ? maxDiscount : null,
      status: status || "active",
      expireAt: expireAt || null
    };
    data.coupons.push(item);
    return item;
  });

  res.status(201).json(created);
});

app.put("/api/coupons/:id", async (req, res) => {
  const { id } = req.params;
  const { name, type, discountAmount, discountPercent, minAmount, maxDiscount, status, expireAt } = req.body;

  const updated = await withDataLock(async (data) => {
    if (!data.coupons) return null;
    const index = data.coupons.findIndex((item) => item.id === id);
    if (index < 0) return null;

    data.coupons[index] = {
      ...data.coupons[index],
      ...(name !== undefined ? { name } : {}),
      ...(type !== undefined ? { type } : {}),
      ...(discountAmount !== undefined ? { discountAmount } : {}),
      ...(discountPercent !== undefined ? { discountPercent } : {}),
      ...(minAmount !== undefined ? { minAmount } : {}),
      ...(maxDiscount !== undefined ? { maxDiscount } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(expireAt !== undefined ? { expireAt } : {})
    };
    return data.coupons[index];
  });

  if (!updated) return res.status(404).json({ message: "优惠券不存在" });
  res.json(updated);
});

app.delete("/api/coupons/:id", async (req, res) => {
  const { id } = req.params;
  const removed = await withDataLock(async (data) => {
    if (!data.coupons) return false;
    const before = data.coupons.length;
    data.coupons = data.coupons.filter((item) => item.id !== id);
    return before !== data.coupons.length;
  });

  if (!removed) return res.status(404).json({ message: "优惠券不存在" });
  res.status(204).send();
});

app.get("/api/orders", async (_req, res) => {
  const data = await readData();
  res.json(data.orders);
});

function calculateDiscount(subtotal, coupon) {
  if (!coupon || coupon.status !== "active") return 0;
  if (subtotal < coupon.minAmount) return 0;
  if (coupon.expireAt && new Date() > new Date(coupon.expireAt)) return 0;

  let discount = 0;
  if (coupon.type === "discount") {
    discount = coupon.discountAmount;
  } else if (coupon.type === "percent") {
    discount = subtotal * (1 - coupon.discountPercent);
    if (coupon.maxDiscount !== null) {
      discount = Math.min(discount, coupon.maxDiscount);
    }
  }
  return Math.min(discount, subtotal);
}

app.post("/api/orders", async (req, res) => {
  const { customerName, items, remark, deliveryFee, packingFee, couponId } = req.body;
  if (!customerName || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: "customerName 和 items 必填" });
  }
  if (deliveryFee !== undefined && (typeof deliveryFee !== "number" || deliveryFee < 0)) {
    return res.status(400).json({ message: "配送费必须是非负数字" });
  }
  if (packingFee !== undefined && (typeof packingFee !== "number" || packingFee < 0)) {
    return res.status(400).json({ message: "打包费必须是非负数字" });
  }

  try {
    const order = await withDataLock(async (data) => {
      const menuMap = new Map(data.menu.map((item) => [item.id, item]));
      const couponMap = new Map((data.coupons || []).map((c) => [c.id, c]));

      let subtotal = 0;
      const normalizedItems = [];

      for (const row of items) {
        const menuItem = menuMap.get(row.menuItemId);
        if (!menuItem) throw new Error(`菜品不存在: ${row.menuItemId}`);
        if (menuItem.status !== "active") throw new Error(`${menuItem.name} 已下架`);
        if (!Number.isInteger(row.qty) || row.qty <= 0) {
          throw new Error("数量必须是正整数");
        }
        if (menuItem.stock < row.qty) {
          throw new Error(`${menuItem.name} 库存不足`);
        }
        menuItem.stock -= row.qty;
        const lineTotal = menuItem.price * row.qty;
        subtotal += lineTotal;
        normalizedItems.push({
          menuItemId: menuItem.id,
          name: menuItem.name,
          price: menuItem.price,
          qty: row.qty,
          lineTotal
        });
      }

      const deliveryFeeValue = deliveryFee !== undefined ? deliveryFee : 0;
      const packingFeeValue = packingFee !== undefined ? packingFee : 0;
      const coupon = couponId ? couponMap.get(couponId) : null;
      const discount = calculateDiscount(subtotal, coupon);

      const totalAmount = subtotal + deliveryFeeValue + packingFeeValue;
      const paidAmount = Math.max(0, totalAmount - discount);

      const created = {
        id: makeId("o"),
        customerName,
        status: "pending",
        items: normalizedItems,
        subtotal,
        deliveryFee: deliveryFeeValue,
        packingFee: packingFeeValue,
        totalAmount,
        couponId: couponId || null,
        couponName: coupon ? coupon.name : null,
        discount,
        paidAmount,
        remark: remark || "",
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

function getISOWeekYear(d) {
  const target = new Date(d.valueOf());
  target.setHours(0, 0, 0, 0);
  target.setDate(target.getDate() - ((target.getDay() + 6) % 7) + 3);
  return target.getFullYear();
}

function getISOWeek(d) {
  const target = new Date(d.valueOf());
  target.setHours(0, 0, 0, 0);
  const dayNum = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNum + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  }
  return 1 + Math.ceil((firstThursday - target) / 604800000);
}

function getDateKey(date, period) {
  const d = new Date(date);
  if (period === "day") {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  } else if (period === "week") {
    const year = getISOWeekYear(d);
    const week = getISOWeek(d);
    return `${year}-W${String(week).padStart(2, "0")}`;
  } else if (period === "month") {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }
  return d.toISOString().split("T")[0];
}

app.get("/api/stats", async (req, res) => {
  const data = await readData();
  const period = req.query.period || "day";

  const completedOrders = data.orders.filter((o) => o.status === "completed");
  const totalRevenue = completedOrders.reduce((sum, o) => sum + (o.paidAmount || o.totalAmount), 0);

  const statusDistribution = {};
  for (const o of data.orders) {
    statusDistribution[o.status] = (statusDistribution[o.status] || 0) + 1;
  }

  const hotItemsMap = {};
  for (const o of completedOrders) {
    for (const item of o.items) {
      if (!hotItemsMap[item.menuItemId]) {
        hotItemsMap[item.menuItemId] = {
          menuItemId: item.menuItemId,
          name: item.name,
          qty: 0,
          revenue: 0
        };
      }
      hotItemsMap[item.menuItemId].qty += item.qty;
      hotItemsMap[item.menuItemId].revenue += item.lineTotal;
    }
  }
  const hotItems = Object.values(hotItemsMap).sort((a, b) => b.qty - a.qty);

  const revenueByPeriod = {};
  const avgPriceByPeriod = {};
  for (const o of completedOrders) {
    const key = getDateKey(o.createdAt, period);
    if (!revenueByPeriod[key]) {
      revenueByPeriod[key] = 0;
      avgPriceByPeriod[key] = { total: 0, count: 0 };
    }
    const amount = o.paidAmount || o.totalAmount;
    revenueByPeriod[key] += amount;
    avgPriceByPeriod[key].total += amount;
    avgPriceByPeriod[key].count += 1;
  }

  const avgPriceTrend = Object.keys(avgPriceByPeriod).sort().map((key) => ({
    period: key,
    avgPrice: avgPriceByPeriod[key].total / avgPriceByPeriod[key].count
  }));

  const lowStockItems = data.menu.filter((item) => item.stock <= item.lowStockThreshold);

  res.json({
    menuCount: data.menu.length,
    orderCount: data.orders.length,
    completedOrderCount: completedOrders.length,
    totalRevenue,
    statusDistribution,
    hotItems,
    revenueByPeriod,
    avgPriceTrend,
    lowStockItems,
    period
  });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
