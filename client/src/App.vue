<script setup>
import { onMounted, reactive, ref, computed, watch } from "vue";
import axios from "axios";

const api = axios.create({ baseURL: "http://localhost:3000/api" });

const activeTab = ref("dashboard");

const menu = ref([]);
const categories = ref([]);
const coupons = ref([]);
const orders = ref([]);
const stats = reactive({
  menuCount: 0,
  orderCount: 0,
  completedOrderCount: 0,
  totalRevenue: 0,
  statusDistribution: {},
  hotItems: [],
  revenueByPeriod: {},
  avgPriceTrend: [],
  lowStockItems: []
});

const statsPeriod = ref("day");

const newCategory = reactive({ name: "", sort: 0 });
const newCoupon = reactive({
  name: "",
  type: "discount",
  discountAmount: 0,
  discountPercent: 0.9,
  minAmount: 0,
  maxDiscount: null
});

const newDish = reactive({
  name: "",
  price: 0,
  stock: 0,
  categoryId: null,
  status: "active",
  lowStockThreshold: 10
});

const batchPriceForm = reactive({
  selectedMenuIds: [],
  priceAdjust: 0
});

const newOrder = reactive({
  customerName: "",
  items: [{ menuItemId: null, qty: 1 }],
  remark: "",
  deliveryFee: 0,
  packingFee: 0,
  couponId: null
});

const message = ref("");
const editingMenu = ref(null);
const editingCategory = ref(null);
const editingCoupon = ref(null);

const orderStatusList = ["pending", "preparing", "delivering", "completed", "cancelled"];
const statusLabels = {
  pending: "待处理",
  preparing: "制作中",
  delivering: "配送中",
  completed: "已完成",
  cancelled: "已取消"
};

const orderSubtotal = computed(() => {
  let total = 0;
  for (const item of newOrder.items) {
    if (item.menuItemId) {
      const dish = menu.value.find((d) => d.id === item.menuItemId);
      if (dish) {
        total += dish.price * item.qty;
      }
    }
  }
  return total;
});

const orderTotalAmount = computed(() => {
  return orderSubtotal.value + newOrder.deliveryFee + newOrder.packingFee;
});

const selectedCoupon = computed(() => {
  if (!newOrder.couponId) return null;
  return coupons.value.find((c) => c.id === newOrder.couponId);
});

const orderDiscount = computed(() => {
  if (!selectedCoupon.value) return 0;
  const coupon = selectedCoupon.value;
  if (orderSubtotal.value < coupon.minAmount) return 0;

  let discount = 0;
  if (coupon.type === "discount") {
    discount = coupon.discountAmount;
  } else if (coupon.type === "percent") {
    discount = orderSubtotal.value * (1 - coupon.discountPercent);
    if (coupon.maxDiscount !== null) {
      discount = Math.min(discount, coupon.maxDiscount);
    }
  }
  return Math.min(discount, orderSubtotal.value);
});

const orderPaidAmount = computed(() => {
  return Math.max(0, orderTotalAmount.value - orderDiscount.value);
});

const activeMenu = computed(() => menu.value.filter((m) => m.status === "active"));

const categoryMap = computed(() => {
  const map = {};
  for (const c of categories.value) {
    map[c.id] = c.name;
  }
  return map;
});

async function loadAll() {
  const [menuRes, catRes, couponRes, orderRes, statsRes] = await Promise.all([
    api.get("/menu"),
    api.get("/categories"),
    api.get("/coupons"),
    api.get("/orders"),
    api.get("/stats", { params: { period: statsPeriod.value } })
  ]);
  menu.value = menuRes.data;
  categories.value = catRes.data;
  coupons.value = couponRes.data;
  orders.value = orderRes.data;
  Object.assign(stats, statsRes.data);
}

async function loadStats() {
  const res = await api.get("/stats", { params: { period: statsPeriod.value } });
  Object.assign(stats, res.data);
}

watch(statsPeriod, () => loadStats());

async function addCategory() {
  try {
    await api.post("/categories", {
      name: newCategory.name,
      sort: categories.value.length + 1
    });
    newCategory.name = "";
    message.value = "分类已添加";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "添加失败";
  }
}

