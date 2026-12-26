// =========================================================================
// PAYMENTS: Click.uz (SHOP API) + Payme (Merchant API) webhooks,
// checkout links, and the simulated in-app flows (test mode only).
// =========================================================================

import type { Env } from './index';
import { HttpError, json, readJson } from './http';
import { IP_FLOOD_LIMIT, clientIp, md5Hex, randomDigits, rateLimit, safeEqual, sha256Hex, str } from './security';
import { webappUrlOf } from './telegram';
import { recordStatusEvent } from './orderStatus';

const ORDER_ID_RE = /^[A-Za-z0-9_-]{3,40}$/;

function testMode(env: Env): boolean {
  return env.PAYMENTS_TEST_MODE === 'true';
}

async function loadOrder(env: Env, orderId: unknown): Promise<{ id: string; total: number; status: string } | null> {
  const id = String(orderId ?? '');
  if (!ORDER_ID_RE.test(id)) return null;
  const row = await env.DB.prepare('SELECT id, total, status FROM orders WHERE id = ?').bind(id).first<any>();
  return row ? { id: row.id, total: Number(row.total) || 0, status: row.status } : null;
}

async function markOrderPaid(env: Env, orderId: string) {
  // Paid orders go straight to the kitchen, but never resurrect cancelled/completed ones.
  const res = await env.DB.prepare("UPDATE orders SET status = 'cooking' WHERE id = ? AND status = 'received'").bind(orderId).run();
  if (res.meta?.changes) await recordStatusEvent(env.DB, orderId, 'cooking');
}

// -------------------------------------------------------------------------
// Customer-facing endpoints
// -------------------------------------------------------------------------

