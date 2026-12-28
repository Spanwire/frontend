// Die deutschen Texte der GitHub-Karte auf der Kontoseite (#94).
import type { EN_GITHUB } from "./en-github";

/** Die deutschen Texte der GitHub-Karte. */
export const DE_GITHUB: typeof EN_GITHUB = {
  title: "GitHub",
  intro: "Verbinde dein GitHub-Konto, damit Issues aus den Repositorys, die du wählst, zu Aufgaben werden.",
  visibility: "Titel und Text eines Issues erreichen alle in den gewählten Arbeitsbereichen.",
  appTitle: "GitHub-App dieser Installation",
  isSetUp: "Die GitHub-App ist eingerichtet.",
  notSetUp: "Die GitHub-App ist noch nicht eingerichtet.",
  setUpUnknown: "Das Plugin kann nicht sagen, ob die GitHub-App eingerichtet ist. Versuche es später noch einmal.",
  state: {
    down: "Das GitHub-Plugin antwortet nicht.",
    too_old: "Das GitHub-Plugin ist zu alt für diesen Hub. Aktualisiere das Plugin.",
    too_new: "Das GitHub-Plugin ist zu neu für diesen Hub. Aktualisiere den Hub.",
  },
  organization: "Organisation auf GitHub (freiwillig)",
  organizationHint: "Leer lassen, um die App unter deinem eigenen GitHub-Konto anzulegen.",
  setUp: "GitHub-App einrichten",
  inBrowser: "Verbinden und Einrichten gehen in Spanwire im Webbrowser, nicht in der App.",
  unreachable: "Spanwire war nicht erreichbar. Versuche es noch einmal.",
  workspacesFailed: "Deine Arbeitsbereiche konnten nicht gelesen werden.",
  workspaces: "Arbeitsbereiche",
  noWorkspaces: "Du brauchst einen Arbeitsbereich, bevor du dich verbinden kannst.",
  connect: "GitHub verbinden",
  reconnect: "Neu verbinden",
  connected: "Verbunden. Gewählte Repositorys: {n}",
  reading: "Deine Repositorys werden von GitHub gelesen …",
  retry: "Noch einmal versuchen",
  repositories: "Repositorys",
  noRepositories: "Die GitHub-App erreicht noch keines deiner Repositorys.",
  more: "Der App auf GitHub weitere Repositorys geben (öffnet einen neuen Tab)",
  save: "Auswahl speichern",
  saved: "Gespeichert.",
  disconnect: "Trennen",
  disconnectTitle: "GitHub trennen?",
  disconnectText:
    "Wartende Aufgaben aus deinen Issues werden abgebrochen, und deine GitHub-Anmeldung wird gelöscht. Eine laufende Aufgabe läuft ohne GitHub weiter.",
  keep: "Verbunden bleiben",
  disconnected: "GitHub ist getrennt.",
  returned: {
    setup: {
      done: "Die GitHub-App ist eingerichtet.",
      failed: "Das Einrichten der GitHub-App hat nicht geklappt. Versuche es noch einmal.",
      refused: "Die Einrichtung wurde nicht angenommen: Sie ist zu alt oder wurde woanders begonnen. Beginne sie hier neu.",
    },
    connect: {
      done: "GitHub ist verbunden. Wähle jetzt deine Repositorys.",
      failed: "Das Verbinden mit GitHub hat nicht geklappt. Versuche es noch einmal.",
      refused: "Die Verbindung wurde nicht angenommen: Sie ist zu alt oder wurde woanders begonnen. Beginne sie hier neu.",
    },
  },
};