async function updateCategory(cat) {
  try {
    await api.put(`/categories/${cat.id}`, { name: cat.name, sort: cat.sort });
    message.value = "分类已更新";
    editingCategory.value = null;
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "更新失败";
  }
}

async function deleteCategory(id) {
  try {
    await api.delete(`/categories/${id}`);
    message.value = "分类已删除";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "删除失败";
  }
}

async function addCoupon() {
  try {
    const data = {
      name: newCoupon.name,
      type: newCoupon.type,
      minAmount: Number(newCoupon.minAmount),
      status: "active"
    };
    if (newCoupon.type === "discount") {
      data.discountAmount = Number(newCoupon.discountAmount);
    } else {
      data.discountPercent = Number(newCoupon.discountPercent);
      if (newCoupon.maxDiscount !== null && newCoupon.maxDiscount !== undefined) {
        data.maxDiscount = Number(newCoupon.maxDiscount);
      }
    }
    await api.post("/coupons", data);
    newCoupon.name = "";
    newCoupon.discountAmount = 0;
    newCoupon.discountPercent = 0.9;
    newCoupon.minAmount = 0;
    newCoupon.maxDiscount = null;
    message.value = "优惠券已添加";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "添加失败";
  }
}

async function toggleCouponStatus(coupon) {
  try {
    const newStatus = coupon.status === "active" ? "inactive" : "active";
    await api.put(`/coupons/${coupon.id}`, { status: newStatus });
    message.value = `优惠券已${newStatus === "active" ? "启用" : "禁用"}`;
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "操作失败";
  }
}

async function deleteCoupon(id) {
  try {
    await api.delete(`/coupons/${id}`);
    message.value = "优惠券已删除";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "删除失败";
  }
}

async function addDish() {
  try {
    await api.post("/menu", {
      name: newDish.name,
      price: Number(newDish.price),
      stock: Number(newDish.stock),
      categoryId: newDish.categoryId || null,
      status: newDish.status,
      lowStockThreshold: Number(newDish.lowStockThreshold)
    });
    newDish.name = "";
    newDish.price = 0;
    newDish.stock = 0;
    newDish.categoryId = null;
    newDish.lowStockThreshold = 10;
    message.value = "菜品已添加";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "添加失败";
  }
}

async function toggleMenuStatus(menuItem) {
  try {
    const newStatus = menuItem.status === "active" ? "inactive" : "active";
    await api.put(`/menu/${menuItem.id}`, { status: newStatus });
    message.value = `菜品已${newStatus === "active" ? "上架" : "下架"}`;
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "操作失败";
  }
}

async function startEditMenu(menuItem) {
  editingMenu.value = { ...menuItem };
}

async function saveEditMenu() {
  try {
    await api.put(`/menu/${editingMenu.value.id}`, {
      name: editingMenu.value.name,
      price: Number(editingMenu.value.price),
      stock: Number(editingMenu.value.stock),
      categoryId: editingMenu.value.categoryId,
      status: editingMenu.value.status,
      lowStockThreshold: Number(editingMenu.value.lowStockThreshold)
    });
    editingMenu.value = null;
    message.value = "菜品已更新";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "更新失败";
  }
}

async function deleteDish(id) {
  try {
    await api.delete(`/menu/${id}`);
    message.value = "菜品已删除";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "删除失败";
  }
}

async function batchUpdatePrice() {
  if (batchPriceForm.selectedMenuIds.length === 0) {
    message.value = "请先选择菜品";
    return;
  }
  try {
    await api.patch("/menu/batch-price", {
      menuItemIds: batchPriceForm.selectedMenuIds,
      priceAdjust: Number(batchPriceForm.priceAdjust)
    });
    batchPriceForm.selectedMenuIds = [];
    batchPriceForm.priceAdjust = 0;
    message.value = "批量改价成功";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "改价失败";
  }
}

function addOrderItem() {
  newOrder.items.push({ menuItemId: activeMenu.value[0]?.id || null, qty: 1 });
}

function removeOrderItem(index) {
  if (newOrder.items.length > 1) {
    newOrder.items.splice(index, 1);
  }
}