export async function handlePaymentRoutes(request: Request, env: Env, path: string, method: string): Promise<Response | null> {
  // Checkout link for Click / Payme (amount always comes from the DB order)
  if (path === '/api/payment/checkout-url' && method === 'POST') {
    if (!(await rateLimit(env.DB, `checkout:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000))) {
      throw new HttpError(429, "Juda ko'p so'rov. Birozdan keyin urinib ko'ring");
    }
    const body = await readJson(request);
    const provider = String(body.provider || '');
    const order = await loadOrder(env, body.orderId);
    if (!order) throw new HttpError(404, 'Buyurtma topilmadi');
    if (order.status === 'cancelled') throw new HttpError(409, 'Buyurtma bekor qilingan');
    if (!(await rateLimit(env.DB, `checkout-order:${String(body.orderId)}`, 20, 10 * 60_000))) {
      throw new HttpError(429, "Juda ko'p so'rov. Birozdan keyin urinib ko'ring");
    }

    let checkoutUrl = '';
    let deepLink = '';
    if (provider === 'click') {
      if (!env.CLICK_SERVICE_ID || !env.CLICK_MERCHANT_ID) throw new HttpError(503, "Click to'lovi hali sozlanmagan");
      const q = new URLSearchParams({
        service_id: env.CLICK_SERVICE_ID,
        merchant_id: env.CLICK_MERCHANT_ID,
        amount: String(order.total),
        transaction_param: order.id,
        return_url: webappUrlOf(env),
      });
      checkoutUrl = `https://my.click.uz/services/pay?${q}`;
    } else if (provider === 'payme') {
      if (!env.PAYME_MERCHANT_ID) throw new HttpError(503, "Payme to'lovi hali sozlanmagan");
      const params = `m=${env.PAYME_MERCHANT_ID};ac.order_id=${order.id};a=${Math.round(order.total * 100)};c=${webappUrlOf(env)}`;
      checkoutUrl = `https://checkout.paycom.uz/${btoa(params)}`;
    } else {
      throw new HttpError(400, "Bu to'lov turi hozircha qo'llab-quvvatlanmaydi");
    }
    return json({ success: true, provider, orderId: order.id, checkoutUrl, deepLink });
  }

  // ---- Simulated flows: disabled unless PAYMENTS_TEST_MODE=true ----
  const simulated = [
    '/api/payment/card/initiate',
    '/api/payment/card/verify',
    '/api/payment/direct-process',
    '/api/payment/gpay/process',
  ];
  if (simulated.includes(path) && method === 'POST') {
    if (!testMode(env)) {
      throw new HttpError(503, "Ilova ichida to'g'ridan-to'g'ri to'lov hali ulanmagan. Iltimos, Click/Payme yoki naqd to'lovni tanlang.");
    }
    if (!(await rateLimit(env.DB, `paysim:${clientIp(request)}`, IP_FLOOD_LIMIT, 10 * 60_000))) {
      throw new HttpError(429, "Juda ko'p so'rov");
    }
    const body = await readJson(request);
    const order = await loadOrder(env, body.orderId);
    if (!order) throw new HttpError(404, 'Buyurtma topilmadi');

    if (path === '/api/payment/card/initiate') {
      const cleanCard = String(body.cardNumber || '').replace(/\D/g, '');
      if (cleanCard.length !== 16) throw new HttpError(400, "Karta raqami 16 ta raqamdan iborat bo'lishi kerak!");
      if (!/^\d{2}\/\d{2}$/.test(String(body.expireDate || '').trim())) {
        throw new HttpError(400, "Amal qilish muddati MM/YY formatida bo'lishi kerak!");
      }
      const maskedCard = `${cleanCard.slice(0, 4)} **** **** ${cleanCard.slice(-4)}`;
      const cardType = cleanCard.startsWith('8600') ? 'Uzcard' : cleanCard.startsWith('9860') ? 'Humo' : 'Visa/Mastercard';
      const smsCode = randomDigits(4);
      const paymentId = `card_${order.id}`;
      await env.DB.prepare(
        'INSERT OR REPLACE INTO payments (id, order_id, provider, amount, status, transaction_id, card_pan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(paymentId, order.id, 'card', order.total, 'pending', await sha256Hex(`${order.id}:${smsCode}`), maskedCard, Date.now())
        .run();
      // TEST MODE ONLY: the code is returned so the flow can be exercised without a real bank.
      return json({ success: true, paymentId, cardType, maskedCard, testMode: true, demoSmsCode: smsCode });
    }

    if (path === '/api/payment/card/verify') {
      const code = String(body.smsCode || '').trim();
      const p = await env.DB.prepare("SELECT transaction_id FROM payments WHERE id = ? AND status = 'pending'")
        .bind(`card_${order.id}`)
        .first<any>();
      if (!p || !(await safeEqual(await sha256Hex(`${order.id}:${code}`), String(p.transaction_id)))) {
        throw new HttpError(400, "SMS tasdiqlash kodi noto'g'ri");
      }
      await env.DB.prepare("UPDATE payments SET status = 'paid', paid_at = ? WHERE id = ?").bind(Date.now(), `card_${order.id}`).run();
      await markOrderPaid(env, order.id);
      return json({ success: true, testMode: true, message: "To'lov (test rejimi) qabul qilindi." });
    }

    // direct-process / gpay
    const provider = path.endsWith('gpay/process') ? 'gpay' : str(body.provider, 20, 'online').toLowerCase();
    const paymentId = `${provider}_${order.id}`;
    await env.DB.prepare(
      'INSERT OR REPLACE INTO payments (id, order_id, provider, amount, status, card_pan, created_at, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(paymentId, order.id, provider, order.total, 'paid', `${provider.toUpperCase()} (test)`, Date.now(), Date.now())
      .run();
    await markOrderPaid(env, order.id);
    return json({ success: true, paymentId, provider, orderId: order.id, testMode: true, message: "To'lov (test rejimi) qabul qilindi." });
  }

  if (path === '/api/payment/click/prepare' || path === '/api/payment/click/complete') {
    if (method !== 'POST') return null;
    return handleClick(request, env, path.endsWith('complete') ? 1 : 0);
  }

  if (path === '/api/payment/payme' && method === 'POST') {
    return handlePayme(request, env);
  }

  return null;
}

// -------------------------------------------------------------------------
// Click.uz SHOP API (Prepare action=0, Complete action=1)
// -------------------------------------------------------------------------

async function readForm(request: Request): Promise<Record<string, string>> {
  const ct = request.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const b = await readJson(request, 20_000);
    return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, String(v ?? '')]));
  }
  const text = (await request.text()).slice(0, 20_000);
  return Object.fromEntries(new URLSearchParams(text).entries());
}

