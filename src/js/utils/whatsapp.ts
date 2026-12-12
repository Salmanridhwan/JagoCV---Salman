// Nomor WhatsApp admin (format internasional tanpa "+").
export const ADMIN_WHATSAPP_NUMBER = "6282115190863";

export function openAdminWhatsApp(text: string): void {
  window.open(
    `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`,
    "_blank",
    "noopener,noreferrer",
  );
}