async function createOrder() {
  if (!newOrder.customerName) {
    message.value = "请输入顾客姓名";
    return;
  }
  const validItems = newOrder.items.filter((item) => item.menuItemId && item.qty > 0);
  if (validItems.length === 0) {
    message.value = "请选择至少一个菜品";
    return;
  }
  try {
    await api.post("/orders", {
      customerName: newOrder.customerName,
      items: validItems.map((item) => ({ menuItemId: item.menuItemId, qty: Number(item.qty) })),
      remark: newOrder.remark,
      deliveryFee: Number(newOrder.deliveryFee),
      packingFee: Number(newOrder.packingFee),
      couponId: newOrder.couponId || null
    });
    newOrder.customerName = "";
    newOrder.items = [{ menuItemId: activeMenu.value[0]?.id || null, qty: 1 }];
    newOrder.remark = "";
    newOrder.deliveryFee = 0;
    newOrder.packingFee = 0;
    newOrder.couponId = null;
    message.value = "订单创建成功";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "下单失败";
  }
}

async function updateOrderStatus(orderId, status) {
  try {
    await api.patch(`/orders/${orderId}/status`, { status });
    message.value = "订单状态已更新";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "更新失败";
  }
}

onMounted(async () => {
  await loadAll();
  if (newOrder.items[0] && activeMenu.value.length > 0 && !newOrder.items[0].menuItemId) {
    newOrder.items[0].menuItemId = activeMenu.value[0].id;
  }
});
</script>

