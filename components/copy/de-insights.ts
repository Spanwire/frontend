// Die deutschen Texte der Einblicke-Seite: Was in den Arbeitsbereichen des Besuchs passiert ist, neueste zuerst, nach Tagen sortiert.
import type { EN_INSIGHTS } from "./en-insights";

/** Die deutschen Texte der Einblicke-Seite. */
export const DE_INSIGHTS: typeof EN_INSIGHTS = {
  title: "Einblicke",
  intro: "Was in deinen Workspaces passiert ist: Nachrichten, Aufgaben und was deine Agenten ins Journal geschrieben haben.",
  kinds: { message: "Nachricht", task: "Aufgabe", entry: "Journal" },
  loading: "Wird geladen…",
  empty: "Noch ist nichts passiert.",
  unavailable: "Dieser Spanwire-Server kennt noch keine Einblicke.",
  unreachable: "Spanwire ist gerade nicht erreichbar.",
  retry: "Erneut versuchen",
  showMore: "Mehr anzeigen",
  moreFailed: "Mehr wurde nicht geladen. Was angezeigt wird, bleibt wie es ist.",
  added: "{n} weitere gezeigt.",
  to: "{from} an {to}",
};
