// Test helper (LOCAL ONLY): makes the shop accept orders for the duration of a test and puts everything back.
//
// Since the server rejects orders when the branch is closed (hours, manual close, blocked) or when maintenance
// is on, a test that places orders must first make sure none of that applies.
// This helper changes only the local data of the branch "b-buv-markaz" and the maintenance setting, and restores
// them (the stored minOrderAmount is remembered and written back too).
// It never bypasses a server rule: it uses the normal admin API with the admin token the script already has.
//
//   const shop = await openShop({ baseUrl, adminToken });   // right after the admin login
//   try { ...test... } finally { await shop.restore(); }    // restore() can be called more than once

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', '::1'];

export async function openShop({ baseUrl, adminToken, branchId = 'b-buv-markaz' }) {
  const base = String(baseUrl).replace(/\/+$/, '');
  const host = new URL(base).hostname;
  if (!LOCAL_HOSTS.includes(host)) {
    console.error(`Refusing to change shop settings on "${host}": local only.`);
    process.exit(2);
  }

  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    return { status: res.status, data };
  };

  const branchRes = await call('/api/branches');
  const branch = (branchRes.data || []).find(b => b.id === branchId);
  if (!branch) throw new Error(`open-shop: branch "${branchId}" not found in the local database`);
  const settingsRes = await call('/api/settings');
  const settings = settingsRes.data || {};

  const original = {
    isOpen: Boolean(branch.isOpen),
    status: branch.status || 'active',
    workHours: branch.workHours || '',
    maintenanceMode: Boolean(settings.maintenanceMode),
    minOrderAmount: Number(settings.minOrderAmount || 0),
  };
  console.log(`[open-shop] original ${branchId}: isOpen=${original.isOpen} status=${original.status} workHours="${original.workHours}"`);
  console.log(`[open-shop] original settings: maintenanceMode=${original.maintenanceMode} minOrderAmount=${original.minOrderAmount}`);
  if (!original.workHours) {
    console.warn('[open-shop] WARNING: the original work hours are empty. The server ignores an empty value, so they cannot be put back.');
  }

  // restore() may be called many times, also at the same moment: one run, everyone waits for it.
  // A failed restore throws (the test must fail) and may be tried again.
  let done = false;
  let pending = null;
  const doRestore = async () => {
    const b = await call(`/api/branches/${encodeURIComponent(branchId)}`, 'PUT', {
      status: original.status,
      isOpen: original.isOpen,
      ...(original.workHours ? { workHours: original.workHours } : {}),
    });
    const s = await call('/api/settings', 'POST', {
      maintenanceMode: original.maintenanceMode,
      minOrderAmount: original.minOrderAmount,
    });
    if (b.status !== 200 || s.status !== 200) {
      throw new Error(`open-shop: RESTORE FAILED (branch ${b.status}, settings ${s.status}); put the local data back by hand: ${JSON.stringify(original)}`);
    }
    console.log('[open-shop] restored: ok');
  };
  const restore = () => {
    if (done) return Promise.resolve();
    if (!pending) {
      pending = doRestore()
        .then(() => {
          done = true;
          process.off('SIGINT', onSigint);
        })
        .finally(() => {
          pending = null;
        });
    }
    return pending;
  };
  const onSigint = () => {
    restore()
      .catch(e => console.error(e.message))
      .finally(() => process.exit(130));
  };
  process.on('SIGINT', onSigint);

  try {
    const b = await call(`/api/branches/${encodeURIComponent(branchId)}`, 'PUT', { status: 'active', isOpen: true, workHours: '24/7' });
    const s = await call('/api/settings', 'POST', { maintenanceMode: false });
    if (b.status !== 200 || s.status !== 200) throw new Error(`open-shop: could not open the shop (branch ${b.status}, settings ${s.status})`);
  } catch (e) {
    await restore().catch(re => console.error(re.message)); // whatever failed while opening, put things back
    throw e;
  }
  return { restore, original };
}
