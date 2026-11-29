/**
 * Builds an official WhatsApp deep link (https://wa.me/...) normalizing local Palestinian/Jordanian numbers.
 */
export function normalizeWhatsAppPhone(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('00')) return digits.slice(2);
  // Local Palestinian mobile 059... / 056... -> 97059...
  if (/^05[0-9]{8}$/.test(digits)) {
    return `970${digits.slice(1)}`;
  }
  // Local Jordanian mobile 079... / 078... / 077... -> 9627...
  if (/^07[0-9]{8}$/.test(digits)) {
    return `962${digits.slice(1)}`;
  }
  return digits.replace(/^0+/, '');
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
