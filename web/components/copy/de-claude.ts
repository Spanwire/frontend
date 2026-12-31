import type { EN_CLAUDE } from "./en-claude";

/** Die Karte für das eigene Claude-Token (Spanwire #721). */
export const DE_CLAUDE: typeof EN_CLAUDE = {
  title: "Dein Claude-Token",
  hint: "Sitzungen, die du auf einer Station mit Containern startest, nutzen dieses Token und zählen so auf dein eigenes Abo. Erzeuge eines mit claude setup-token. Spanwire speichert es verschlüsselt und zeigt es nie wieder.",
  none: "Kein Token gespeichert.",
  since: "Seit {date} ist ein Token gespeichert.",
  label: "Claude-Token",
  save: "Speichern",
  remove: "Entfernen",
  failed: "Das hat nicht geklappt: {error}",
};
