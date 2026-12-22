// Prices for the page. No secrets here.
import { COURSE, KIT, CURRENCY, json } from './_lib/shop.js';
export function GET() {
  return json({ course: COURSE, kit: KIT, currency: CURRENCY });
}
