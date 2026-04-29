# 轻量外卖管理系统（Node.js + Vue）

一个小体量的外卖管理系统，包含：

- 菜品管理（增/删）
- 下单（自动扣减库存）
- 订单状态流转
- 营业统计

> 不使用数据库，数据存储在 `server/data/data.json`。

## 目录结构

```txt
server/   # Node.js + Express API
client/   # Vue3 + Vite 前端
```

## 启动方式

### 1) 启动后端

```bash
cd server
npm install
npm run dev
```

后端默认地址：`http://localhost:3000`

### 2) 启动前端

另开终端：

```bash
cd client
npm install
npm run dev
```

前端默认地址：`http://localhost:5173`

## API 简要

- `GET /api/menu` 获取菜品
- `POST /api/menu` 新增菜品
- `PUT /api/menu/:id` 更新菜品
- `DELETE /api/menu/:id` 删除菜品
- `GET /api/orders` 获取订单
- `POST /api/orders` 创建订单
- `PATCH /api/orders/:id/status` 更新订单状态
- `GET /api/stats` 获取统计
