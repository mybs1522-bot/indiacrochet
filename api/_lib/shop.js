// Shared helpers for the India checkout (Razorpay). Every secret comes from environment variables
// set on the host (Vercel → Project → Settings → Environment Variables). Never put keys in files.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const env = (k, d = '') => process.env[k] || d;
const paise = (k, d) => { const n = parseInt(env(k), 10); return n >= 100 ? n : d; };

// Prices are decided here on the server, never by the browser. Razorpay amounts are in paise: 39900 = ₹399.
export const PRODUCT = 'crochet-course-in';
export const CURRENCY = 'INR';
export const COURSE = paise('COURSE_PRICE_PAISE', 39900);
export const KIT = paise('KIT_PRICE_PAISE', 99900);
// Public help address: shown on the page, in buyers' emails, and where kit orders go unless ORDERS_EMAIL is set.
export const SUPPORT = env('SUPPORT_EMAIL', 'hello@learncrochet.org');
export const KIT_ITEMS = 'Zip pouch, 6 yarn balls, 9 crochet hooks, 10 stitch markers, 5 yarn needles, scissors, measuring tape';

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export const validEmail = e => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => String(Math.floor(Date.now() / 1000));

export async function razorpay(method, path, body) {
  const auth = Buffer.from(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`).toString('base64');
  const r = await fetch('https://api.razorpay.com/v1' + path, {
    method,
    headers: { authorization: 'Basic ' + auth, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Razorpay ${r.status} ${d.error?.description || ''}`);
  return d;
}

// Loads an order from Razorpay and returns it only if it is one of ours and fully paid.
export async function paidOrder(id) {
  if (typeof id !== 'string' || !/^order_[A-Za-z0-9]+$/.test(id)) return null;
  let order = await razorpay('GET', '/orders/' + id).catch(e => { console.error('order lookup', e.message); return null; });
  if (!order || order.notes?.product !== PRODUCT) return null;
  if (order.status !== 'paid') {
    // Accounts without automatic capture leave the payment "authorized": capture it now.
    const { items = [] } = await razorpay('GET', `/orders/${id}/payments`);
    const held = items.find(p => p.status === 'authorized' && p.amount === order.amount);
    if (!held) return null;
    await razorpay('POST', `/payments/${held.id}/capture`, { amount: order.amount, currency: order.currency })
      .catch(e => console.error('capture', e.message));   // the webhook may have captured it first
    order = await razorpay('GET', '/orders/' + id);
  }
  return order.status === 'paid' ? order : null;
}

// Razorpay replaces all notes on update, so always send the existing ones too.
export async function addNotes(order, extra) {
  order.notes = { ...order.notes, ...extra };
  await razorpay('PATCH', '/orders/' + order.id, { notes: order.notes });
}

