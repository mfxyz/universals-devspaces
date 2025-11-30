import * as vscode from "vscode";
import { getStacksRootFromRepo } from "../utils/stackHelpers";
import { CommandDeps } from "../types/CommandDeps";

export function registerRefreshStacks(
  context: vscode.ExtensionContext,
  deps: CommandDeps
) {
  const { logger, stackRefresher } = deps;

  return vscode.commands.registerCommand(
    "universalsDevSpaces.refreshStacks",
    async () => {
      logger.log("");
      logger.log("Command invoked: universalsDevSpaces.refreshStacks");

      try {
        const stacksRoot = await getStacksRootFromRepo(
          context,
          stackRefresher,
          logger,
          true
        );
        if (!stacksRoot) {
          return;
        }

        void vscode.window.showInformationMessage(
          "DevSpaces: Stacks refreshed from repo"
        );
      } catch (err: any) {
        const message = err?.message ?? String(err);
        logger.log(`Refresh stacks error: ${message}`);
        void vscode.window.showErrorMessage(
          `DevSpaces refresh error: ${message}. See DevSpaces output.`
        );
        console.error(err);
      }
    }
  );
}