async function handleClick(request: Request, env: Env, expectedAction: 0 | 1): Promise<Response> {
  const p = await readForm(request);
  const reply = (error: number, error_note: string, extra: Record<string, unknown> = {}) =>
    json({ click_trans_id: p.click_trans_id, merchant_trans_id: p.merchant_trans_id, error, error_note, ...extra });

  if (!env.CLICK_SECRET_KEY || !env.CLICK_SERVICE_ID) return reply(-8, 'Merchant not configured');

  const signSource =
    `${p.click_trans_id ?? ''}${p.service_id ?? ''}${env.CLICK_SECRET_KEY}${p.merchant_trans_id ?? ''}` +
    (expectedAction === 1 ? `${p.merchant_prepare_id ?? ''}` : '') +
    `${p.amount ?? ''}${p.action ?? ''}${p.sign_time ?? ''}`;
  const validSign = await safeEqual(await md5Hex(signSource), String(p.sign_string || '').toLowerCase());
  if (!validSign) return reply(-1, 'SIGN CHECK FAILED!');
  if (p.service_id !== env.CLICK_SERVICE_ID) return reply(-8, 'Error in request from click');
  if (String(p.action) !== String(expectedAction)) return reply(-3, 'Action not found');

  const order = await loadOrder(env, p.merchant_trans_id);
  if (!order) return reply(-5, 'User does not exist');
  const amount = Number(p.amount);
  if (!Number.isFinite(amount) || Math.abs(order.total - amount) > 0.01) return reply(-2, 'Incorrect parameter amount');

  const paymentId = `click_${p.click_trans_id}`;
  const paid = await env.DB.prepare("SELECT id FROM payments WHERE order_id = ? AND status = 'paid'").bind(order.id).first();

  if (expectedAction === 0) {
    if (paid) return reply(-4, 'Already paid');
    if (order.status === 'cancelled') return reply(-9, 'Transaction cancelled');
    const prepareId = Date.now();
    await env.DB.prepare(
      'INSERT OR REPLACE INTO payments (id, order_id, provider, amount, status, transaction_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(paymentId, order.id, 'click', amount, 'pending', String(prepareId), Date.now())
      .run();
    return reply(0, 'Success', { merchant_prepare_id: prepareId });
  }

  const payment = await env.DB.prepare('SELECT status, transaction_id FROM payments WHERE id = ?').bind(paymentId).first<any>();
  if (!payment || String(payment.transaction_id) !== String(p.merchant_prepare_id)) return reply(-6, 'Transaction does not exist');
  if (payment.status === 'paid') return reply(-4, 'Already paid');
  if (payment.status === 'cancelled') return reply(-9, 'Transaction cancelled');
  if (Number(p.error) < 0) {
    await env.DB.prepare("UPDATE payments SET status = 'cancelled' WHERE id = ?").bind(paymentId).run();
    return reply(-9, 'Transaction cancelled');
  }
  // Conditional: a repeated "complete" call can't mark the payment (and the order) paid twice
  const done = await env.DB.prepare("UPDATE payments SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'")
    .bind(Date.now(), paymentId)
    .run();
  if (!done.meta?.changes) return reply(-4, 'Already paid');
  await markOrderPaid(env, order.id);
  return reply(0, 'Success', { merchant_confirm_id: Date.now() });
}

// -------------------------------------------------------------------------
// Payme Merchant API (JSON-RPC 2.0)
// -------------------------------------------------------------------------

const PAYME_TIMEOUT_MS = 12 * 60 * 60 * 1000;

async function handlePayme(request: Request, env: Env): Promise<Response> {
  let rpc: any = {};
  const err = (code: number, message: string, data?: string) =>
    json({ jsonrpc: '2.0', id: rpc?.id ?? null, error: { code, message: { uz: message, ru: message, en: message }, data } });
  const ok = (result: unknown) => json({ jsonrpc: '2.0', id: rpc?.id ?? null, result });

  // Authorization: Basic base64("Paycom:<KEY>")
  const auth = request.headers.get('Authorization') || '';
  const expected = env.PAYME_KEY ? `Basic ${btoa(`Paycom:${env.PAYME_KEY}`)}` : '';
  if (!expected || !(await safeEqual(auth, expected))) return err(-32504, 'Insufficient privilege to perform this method');

  try {
    rpc = await readJson(request, 20_000);
  } catch {
    return err(-32700, 'Parse error');
  }
  const params = rpc.params || {};
  const db = env.DB;

  const loadTx = (id: string) => db.prepare('SELECT * FROM payme_transactions WHERE id = ?').bind(id).first<any>();
  const txView = (t: any) => ({
    create_time: Number(t.create_time) || 0,
    perform_time: Number(t.perform_time) || 0,
    cancel_time: Number(t.cancel_time) || 0,
    transaction: String(t.id),
    state: Number(t.state),
    reason: t.reason === null || t.reason === undefined ? null : Number(t.reason),
  });

  const checkOrder = async (): Promise<Response | { id: string; total: number }> => {
    const order = await loadOrder(env, params?.account?.order_id);
    if (!order) return err(-31050, 'Order not found', 'order_id');
    if (order.status === 'cancelled' || order.status === 'completed') return err(-31050, 'Order not available', 'order_id');
    if (Math.round(order.total * 100) !== Number(params.amount)) return err(-31001, 'Incorrect amount');
    return order;
  };

  switch (rpc.method) {
    case 'CheckPerformTransaction': {
      const o = await checkOrder();
      if (o instanceof Response) return o;
      const paid = await db.prepare("SELECT id FROM payments WHERE order_id = ? AND status = 'paid'").bind(o.id).first();
      if (paid) return err(-31051, 'Order already paid', 'order_id');
      return ok({ allow: true });
    }

    case 'CreateTransaction': {
      const id = String(params.id || '');
      const existing = await loadTx(id);
      if (existing) {
        if (Number(existing.state) !== 1) return err(-31008, 'Unable to complete operation');
        if (Date.now() - Number(existing.create_time) > PAYME_TIMEOUT_MS) {
          await db.prepare('UPDATE payme_transactions SET state = -1, reason = 4, cancel_time = ? WHERE id = ?').bind(Date.now(), id).run();
          return err(-31008, 'Transaction timed out');
        }
        return ok({ create_time: Number(existing.create_time), transaction: id, state: 1 });
      }
      const o = await checkOrder();
      if (o instanceof Response) return o;
      const other = await db.prepare('SELECT id FROM payme_transactions WHERE order_id = ? AND state IN (1, 2)').bind(o.id).first();
      if (other) return err(-31051, 'Another transaction is in progress for this order', 'order_id');
      const createTime = Number(params.time) || Date.now();
      await db.prepare(
        'INSERT INTO payme_transactions (id, order_id, amount, state, create_time, perform_time, cancel_time, reason) VALUES (?, ?, ?, 1, ?, 0, 0, NULL)',
      )
        .bind(id, o.id, Number(params.amount), createTime)
        .run();
      return ok({ create_time: createTime, transaction: id, state: 1 });
    }

    case 'PerformTransaction': {
      const id = String(params.id || '');
      const tx = await loadTx(id);
      if (!tx) return err(-31003, 'Transaction not found');
      if (Number(tx.state) === 2) return ok({ transaction: id, perform_time: Number(tx.perform_time), state: 2 });
      if (Number(tx.state) !== 1) return err(-31008, 'Unable to complete operation');
      if (Date.now() - Number(tx.create_time) > PAYME_TIMEOUT_MS) {
        await db.prepare('UPDATE payme_transactions SET state = -1, reason = 4, cancel_time = ? WHERE id = ?').bind(Date.now(), id).run();
        return err(-31008, 'Transaction timed out');
      }
      const now = Date.now();
      // Only the call that actually moves the transaction 1 -> 2 records the payment
      const moved = await db.prepare('UPDATE payme_transactions SET state = 2, perform_time = ? WHERE id = ? AND state = 1').bind(now, id).run();
      if (!moved.meta?.changes) {
        const cur = await loadTx(id);
        if (cur && Number(cur.state) === 2) return ok({ transaction: id, perform_time: Number(cur.perform_time), state: 2 });
        return err(-31008, 'Unable to complete operation');
      }
      await db.batch([
        db.prepare(
          'INSERT OR REPLACE INTO payments (id, order_id, provider, amount, status, transaction_id, created_at, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(`payme_${id}`, tx.order_id, 'payme', Number(tx.amount) / 100, 'paid', id, Number(tx.create_time), now),
      ]);
      await markOrderPaid(env, tx.order_id);
      return ok({ transaction: id, perform_time: now, state: 2 });
    }

    case 'CancelTransaction': {
      const id = String(params.id || '');
      const tx = await loadTx(id);
      if (!tx) return err(-31003, 'Transaction not found');
      const state = Number(tx.state);
      if (state < 0) return ok({ transaction: id, cancel_time: Number(tx.cancel_time), state });
      const newState = state === 2 ? -2 : -1;
      const now = Date.now();
      await db.prepare('UPDATE payme_transactions SET state = ?, reason = ?, cancel_time = ? WHERE id = ?')
        .bind(newState, Number(params.reason) || null, now, id)
        .run();
      if (state === 2) {
        await db.prepare("UPDATE payments SET status = 'refunded' WHERE id = ?").bind(`payme_${id}`).run();
      }
      return ok({ transaction: id, cancel_time: now, state: newState });
    }

    case 'CheckTransaction': {
      const tx = await loadTx(String(params.id || ''));
      if (!tx) return err(-31003, 'Transaction not found');
      return ok(txView(tx));
    }

    case 'GetStatement': {
      const { results } = await db
        .prepare('SELECT * FROM payme_transactions WHERE create_time BETWEEN ? AND ? ORDER BY create_time ASC')
        .bind(Number(params.from) || 0, Number(params.to) || 0)
        .all<any>();
      return ok({
        transactions: (results || []).map(t => ({
          id: String(t.id),
          time: Number(t.create_time),
          amount: Number(t.amount),
          account: { order_id: t.order_id },
          ...txView(t),
        })),
      });
    }

    default:
      return err(-32601, 'Method not found');
  }
}
