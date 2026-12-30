// version.json (Spanwire/spanwire#694) at build time: from SPANWIRE_WEB_COMMIT and SPANWIRE_WEB_COMMITTED_AT where given (the web image,
// whose build sees no .git), else from the checkout's last commit (npm run build:native).
/// <reference types="node" />
import { execFileSync } from "node:child_process";
import type { Plugin } from "vite";
import type { Version } from "../client/version";

/** The last commit of the checkout at `cwd`, as "<id> <date>"; empty without git or a repository. */
function lastCommit(cwd: string): string {
  try {
    return execFileSync("git", ["log", "-1", "--format=%H %cI"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

/** The version of the build of `cwd`, or null where neither the environment nor git says. */
export function buildVersion(cwd: string, env: Record<string, string | undefined> = process.env): Version | null {
  const [commit, committedAt] = env.SPANWIRE_WEB_COMMIT ? [env.SPANWIRE_WEB_COMMIT, env.SPANWIRE_WEB_COMMITTED_AT] : lastCommit(cwd).split(" ");
  return commit && committedAt ? { commit, committedAt } : null;
}

/** Writes version.json beside the built files and gives the pages the same as SPANWIRE_BUILD_VERSION. */
export function webVersion(version: Version | null): Plugin {
  return {
    name: "spanwire:web-version",
    config: () => ({ define: { SPANWIRE_BUILD_VERSION: JSON.stringify(version) } }),
    generateBundle() {
      if (version) {
        this.emitFile({ type: "asset", fileName: "version.json", source: `${JSON.stringify(version)}\n` });
      }
    },
  };
}
