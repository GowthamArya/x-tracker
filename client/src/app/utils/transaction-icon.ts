import { addIcons } from 'ionicons';
import {
  airplaneOutline,
  bagHandleOutline,
  barbellOutline,
  basketOutline,
  cafeOutline,
  carOutline,
  cashOutline,
  documentTextOutline,
  fastFoodOutline,
  filmOutline,
  giftOutline,
  homeOutline,
  leafOutline,
  medkitOutline,
  pawOutline,
  phonePortraitOutline,
  receiptOutline,
  restaurantOutline,
  schoolOutline,
  shirtOutline,
  trainOutline,
  walletOutline,
  waterOutline
} from 'ionicons/icons';

/**
 * Icon set used by the transaction icon picker below.
 */
const ICONS = {
  airplaneOutline,
  bagHandleOutline,
  barbellOutline,
  basketOutline,
  cafeOutline,
  carOutline,
  cashOutline,
  documentTextOutline,
  fastFoodOutline,
  filmOutline,
  giftOutline,
  homeOutline,
  leafOutline,
  medkitOutline,
  pawOutline,
  phonePortraitOutline,
  receiptOutline,
  restaurantOutline,
  schoolOutline,
  shirtOutline,
  trainOutline,
  walletOutline,
  waterOutline
};

let registered = false;

/**
 * Pick a picture that shows what a transaction was for.
 * The category name is checked first, then the title. A word match wins over the default.
 */
export function transactionIcon(
  categoryName?: string | null,
  title?: string | null,
  type?: 'income' | 'expense' | string | null
): string {

  if (!registered) {
    addIcons(ICONS);
    registered = true;
  }

  const text = `${categoryName ?? ''} ${title ?? ''}`.toLowerCase();

  const rules: Array<[RegExp, string]> = [
    [/(milk|dairy|curd|butter|cream)/, 'water-outline'],
    [/(coconut|vegetable|fruit|greens)/, 'leaf-outline'],
    [/(grocery|groceries|kirana|provision|basket|supermarket)/, 'basket-outline'],
    [/(water|gas|electric|current|power|utility|bill|broadband|internet|recharge|dth|cable)/, 'document-text-outline'],
    [/(snack|chips|bakery|sweets)/, 'fast-food-outline'],
    [/(food|dinner|lunch|breakfast|restaurant|meal|hotel food|swiggy|zomato)/, 'restaurant-outline'],
    [/(tea|coffee|cafe|juice|drink)/, 'cafe-outline'],
    [/(fuel|petrol|diesel|parking|toll|cab|taxi|auto|uber|ola)/, 'car-outline'],
    [/(train|metro|bus|ticket)/, 'train-outline'],
    [/(flight|air|travel|trip)/, 'airplane-outline'],
    [/(rent|house|home|maintenance|repair|furniture)/, 'home-outline'],
    [/(medicine|medical|health|doctor|hospital|pharmacy|tablet)/, 'medkit-outline'],
    [/(school|college|fee|tuition|course|book|education)/, 'school-outline'],
    [/(gym|fitness|sport|yoga)/, 'barbell-outline'],
    [/(movie|cinema|game|entertain|subscription|netflix|spotify)/, 'film-outline'],
    [/(cloth|dress|shirt|shoe|fashion)/, 'shirt-outline'],
    [/(shop|store|amazon|flipkart|buy)/, 'bag-handle-outline'],
    [/(gift|donation|charity|festival)/, 'gift-outline'],
    [/(pet|dog|cat|vet)/, 'paw-outline'],
    [/(mobile|phone|sim|data pack)/, 'phone-portrait-outline'],
    [/(tax|insurance|emi|loan|bank|charge|fine)/, 'wallet-outline'],
    [/(salary|income|interest|bonus|refund|cashback|credit)/, 'cash-outline']
  ];

  for (const [pattern, icon] of rules) {
    if (pattern.test(text)) return icon;
  }

  return type === 'income' ? 'cash-outline' : 'receipt-outline';
}
