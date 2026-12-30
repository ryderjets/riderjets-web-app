// App-wide settings.

// RyderJets WhatsApp support number, in international format.
// To change it, edit the default below, or set VITE_WHATSAPP_NUMBER in a .env.local file
// (local dev) or in Amplify Console → Hosting → Environment variables (deployed app).
export const WHATSAPP_NUMBER: string =
  import.meta.env.VITE_WHATSAPP_NUMBER || "+1 857 409 6296";

// Builds a click-to-chat link (https://wa.me/<digits>) with an optional pre-filled message
export function whatsappLink(message?: string): string {
  const digits = WHATSAPP_NUMBER.replace(/\D/g, "");
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
