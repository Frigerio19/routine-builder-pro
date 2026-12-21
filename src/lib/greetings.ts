export function getTimeGreeting(): { text: string; emoji: string } {
  const h = new Date().getHours();
  if (h < 6) return { text: "Buenas noches", emoji: "🌙" };
  if (h < 12) return { text: "Buen día", emoji: "☀️" };
  if (h < 19) return { text: "Buenas tardes", emoji: "🌤️" };
  return { text: "Buenas noches", emoji: "🌙" };
}

export function formatLongDate(d = new Date()): string {
  return d.toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

const QUOTES = [
  "El cuerpo logra lo que la mente cree.",
  "La constancia es más fuerte que la motivación.",
  "Cada repetición te acerca a tu mejor versión.",
  "No se trata de ser perfecta, sino de no rendirse.",
  "Tu única competencia sos vos misma de ayer.",
  "Lo difícil hoy es lo fácil de mañana.",
  "Entrená la mente, el cuerpo sigue.",
  "Pequeños pasos, grandes cambios.",
  "La disciplina pesa kilos. El arrepentimiento, toneladas.",
  "Hacelo por la vos del futuro.",
];

export function getQuoteOfDay(): string {
  const day = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  return QUOTES[day % QUOTES.length];
}
