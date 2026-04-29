<script setup>
import { onMounted, reactive, ref, computed } from "vue";
import axios from "axios";

const api = axios.create({ baseURL: "http://localhost:3000/api" });

const menu = ref([]);
const orders = ref([]);
const stats = reactive({
  menuCount: 0,
  orderCount: 0,
  completedOrderCount: 0,
  totalRevenue: 0
});

const newDish = reactive({ name: "", price: 0, stock: 0 });
const newOrder = reactive({ customerName: "", menuItemId: "", qty: 1 });
const message = ref("");

const orderStatusList = ["pending", "preparing", "delivering", "completed", "cancelled"];

const selectedDish = computed(() => menu.value.find((x) => x.id === newOrder.menuItemId));
const orderPreviewTotal = computed(() => (selectedDish.value ? selectedDish.value.price * newOrder.qty : 0));

async function loadAll() {
  const [menuRes, orderRes, statsRes] = await Promise.all([
    api.get("/menu"),
    api.get("/orders"),
    api.get("/stats")
  ]);
  menu.value = menuRes.data;
  orders.value = orderRes.data;
  Object.assign(stats, statsRes.data);
  if (!newOrder.menuItemId && menu.value.length) {
    newOrder.menuItemId = menu.value[0].id;
  }
}

async function addDish() {
  try {
    await api.post("/menu", {
      name: newDish.name,
      price: Number(newDish.price),
      stock: Number(newDish.stock)
    });
    newDish.name = "";
    newDish.price = 0;
    newDish.stock = 0;
    message.value = "菜品已添加";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "添加失败";
  }
}

async function deleteDish(id) {
  await api.delete(`/menu/${id}`);
  await loadAll();
}

async function createOrder() {
  try {
    await api.post("/orders", {
      customerName: newOrder.customerName,
      items: [{ menuItemId: newOrder.menuItemId, qty: Number(newOrder.qty) }]
    });
    newOrder.customerName = "";
    newOrder.qty = 1;
    message.value = "订单创建成功";
    await loadAll();
  } catch (error) {
    message.value = error.response?.data?.message || "下单失败";
  }
}

async function updateOrderStatus(orderId, status) {
  await api.patch(`/orders/${orderId}/status`, { status });
  await loadAll();
}

onMounted(loadAll);
</script>

<template>
  <div class="app">
    <div class="header">
      <h1>轻量外卖管理系统</h1>
      <div class="muted">Node.js + Vue + 本地 JSON 存储（无数据库）</div>
      <div class="muted" v-if="message">{{ message }}</div>
    </div>

    <div class="panel">
      <h3>经营统计</h3>
      <div class="row">
        <span>菜品数：{{ stats.menuCount }}</span>
        <span>订单数：{{ stats.orderCount }}</span>
        <span>已完成：{{ stats.completedOrderCount }}</span>
        <span>营业额：¥{{ stats.totalRevenue }}</span>
      </div>
    </div>

    <div class="grid">
      <div class="panel">
        <h3>菜品管理</h3>
        <div class="row">
          <input v-model="newDish.name" placeholder="菜品名" />
          <input v-model.number="newDish.price" type="number" min="0" placeholder="价格" />
          <input v-model.number="newDish.stock" type="number" min="0" placeholder="库存" />
          <button @click="addDish">添加</button>
        </div>
        <table>
          <thead>
            <tr>
              <th>菜品</th>
              <th>价格</th>
              <th>库存</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="dish in menu" :key="dish.id">
              <td>{{ dish.name }}</td>
              <td>¥{{ dish.price }}</td>
              <td>{{ dish.stock }}</td>
              <td>
                <button class="danger" @click="deleteDish(dish.id)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="panel">
        <h3>下单</h3>
        <div class="row">
          <input v-model="newOrder.customerName" placeholder="顾客姓名" />
          <select v-model="newOrder.menuItemId">
            <option v-for="dish in menu" :key="dish.id" :value="dish.id">
              {{ dish.name }}（¥{{ dish.price }} / 库存 {{ dish.stock }}）
            </option>
          </select>
          <input v-model.number="newOrder.qty" type="number" min="1" />
          <button @click="createOrder">创建订单</button>
        </div>
        <div class="muted">预计金额：¥{{ orderPreviewTotal }}</div>
      </div>
    </div>

    <div class="panel">
      <h3>订单管理</h3>
      <table>
        <thead>
          <tr>
            <th>订单ID</th>
            <th>顾客</th>
            <th>金额</th>
            <th>状态</th>
            <th>时间</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in orders" :key="order.id">
            <td>{{ order.id }}</td>
            <td>{{ order.customerName }}</td>
            <td>¥{{ order.totalAmount }}</td>
            <td>
              <select :value="order.status" @change="updateOrderStatus(order.id, $event.target.value)">
                <option v-for="status in orderStatusList" :key="status" :value="status">{{ status }}</option>
              </select>
            </td>
            <td>{{ new Date(order.createdAt).toLocaleString() }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
