import * as vscode from "vscode";
import { CommandDeps as CommandDeps } from "../types/CommandDeps";

const DEFAULT_STACKS_REF = "main";

export function registerSwitchStacksBranch(deps: CommandDeps) {
  const { logger } = deps;

  return vscode.commands.registerCommand(
    "universalsDevSpaces.switchStacksBranch",
    async () => {
      const currentRef =
        vscode.workspace
          .getConfiguration("universalsDevSpaces")
          .get<string>("stacksRepoRef") ||
        DEFAULT_STACKS_REF ||
        DEFAULT_STACKS_REF;

      const newRef = await vscode.window.showInputBox({
        value: currentRef,
        prompt: "Branch or ref to use when refreshing Stacks",
        placeHolder: currentRef,
      });

      if (!newRef) {
        logger.log("User cancelled Stacks branch switch.");
        return;
      }

      await vscode.workspace
        .getConfiguration("universalsDevSpaces")
        .update("stacksRepoRef", newRef, vscode.ConfigurationTarget.Global);

      logger.log(`Stacks branch updated to '${newRef}'. Triggering refresh...`);

      await vscode.commands.executeCommand("universalsDevSpaces.refreshStacks");
    }
  );
}
