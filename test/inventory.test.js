const test = require('node:test');
const assert = require('node:assert/strict');

const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

test('inventory.check allows purchasing the last sellable unit (sellable 1, qty 1)', () => {
  const products = [
    { id: 1, name: 'Indrayani Rice', stock: 1, reserved: 0 }
  ];
  const items = [{ id: 1, qty: 1 }];

  const res = inventory.check(products, items);

  // qty (1) <= sellable (1) is allowed
  assert.equal(res.ok, true);
});

test('CURRENT BEHAVIOUR: inventory.check rejects when qty exceeds sellable stock (sellable 1, qty 2)', () => {
  const products = [
    { id: 1, name: 'Indrayani Rice', stock: 1, reserved: 0 }
  ];
  const items = [{ id: 1, qty: 2 }];

  const res = inventory.check(products, items);

  assert.equal(res.ok, false);
  assert.match(res.msg, /out of stock \(1 sellable available\)/);
});

test('CURRENT BEHAVIOUR: inventory.check allows qty 0 when sellable is 1', () => {
  const products = [
    { id: 1, name: 'Indrayani Rice', stock: 1, reserved: 0 }
  ];
  const items = [{ id: 1, qty: 0 }];

  const res = inventory.check(products, items);

  // qty (0) >= sellable (1) is false, so it returns ok: true
  assert.equal(res.ok, true);
});

test('inventory.check with stock 4 and reserved 3 computes sellable 1 and allows qty 1', () => {
  const products = [
    { id: 1, name: 'Indrayani Rice', stock: 4, reserved: 3 }
  ];

  // getSellableStock is max(0, 4 - 3) = 1
  assert.equal(inventory.getSellableStock(products[0]), 1);

  const items = [{ id: 1, qty: 1 }];
  const res = inventory.check(products, items);

  // qty (1) <= sellable (1) is allowed
  assert.equal(res.ok, true);
});

test('inventory.reserve decrements stock, and orders.cancel on pending order restores stock to original level', () => {
  // In-memory db representation (never touches data/db.json)
  const db = {
    nextOrderId: 1001,
    orders: [],
    products: [
      {
        id: 1,
        sku: 'GRN-001',
        name: 'Indrayani Basmati Rice 5kg',
        category: 'Staples & Grains',
        unit: 'bag',
        hsn: '1006',
        price: 640,
        stock: 10,
        reserved: 2,
        reorderLevel: 5
      }
    ]
  };

  const product = db.products[0];

  // (1) Record stock and reserved before order
  const beforeStock = product.stock;
  const beforeReserved = product.reserved;
  assert.equal(beforeStock, 10);
  assert.equal(beforeReserved, 2);

  // Line items built exactly as routes/orders.js stores them (uses 'id', not 'productId')
  const items = [
    {
      id: product.id,
      sku: product.sku,
      name: product.name,
      hsn: product.hsn,
      price: product.price,
      qty: 3
    }
  ];

  // Create a pending order in in-memory db
  const order = orders.add(db, {
    customer: 'Walk-in',
    paymentMode: 'cash',
    status: 'pending',
    items: items,
    subtotal: 1920,
    discount: 0,
    tax: 96,
    total: 2016
  });

  assert.equal(order.status, 'pending');

  // (2) Reserve inventory (as routes/orders.js does when placing an order)
  inventory.reserve(db.products, items);

  const afterReserveStock = product.stock;
  const afterReserveReserved = product.reserved;
  // inventory.reserve decrements stock directly, leaves reserved unchanged
  assert.equal(afterReserveStock, 7);
  assert.equal(afterReserveReserved, 2);

  // (3) Cancel the order
  const cancelResult = orders.cancel(db, order.id, 'Customer cancellation');
  assert.equal(cancelResult.ok, true);
  assert.equal(order.status, 'cancelled');

  const afterCancelStock = product.stock;
  const afterCancelReserved = product.reserved;

  // inventory.release matches items by item.id and restores physical stock
  assert.equal(afterCancelStock, 10, 'Stock should be restored from 7 back to 10');
  assert.equal(afterCancelReserved, 2, 'Reserved should remain unchanged at 2');
});

test('CORRECT BEHAVIOUR: a customer can buy exactly the remaining sellable quantity, and cancelling an order returns items to stock exactly once', () => {
  const db = {
    nextOrderId: 1001,
    orders: [],
    products: [
      {
        id: 1,
        sku: 'GRN-001',
        name: 'Indrayani Basmati Rice 5kg',
        category: 'Staples & Grains',
        unit: 'bag',
        hsn: '1006',
        price: 640,
        stock: 5,
        reserved: 1,
        reorderLevel: 2
      }
    ]
  };

  const product = db.products[0];
  // sellable is Math.max(0, 5 - 1) = 4
  assert.equal(inventory.getSellableStock(product), 4);

  // 1. Can buy exactly the remaining sellable quantity (4)
  const exactSellableItems = [{ id: product.id, qty: 4 }];
  const exactCheck = inventory.check(db.products, exactSellableItems);
  assert.equal(exactCheck.ok, true, 'Customer should be able to buy exactly the sellable quantity');

  // 2. Cannot buy more than sellable quantity (5 > 4)
  const overSellableItems = [{ id: product.id, qty: 5 }];
  const overCheck = inventory.check(db.products, overSellableItems);
  assert.equal(overCheck.ok, false, 'Customer should not be able to buy more than sellable quantity');

  // 3. Cancelling an order returns its items to stock, exactly once
  const orderItems = [
    {
      id: product.id,
      sku: product.sku,
      name: product.name,
      hsn: product.hsn,
      price: product.price,
      qty: 4
    }
  ];

  const order = orders.add(db, {
    customer: 'Walk-in',
    paymentMode: 'cash',
    status: 'pending',
    items: orderItems,
    subtotal: 2560,
    discount: 0,
    tax: 128,
    total: 2688
  });

  inventory.reserve(db.products, orderItems);
  assert.equal(product.stock, 1, 'Stock should be deducted from 5 to 1 upon reserve');

  // First cancellation should restore items to stock
  const cancelResult = orders.cancel(db, order.id, 'Customer cancellation');
  assert.equal(cancelResult.ok, true);
  assert.equal(product.stock, 5, 'Stock should be restored from 1 back to 5 on cancellation');

  // Second cancellation attempt should fail and not restore stock again
  const duplicateCancel = orders.cancel(db, order.id, 'Duplicate cancellation');
  assert.equal(duplicateCancel.ok, false);
  assert.equal(product.stock, 5, 'Stock should not be restored a second time');
});
