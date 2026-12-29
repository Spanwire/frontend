import type { EN_RULES } from "./en-rules";

/** The German copy of the Account page's rules card (#622, Spanwire ADR 0131). */
export const DE_RULES: typeof EN_RULES = {
  title: "Befehle, die du ab jetzt erlaubst",
  meaning:
    "Eine Regel gilt in jedem Ordner jeder Station, die du lenkst, liest nur den Text des Befehls, und auf der Station einer Organisation gelten die Regeln jedes ihrer Admins.",
  empty:
    "Noch keine Regeln. Wenn eine Sitzung einen Befehl ausführen will, für den es eine Regel geben kann, drück bei der Nachfrage auf „… ab jetzt erlauben“, um eine anzulegen.",
  unreadable: "Deine Regeln konnten nicht gelesen werden.",
  reading: "Deine Regeln werden gelesen …",
  list: "Deine Regeln",
  given: "Erteilt am {date}",
  delete: "Löschen",
  deleteRule: "Die Regel {rule} löschen",
  deleteTitle: "Die Regel „{rule}“ löschen?",
  deleteBody:
    "Befehle ohne Zusätze wie Pipes oder Verkettungen, die mit {rule} beginnen, werden ab der nächsten Nachfrage wieder erfragt. Was schon erlaubt wurde, bleibt erlaubt.",
  keep: "Behalten",
  deleted: "Die Regel „{rule}“ wurde gelöscht.",
};