<template>
  <div class="app">
    <div class="header">
      <h1>轻量外卖管理系统</h1>
      <div class="muted">Node.js + Vue + 本地 JSON 存储（无数据库）</div>
      <div class="muted" v-if="message">{{ message }}</div>
    </div>

    <div class="tabs">
      <button :class="{ active: activeTab === 'dashboard' }" @click="activeTab = 'dashboard'">
        运营看板
      </button>
      <button :class="{ active: activeTab === 'menu' }" @click="activeTab = 'menu'">
        菜品管理
      </button>
      <button :class="{ active: activeTab === 'order' }" @click="activeTab = 'order'">
        订单管理
      </button>
      <button :class="{ active: activeTab === 'checkout' }" @click="activeTab = 'checkout'">
        下单
      </button>
      <button :class="{ active: activeTab === 'category' }" @click="activeTab = 'category'">
        分类管理
      </button>
      <button :class="{ active: activeTab === 'coupon' }" @click="activeTab = 'coupon'">
        优惠券
      </button>
    </div>

    <div v-if="activeTab === 'dashboard'" class="dashboard">
      <div class="panel">
        <div class="row">
          <h3>经营统计</h3>
          <div class="period-selector">
            <button :class="{ active: statsPeriod === 'day' }" @click="statsPeriod = 'day'">日</button>
            <button :class="{ active: statsPeriod === 'week' }" @click="statsPeriod = 'week'">周</button>
            <button :class="{ active: statsPeriod === 'month' }" @click="statsPeriod = 'month'">月</button>
          </div>
        </div>
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">菜品数</div>
            <div class="stat-value">{{ stats.menuCount }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">订单数</div>
            <div class="stat-value">{{ stats.orderCount }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">已完成</div>
            <div class="stat-value">{{ stats.completedOrderCount }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">总营业额</div>
            <div class="stat-value highlight">¥{{ stats.totalRevenue }}</div>
          </div>
        </div>
      </div>

      <div class="grid">
        <div class="panel">
          <h4>订单状态分布</h4>
          <div class="status-distribution">
            <div v-for="(count, status) in stats.statusDistribution" :key="status" class="status-item">
              <span class="status-label">{{ statusLabels[status] || status }}</span>
              <span class="status-count">{{ count }} 单</span>
            </div>
          </div>
        </div>

        <div class="panel">
          <h4>热销菜品排行</h4>
          <table v-if="stats.hotItems.length > 0" class="small-table">
            <thead>
              <tr>
                <th>菜品</th>
                <th>销量</th>
                <th>营收</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, idx) in stats.hotItems.slice(0, 10)" :key="item.menuItemId">
                <td><span :class="['rank-badge', idx < 3 ? 'top' : '']">{{ idx + 1 }}</span>{{ item.name }}</td>
                <td>{{ item.qty }} 份</td>
                <td>¥{{ item.revenue }}</td>
              </tr>
            </tbody>
          </table>
          <div v-else class="muted">暂无数据</div>
        </div>
      </div>

      <div class="grid">
        <div class="panel">
          <h4>分时段营业额</h4>
          <table class="small-table">
            <thead>
              <tr>
                <th>时段</th>
                <th>营业额</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(amount, period) in stats.revenueByPeriod" :key="period">
                <td>{{ period }}</td>
                <td>¥{{ amount }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="panel">
          <h4>客单价趋势</h4>
          <table class="small-table">
            <thead>
              <tr>
                <th>时段</th>
                <th>客单价</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in stats.avgPriceTrend" :key="item.period">
                <td>{{ item.period }}</td>
                <td>¥{{ item.avgPrice.toFixed(2) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-if="stats.lowStockItems.length > 0" class="panel warning">
        <h4>⚠️ 库存预警</h4>
        <table class="small-table">
          <thead>
            <tr>
              <th>菜品</th>
              <th>当前库存</th>
              <th>预警阈值</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in stats.lowStockItems" :key="item.id" class="low-stock-row">
              <td>{{ item.name }}</td>
              <td>{{ item.stock }}</td>
              <td>{{ item.lowStockThreshold }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="activeTab === 'menu'" class="menu-management">
      <div class="panel">
        <h3>添加菜品</h3>
        <div class="form-grid">
          <input v-model="newDish.name" placeholder="菜品名" />
          <input v-model.number="newDish.price" type="number" min="0" step="0.01" placeholder="价格" />
          <input v-model.number="newDish.stock" type="number" min="0" placeholder="库存" />
          <select v-model="newDish.categoryId">
            <option :value="null">无分类</option>
            <option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
          </select>
          <select v-model="newDish.status">
            <option value="active">上架</option>
            <option value="inactive">下架</option>
          </select>
          <input v-model.number="newDish.lowStockThreshold" type="number" min="0" placeholder="库存预警阈值" />
          <button @click="addDish">添加</button>
        </div>
      </div>

      <div class="panel">
        <h3>批量改价</h3>
        <div class="row">
          <div class="multi-select">
            <label v-for="item in menu" :key="item.id">
              <input type="checkbox" :value="item.id" v-model="batchPriceForm.selectedMenuIds" />
              <span>{{ item.name }}(¥{{ item.price }})</span>
            </label>
          </div>
          <input v-model.number="batchPriceForm.priceAdjust" type="number" step="1" placeholder="调整金额（如：+5/-3）" />
          <button @click="batchUpdatePrice">批量改价</button>
        </div>
      </div>

      <div class="panel">
        <h3>菜品列表</h3>
        <table>
          <thead>
            <tr>
              <th>菜品</th>
              <th>分类</th>
              <th>价格</th>
              <th>库存</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="dish in menu" :key="dish.id" :class="{ 'low-stock': dish.stock <= dish.lowStockThreshold }">
              <template v-if="editingMenu && editingMenu.id === dish.id">
                <td><input v-model="editingMenu.name" /></td>
                <td>
                  <select v-model="editingMenu.categoryId">
                    <option :value="null">无分类</option>
                    <option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
                  </select>
                </td>
                <td><input v-model.number="editingMenu.price" type="number" min="0" step="0.01" /></td>
                <td><input v-model.number="editingMenu.stock" type="number" min="0" /></td>
                <td>
                  <select v-model="editingMenu.status">
                    <option value="active">上架</option>
                    <option value="inactive">下架</option>
                  </select>
                </td>
                <td>
                  <button @click="saveEditMenu">保存</button>
                  <button @click="editingMenu = null">取消</button>
                </td>
              </template>
              <template v-else>
                <td>{{ dish.name }}</td>
                <td>{{ categoryMap[dish.categoryId] || '-' }}</td>
                <td>¥{{ dish.price }}</td>
                <td>
                  <span :class="{ 'stock-warning': dish.stock <= dish.lowStockThreshold }">
                    {{ dish.stock }}
                    <span v-if="dish.stock <= dish.lowStockThreshold" class="warning-badge">预警</span>
                  </span>
                </td>
                <td>
                  <span :class="['status-badge', dish.status]">{{ dish.status === 'active' ? '上架' : '下架' }}</span>
                </td>
                <td>
                  <button @click="startEditMenu(dish)">编辑</button>
                  <button @click="toggleMenuStatus(dish)">{{ dish.status === 'active' ? '下架' : '上架' }}</button>
                  <button class="danger" @click="deleteDish(dish.id)">删除</button>
                </td>
              </template>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="activeTab === 'order'" class="order-management">
      <div class="panel">
        <h3>订单列表</h3>
        <table>
          <thead>
            <tr>
              <th>订单ID</th>
              <th>顾客</th>
              <th>菜品</th>
              <th>小计</th>
              <th>配送费</th>
              <th>打包费</th>
              <th>优惠</th>
              <th>实付</th>
              <th>备注</th>
              <th>状态</th>
              <th>时间</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in orders" :key="order.id">
              <td>{{ order.id }}</td>
              <td>{{ order.customerName }}</td>
              <td>
                <div class="order-items">
                  <div v-for="item in order.items" :key="item.menuItemId" class="order-item">
                    {{ item.name }} x{{ item.qty }}
                  </div>
                </div>
              </td>
              <td>¥{{ order.subtotal || order.totalAmount }}</td>
              <td v-if="order.deliveryFee !== undefined">¥{{ order.deliveryFee }}</td>
              <td v-else>-</td>
              <td v-if="order.packingFee !== undefined">¥{{ order.packingFee }}</td>
              <td v-else>-</td>
              <td v-if="order.discount !== undefined">
                <span v-if="order.discount > 0">-¥{{ order.discount }}</span>
                <span v-else>-</span>
              </td>
              <td v-else>-</td>
              <td class="paid-amount">¥{{ order.paidAmount !== undefined ? order.paidAmount : order.totalAmount }}</td>
              <td class="remark">{{ order.remark || '-' }}</td>
              <td>
                <select :value="order.status" @change="updateOrderStatus(order.id, $event.target.value)">
                  <option v-for="status in orderStatusList" :key="status" :value="status">{{ statusLabels[status] }}</option>
                </select>
              </td>
              <td>{{ new Date(order.createdAt).toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="activeTab === 'checkout'" class="checkout">
      <div class="panel">
        <h3>下单</h3>
        <div class="checkout-form">
          <div class="form-row">
            <label>顾客姓名</label>
            <input v-model="newOrder.customerName" placeholder="请输入顾客姓名" />
          </div>

          <div class="form-row">
            <label>菜品选择</label>
            <div class="order-items-list">
              <div v-for="(item, index) in newOrder.items" :key="index" class="order-item-row">
                <select v-model="item.menuItemId">
                  <option v-for="dish in activeMenu" :key="dish.id" :value="dish.id">
                    {{ dish.name }}（¥{{ dish.price }} / 库存 {{ dish.stock }}）
                  </option>
                </select>
                <input v-model.number="item.qty" type="number" min="1" class="qty-input" />
                <button v-if="newOrder.items.length > 1" class="danger small" @click="removeOrderItem(index)">删除</button>
              </div>
            </div>
            <button class="add-item-btn" @click="addOrderItem">+ 添加菜品</button>
          </div>

          <div class="form-row">
            <label>配送费</label>
            <input v-model.number="newOrder.deliveryFee" type="number" min="0" step="0.01" placeholder="0" />
          </div>

          <div class="form-row">
            <label>打包费</label>
            <input v-model.number="newOrder.packingFee" type="number" min="0" step="0.01" placeholder="0" />
          </div>

          <div class="form-row">
            <label>优惠券</label>
            <select v-model="newOrder.couponId">
              <option :value="null">不使用优惠券</option>
              <option
                v-for="coupon in coupons.filter(c => c.status === 'active')"
                :key="coupon.id"
                :value="coupon.id"
              >
                {{ coupon.name }}
                <span v-if="coupon.minAmount > 0">(满{{ coupon.minAmount }}可用)</span>
              </option>
            </select>
          </div>

          <div class="form-row">
            <label>备注</label>
            <textarea v-model="newOrder.remark" placeholder="订单备注..."></textarea>
          </div>

          <div class="price-summary">
            <div class="summary-row">
              <span>小计：</span>
              <span>¥{{ orderSubtotal }}</span>
            </div>
            <div class="summary-row">
              <span>配送费：</span>
              <span>¥{{ newOrder.deliveryFee }}</span>
            </div>
            <div class="summary-row">
              <span>打包费：</span>
              <span>¥{{ newOrder.packingFee }}</span>
            </div>
            <div class="summary-row" v-if="orderDiscount > 0">
              <span class="discount-label">优惠：</span>
              <span class="discount-amount">-¥{{ orderDiscount }}</span>
            </div>
            <div class="summary-row total">
              <span>实付金额：</span>
              <span class="total-amount">¥{{ orderPaidAmount }}</span>
            </div>
          </div>

          <button class="submit-order" @click="createOrder">创建订单</button>
        </div>
      </div>
    </div>

    <div v-if="activeTab === 'category'" class="category-management">
      <div class="panel">
        <h3>添加分类</h3>
        <div class="row">
          <input v-model="newCategory.name" placeholder="分类名称" />
          <button @click="addCategory">添加</button>
        </div>
      </div>

      <div class="panel">
        <h3>分类列表</h3>
        <table>
          <thead>
            <tr>
              <th>分类名</th>
              <th>排序</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="cat in categories" :key="cat.id">
              <template v-if="editingCategory && editingCategory.id === cat.id">
                <td><input v-model="editingCategory.name" /></td>
                <td><input v-model.number="editingCategory.sort" type="number" min="1" /></td>
                <td>
                  <button @click="updateCategory(editingCategory)">保存</button>
                  <button @click="editingCategory = null">取消</button>
                </td>
              </template>
              <template v-else>
                <td>{{ cat.name }}</td>
                <td>{{ cat.sort }}</td>
                <td>
                  <button @click="editingCategory = { ...cat }">编辑</button>
                  <button class="danger" @click="deleteCategory(cat.id)">删除</button>
                </td>
              </template>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="activeTab === 'coupon'" class="coupon-management">
      <div class="panel">
        <h3>添加优惠券</h3>
        <div class="form-grid">
          <input v-model="newCoupon.name" placeholder="优惠券名称" />
          <select v-model="newCoupon.type">
            <option value="discount">满减券</option>
            <option value="percent">折扣券</option>
          </select>
          <template v-if="newCoupon.type === 'discount'">
            <input v-model.number="newCoupon.discountAmount" type="number" min="0" placeholder="减免金额" />
          </template>
          <template v-else>
            <input v-model.number="newCoupon.discountPercent" type="number" min="0" max="1" step="0.01" placeholder="折扣（如：0.9 表示9折）" />
            <input v-model.number="newCoupon.maxDiscount" type="number" min="0" placeholder="最大优惠金额（可选）" />
          </template>
          <input v-model.number="newCoupon.minAmount" type="number" min="0" placeholder="满减门槛（0表示无门槛）" />
          <button @click="addCoupon">添加</button>
        </div>
      </div>

      <div class="panel">
        <h3>优惠券列表</h3>
        <table>
          <thead>
            <tr>
              <th>名称</th>
              <th>类型</th>
              <th>优惠</th>
              <th>使用门槛</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="coupon in coupons" :key="coupon.id">
              <td>{{ coupon.name }}</td>
              <td>{{ coupon.type === 'discount' ? '满减券' : '折扣券' }}</td>
              <td>
                <template v-if="coupon.type === 'discount'">
                  减 ¥{{ coupon.discountAmount }}
                </template>
                <template v-else>
                  {{ (coupon.discountPercent * 10).toFixed(1) }}折
                  <span v-if="coupon.maxDiscount">(最大优惠¥{{ coupon.maxDiscount }})</span>
                </template>
              </td>
              <td>{{ coupon.minAmount > 0 ? `满¥${coupon.minAmount}` : '无门槛' }}</td>
              <td>
                <span :class="['status-badge', coupon.status]">
                  {{ coupon.status === 'active' ? '启用' : '禁用' }}
                </span>
              </td>
              <td>
                <button @click="toggleCouponStatus(coupon)">
                  {{ coupon.status === 'active' ? '禁用' : '启用' }}
                </button>
                <button class="danger" @click="deleteCoupon(coupon.id)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
