# India checkout (Razorpay)

1. Add the variables in `.env.example` to Vercel, using **test** keys first, then redeploy.
2. Razorpay → Account & Settings → Webhooks → Add: `https://YOUR-SITE/api/razorpay-webhook`, event **order.paid**, secret = `RAZORPAY_WEBHOOK_SECRET`.
3. Buy once with the kit and once without it in test mode. Check the thank-you page, the buyer email and the "Ship 1 crochet kit" email.
4. Swap in the live keys (and a live-mode webhook) and redeploy.

Prices are set on the server by `COURSE_PRICE_PAISE` and `KIT_PRICE_PAISE`. If you change them, also change `CONFIG` in `index.html`.
Kit orders and addresses are also saved in the order's notes in Razorpay.