export function validWebhook(raw, signature) {
  const secret = env('RAZORPAY_WEBHOOK_SECRET');
  if (!secret || !signature) return false;
  const a = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex')), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

const DEFAULT_DELIVERY_URL = 'https://drive.google.com/drive/folders/1nPBjE2lF69x2nd7lGw9O8EhKV7bhMch6?usp=sharing';
export const access = () => {
  const courseUrl = env('COURSE_URL', DEFAULT_DELIVERY_URL), ebooks = env('EBOOKS_URL');
  return { courseUrl, ebooksUrl: ebooks !== courseUrl ? ebooks : '' };
};

export const hasKit = order => order.notes.kit === '1';
const rupees = p => '₹' + (p / 100).toLocaleString('en-IN');
const addressHtml = n => [n.name, n.address, `${n.city}, ${n.state} ${n.pincode}`, 'Mobile: +91 ' + n.phone].map(esc).join('<br>');

async function sendMail(to, subject, html, replyTo) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env('RESEND_API_KEY')}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env('MAIL_FROM', 'Learn Crochet with Sana <orders@learncrochet.org>'), to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}) })
  });
  if (!r.ok) throw new Error('Resend ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

// Buyer's email: course + ebooks links, and the kit's delivery address if they ordered one.
export async function sendAccessEmail(order) {
  const n = order.notes, { courseUrl, ebooksUrl } = access();
  const site = env('SITE_URL').replace(/\/$/, '');
  const btn = (href, label) => `<a href="${esc(href)}" style="display:inline-block;background:#c4546c;color:#fff;font-weight:800;text-decoration:none;padding:14px 26px;border-radius:999px;margin:6px 0">${esc(label)}</a>`;
  const buttons = ebooksUrl
    ? `${btn(courseUrl, 'Open the course')}<br>${btn(ebooksUrl, 'Get the 1,000+ ebooks')}`
    : btn(courseUrl, 'Open your course & 1,000+ ebooks');
  const html = `<div style="font-family:Nunito,Arial,sans-serif;max-width:520px;margin:0 auto;color:#3b2228;line-height:1.6">
  <h1 style="font-size:26px;margin:0 0 6px">Welcome, ${esc(n.name)}!</h1>
  <p>Thank you for joining <b>Learn Crochet with Sana</b>. Your course and your 1,000+ pattern ebooks are ready.</p>
  <p>${buttons}</p>
  <p style="font-size:14px;color:#6e4f56;word-break:break-all">Direct access link: <a href="${esc(courseUrl)}">${esc(courseUrl)}</a></p>
  ${hasKit(order) ? `<div style="background:#fbeaec;border-radius:14px;padding:14px 18px;margin:16px 0"><b>Your Crochet Starter Kit is ordered</b><br>${esc(KIT_ITEMS)}.<br><br><b>Delivering to:</b><br>${addressHtml(n)}<br><br>Something wrong in the address? Reply to this email straight away.</div>` : ''}
  <p style="font-size:14px;color:#6e4f56">Order ${esc(order.id)} · Paid ${esc(rupees(order.amount))}</p>
  ${site ? `<p>Lost this email later? Your access page: <a href="${esc(site)}/thank-you.html?order_id=${esc(order.id)}">open it here</a>.</p>` : ''}
  <p>Questions? Just reply or write to <a href="mailto:${esc(SUPPORT)}">${esc(SUPPORT)}</a>.</p>
  <p style="font-family:Caveat,cursive;font-size:24px;color:#c4546c">Happy hooking, Sana</p></div>`;
  await sendMail(n.email, 'Your crochet course is ready 🧶', html, SUPPORT);
}

// Seller's email: what to pack and where to send it.
async function sendKitOrderEmail(order) {
  const to = env('ORDERS_EMAIL', SUPPORT), n = order.notes;
  await sendMail(to, `Ship 1 crochet kit: ${n.name}, ${n.city}`,
    `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>New kit order</h2><p><b>Pack:</b> ${esc(KIT_ITEMS)}</p><p><b>Ship to:</b><br>${addressHtml(n)}</p><p><b>Email:</b> ${esc(n.email)}<br><b>Order:</b> ${esc(order.id)}<br><b>Paid:</b> ${esc(rupees(order.amount))}</p></div>`, n.email);
}

const sha256 = s => createHash('sha256').update(String(s).trim().toLowerCase()).digest('hex');
async function sendMetaPurchase(order) {
  const pixelId = env('META_PIXEL_ID', '2180935369175170'), token = env('META_CAPI_TOKEN'), site = env('SITE_URL').replace(/\/$/, '');
  if (!token) return;
  const r = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ data: [{
      event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: order.id, action_source: 'website',
      ...(site ? { event_source_url: site + '/thank-you.html' } : {}),
      user_data: { em: [sha256(order.notes.email)] },
      custom_data: { value: order.amount / 100, currency: CURRENCY }
    }] })
  });
  if (!r.ok) throw new Error('Meta CAPI ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

// Sends each email once per order. The order's notes record what was sent, so the webhook
// and the thank-you page don't repeat each other. Throws if something still needs a retry.
export async function deliverOnce(order) {
  const failed = [];
  if (!order.notes.access_emailed) {
    try {
      await sendAccessEmail(order);
      await addNotes(order, { access_emailed: now() });
      await sendMetaPurchase(order).catch(e => console.error('meta capi', e.message));
    } catch (e) { failed.push(e.message); }
  }
  if (hasKit(order) && !order.notes.kit_emailed) {
    try { await sendKitOrderEmail(order); await addNotes(order, { kit_emailed: now() }); } catch (e) { failed.push(e.message); }
  }
  if (failed.length) throw new Error(failed.join(' | '));
}
