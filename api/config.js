// Prices and the public help address for the page. No secrets here.
import { COURSE, KIT, CURRENCY, SUPPORT, json } from './_lib/shop.js';
export function GET() {
  return json({ course: COURSE, kit: KIT, currency: CURRENCY, support: SUPPORT });
}
