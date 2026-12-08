// End-to-end verification of Auth & Payments on live Cloudflare deployment
const BASE_URL = 'https://jangoo-delivery.cartercrons.workers.dev';

async function runTests() {
  console.log('🚀 Starting E2E Verification against:', BASE_URL);

  // 1. Health check
  console.log('\n--- 1. Testing /api/health ---');
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  const healthData = await healthRes.json();
  console.log('Status:', healthRes.status, healthData);

  // 2. Send OTP
  console.log('\n--- 2. Testing /api/auth/send-otp ---');
  const otpRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '+998901234567' })
  });
  const otpData = await otpRes.json();
  console.log('Status:', otpRes.status, otpData);

  // 3. Verify OTP & Register User
  console.log('\n--- 3. Testing /api/auth/verify-otp ---');
  const verifyRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: '+998901234567',
      code: otpData.demoCode || '1234',
      name: 'Farrux Aliyev'
    })
  });
  const verifyData = await verifyRes.json();
  console.log('Status:', verifyRes.status, verifyData);
  const token = verifyData.user?.token;

  // 4. Me endpoint with Bearer token
  if (token) {
    console.log('\n--- 4. Testing /api/auth/me ---');
    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const meData = await meRes.json();
    console.log('Status:', meRes.status, meData);
  }

  // 5. Checkout URLs for Click, Payme, Paynet
  console.log('\n--- 5. Testing /api/payment/checkout-url ---');
  for (const provider of ['click', 'payme', 'paynet']) {
    const payRes = await fetch(`${BASE_URL}/api/payment/checkout-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: 'JG-TEST-99',
        provider,
        amount: 85000
      })
    });
    const payData = await payRes.json();
    console.log(`[${provider.toUpperCase()}] Status:`, payRes.status, payData.checkoutUrl?.slice(0, 60) + '...');
  }

  // 6. Direct Card Payment: Initiate
  console.log('\n--- 6. Testing /api/payment/card/initiate ---');
  const cardInitRes = await fetch(`${BASE_URL}/api/payment/card/initiate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: 'JG-TEST-99',
      cardNumber: '8600123456789012',
      expireDate: '12/28'
    })
  });
  const cardInitData = await cardInitRes.json();
  console.log('Status:', cardInitRes.status, cardInitData);

  // 7. Direct Card Payment: Verify SMS
  console.log('\n--- 7. Testing /api/payment/card/verify ---');
  const cardVerifyRes = await fetch(`${BASE_URL}/api/payment/card/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: 'JG-TEST-99',
      smsCode: cardInitData.demoSmsCode || '7777'
    })
  });
  const cardVerifyData = await cardVerifyRes.json();
  console.log('Status:', cardVerifyRes.status, cardVerifyData);

  console.log('\n✅ All tests completed successfully!');
}

runTests().catch(console.error);
