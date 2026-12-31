// App-wide settings.

// RyderJets WhatsApp support number, in international format.
// To change it, edit the default below, or set VITE_WHATSAPP_NUMBER in a .env.local file
// (local dev) or in Amplify Console → Hosting → Environment variables (deployed app).
export const WHATSAPP_NUMBER: string =
  import.meta.env.VITE_WHATSAPP_NUMBER || "+1 857 409 6296";

// Default country code for phone numbers stored without one (10-digit Indian mobiles)
export const DEFAULT_COUNTRY_CODE = "91";

// Normalizes a phone number to the digits wa.me expects (country code + number, no symbols)
export function waDigits(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  return digits.length === 10 ? DEFAULT_COUNTRY_CODE + digits : digits;
}

// Builds a click-to-chat link to any phone number, with an optional pre-filled message
export function waLinkTo(phone: string, message?: string): string {
  return `https://wa.me/${waDigits(phone)}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

// Builds a click-to-chat link (https://wa.me/<digits>) to the RyderJets support number
export function whatsappLink(message?: string): string {
  return waLinkTo(WHATSAPP_NUMBER, message);
}
