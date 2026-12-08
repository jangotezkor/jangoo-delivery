const BASE_URL = 'https://jangoo-delivery.cartercrons.workers.dev';

async function runTests() {
  console.log('--- 1. Testing GET /api/staff ---');
  const staffRes = await fetch(`${BASE_URL}/api/staff`);
  const staffData = await staffRes.json();
  console.log(`Staff count: ${staffData.length}`);
  const sample = staffData[0];
  console.log('Sample staff:', sample ? { login: sample.login, pass: sample.pass } : 'none');
  if (sample && sample.pass === '••••••••') {
    console.error('FAIL: Password is still masked!');
  } else {
    console.log('PASS: Password is not masked.');
  }

  console.log('\n--- 2. Testing POST /api/auth/staff-login ---');
  const testStaffs = [
    { login: 'rest_chilonzor', pass: 'jangoo123', expectedRole: 'restaurant' },
    { login: 'rest_amir', pass: 'jangoo123', expectedRole: 'restaurant' },
    { login: 'kuryer_rustam', pass: 'kuryer123', expectedRole: 'courier' },
    { login: 'kuryer_jasur', pass: 'kuryer123', expectedRole: 'courier' },
  ];

  for (const t of testStaffs) {
    const res = await fetch(`${BASE_URL}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: t.login, pass: t.pass })
    });
    const data = await res.json();
    if (res.ok && data.success && data.role === t.expectedRole) {
      console.log(`PASS: ${t.login} logged in as ${data.role} successfully!`);
    } else {
      console.error(`FAIL: ${t.login} login failed:`, data);
    }
  }

  console.log('\n--- 3. Testing POST /api/auth/send-otp with Telegram ID ---');
  const testPhone = '+998901234567';
  const otpRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: testPhone, telegramId: 641885542 })
  });
  const otpData = await otpRes.json();
  console.log('OTP response:', otpData);

  if (otpData.success && otpData.code) {
    console.log(`PASS: OTP generated: ${otpData.code}`);
    console.log('\n--- 4. Testing POST /api/auth/verify-otp ---');
    const verifyRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: testPhone, code: otpData.code, name: 'Sardor Test' })
    });
    const verifyData = await verifyRes.json();
    console.log('Verify response:', verifyData);
    if (verifyData.success) {
      console.log('PASS: OTP verified and user logged in!');
    } else {
      console.error('FAIL: OTP verify failed:', verifyData);
    }
  }

  console.log('\n--- 5. Testing POST /api/payment/gpay/process ---');
  const gpayRes = await fetch(`${BASE_URL}/api/payment/gpay/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: 'JNG-TEST-999', amount: 125000 })
  });
  const gpayData = await gpayRes.json();
  console.log('Google Pay response:', gpayData);
  if (gpayData.success) {
    console.log('PASS: Google Pay processed successfully!');
  } else {
    console.error('FAIL: Google Pay failed:', gpayData);
  }
}

runTests().catch(console.error);
