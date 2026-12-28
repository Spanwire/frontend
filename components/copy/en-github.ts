// The Account page's GitHub card in English (#94).

/** The English copy of the GitHub card. */
export const EN_GITHUB = {
  title: "GitHub",
  intro: "Connect your GitHub account, so that issues from the repositories you choose become tasks.",
  visibility: "An issue's title and text reach everybody in the chosen workspaces.",
  appTitle: "GitHub App of this installation",
  isSetUp: "The GitHub App is set up.",
  notSetUp: "The GitHub App is not set up yet.",
  setUpUnknown: "The plugin can't say whether the GitHub App is set up. Try again later.",
  state: {
    down: "The GitHub plugin doesn't answer.",
    too_old: "The GitHub plugin is too old for this hub. Update the plugin.",
    too_new: "The GitHub plugin is too new for this hub. Update the hub.",
  },
  organization: "Organization on GitHub (optional)",
  organizationHint: "Leave it empty to make the App under your own GitHub account.",
  setUp: "Set up the GitHub App",
  workspaces: "Workspaces",
  noWorkspaces: "You need a workspace before you can connect.",
  connect: "Connect GitHub",
  reconnect: "Connect again",
  connected: "Connected. Chosen repositories: {n}",
  reading: "Reading your repositories from GitHub…",
  retry: "Try again",
  repositories: "Repositories",
  noRepositories: "The GitHub App reaches none of your repositories yet.",
  more: "Give the App more repositories on GitHub (opens a new tab)",
  save: "Save choice",
  saved: "Saved.",
  disconnect: "Disconnect",
  disconnectTitle: "Disconnect GitHub?",
  disconnectText: "Waiting tasks from your issues are cancelled and your GitHub sign-in is deleted. A running task goes on without GitHub.",
  keep: "Stay connected",
  disconnected: "GitHub is disconnected.",
  returned: {
    setup: {
      done: "The GitHub App is set up.",
      failed: "Setting up the GitHub App didn't work. Try again.",
      refused: "The set-up was not accepted: it is too old or was started elsewhere. Start it again here.",
    },
    connect: {
      done: "GitHub is connected. Now choose your repositories.",
      failed: "Connecting GitHub didn't work. Try again.",
      refused: "The connection was not accepted: it is too old or was started elsewhere. Start it again here.",
    },
  },
};
