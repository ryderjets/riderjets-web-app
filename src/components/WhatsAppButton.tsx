import { MessageCircle } from "lucide-react";
import { WHATSAPP_NUMBER, whatsappLink } from "../config";

// Floating "Chat on WhatsApp" button that opens a chat with RyderJets support
export default function WhatsAppButton({ userEmail }: { userEmail?: string }) {
  const message = `Hi RyderJets, I have a question${userEmail ? ` (account: ${userEmail})` : ""}.`;
  return (
    <a
      href={whatsappLink(message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat with RyderJets on WhatsApp (${WHATSAPP_NUMBER})`}
      title={`Chat on WhatsApp: ${WHATSAPP_NUMBER}`}
      style={{
        position: "fixed", right: 24, bottom: 24, zIndex: 150,
        display: "inline-flex", alignItems: "center", gap: 8,
        padding: "12px 16px", borderRadius: 999,
        background: "#25D366", color: "#fff", textDecoration: "none",
        fontFamily: "var(--font-body)", fontSize: 14, fontWeight: 600,
        boxShadow: "0 6px 20px rgba(0,0,0,0.25)",
      }}
    >
      <MessageCircle size={20} />
      Chat on WhatsApp
    </a>
  );
}
