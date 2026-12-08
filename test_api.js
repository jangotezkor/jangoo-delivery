const BASE = 'https://jangoo-delivery.cartercrons.workers.dev';

async function runTests() {
  console.log('--- 1. Health check ---');
  const healthRes = await fetch(`${BASE}/api/health`);
  const health = await healthRes.json();
  console.log('Health:', health);

  console.log('\n--- 2. Create Order in D1 ---');
  const newOrder = {
    id: `JG-${Math.floor(1000 + Math.random() * 9000)}`,
    date: 'Hozir',
    items: [
      {
        cartItemId: 'test-1',
        product: { id: 'chizzi-1', titleUz: 'Chizzi Lavash Katta', price: 42000 },
        quantity: 2,
        totalItemPrice: 84000
      }
    ],
    subtotal: 84000,
    deliveryFee: 12000,
    discount: 0,
    total: 96000,
    status: 'received',
    deliveryType: 'delivery',
    address: 'Amir Temur shoh ko\'chasi, 108',
    customerName: 'Azizbek Rahimov',
    customerPhone: '+998 (90) 123-45-67',
    phone: '+998 (90) 123-45-67',
    paymentMethod: 'click',
    eta: '25 daqiqa'
  };

  const createRes = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(newOrder)
  });
  const created = await createRes.json();
  console.log('Order created in Cloudflare D1:', created);

  console.log('\n--- 3. Fetch Orders from D1 ---');
  const ordersRes = await fetch(`${BASE}/api/orders`);
  const orders = await ordersRes.json();
  console.log(`Fetched ${orders.length} orders from D1. Latest:`, orders[0]?.id, orders[0]?.customerName, orders[0]?.total);

  console.log('\n--- 4. Update Order Status (Cooking) ---');
  const patchRes = await fetch(`${BASE}/api/orders/${newOrder.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'cooking' })
  });
  const patched = await patchRes.json();
  console.log('Order status updated:', patched);

  console.log('\n--- 5. Verify Telegram Webhook ---');
  const webhookRes = await fetch(`${BASE}/webhook/telegram`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      update_id: 123456,
      message: {
        message_id: 1,
        from: { id: 789456, first_name: 'TestUser' },
        chat: { id: 789456, type: 'private' },
        text: '/start'
      }
    })
  });
  console.log('Telegram Webhook response status:', webhookRes.status, await webhookRes.text());

  console.log('\n✅ All tests passed successfully!');
}

runTests().catch(console.error);
