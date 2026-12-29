/** The English copy of the Account page's rules card (#622, Spanwire ADR 0131). */
export const EN_RULES = {
  title: "Commands you allow from now on",
  meaning:
    "A rule holds in every folder of every station you direct, reads only the command's text, and on an organization's station the rules of each of its admins apply.",
  empty: "No rules yet. When a session asks to run a command that can have one, press “Allow … from now on” on its prompt to make one.",
  unreadable: "Your rules could not be read.",
  reading: "Reading your rules…",
  list: "Your rules",
  given: "Given {date}",
  delete: "Delete",
  deleteRule: "Delete the rule {rule}",
  deleteTitle: "Delete the rule “{rule}”?",
  deleteBody: "Plain commands that begin with {rule} are asked about again, from the next prompt on. A prompt already allowed stays allowed.",
  keep: "Keep it",
  deleted: "Deleted the rule “{rule}”.",
};
