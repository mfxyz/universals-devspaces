import * as vscode from "vscode";
import * as path from "path";
import { getStacksRootFromRepo } from "../utils/stackHelpers";
import { CommandDeps } from "../types/CommandDeps";
import { StackDef } from "../types/StackDef";

export function registerCreateDevSpace(
  context: vscode.ExtensionContext,
  deps: CommandDeps
) {
  const { logger, stackReader, devSpaceCreator, stackRefresher } = deps;

  return vscode.commands.registerCommand(
    "universalsDevSpaces.createDevSpace",
    async () => {
      logger.log("");
      logger.log("Command invoked: universalsDevSpaces.createDevSpace");

      try {
        const config = vscode.workspace.getConfiguration("universalsDevSpaces");
        const configDefaultRoot = (
          config.get<string>("defaultRoot") || ""
        ).trim();

        const stacksRoot = await getStacksRootFromRepo(
          context,
          stackRefresher,
          logger,
          false
        );
        if (!stacksRoot) {
          return;
        }

        const stacks = await stackReader.readStacks(stacksRoot);
        const stacksRepoUrl = (
          config.get<string>("stacksRepoUrl") || ""
        ).trim();
        const stacksRepoRef =
          (config.get<string>("stacksRepoRef") || "main").trim() || "main";
        const stacksRepoPath =
          (config.get<string>("stacksRepoPath") || "stacks").trim() || "stacks";

        for (const stack of stacks) {
          if (stack.path && stacksRepoUrl) {
            const base = stacksRepoUrl.replace(/\.git$/, "");
            const defPathInRepo = [stacksRepoPath, stack.path]
              .filter(Boolean)
              .join("/");
            stack.url = `${base}/blob/${stacksRepoRef}/${defPathInRepo}`;
          }
        }
        if (stacks.length === 0) {
          const msg =
            "No Stack definitions found in the Stacks repository (expected one or more JSON files).";
          logger.log(msg);
          void vscode.window.showErrorMessage(msg);
          return;
        }

        const pickedStack = await vscode.window.showQuickPick(
          stacks.map((s) => ({
            label: s.name,
            description: s.description ?? "",
            stack: s,
          })),
          {
            placeHolder: "Select a Stack to create a Workspace for",
          }
        );

        if (!pickedStack) {
          logger.log("User cancelled Stack selection.");
          return;
        }

        const stack = pickedStack.stack as StackDef;

        const suggestedName =
          stack.defaultFolder && stack.defaultFolder.trim().length > 0
            ? stack.defaultFolder.trim()
            : `${stack.name}-dev`;

        let spaceName = suggestedName;

        if (stack.permitCustomFolder) {
          const userInput = await vscode.window.showInputBox({
            value: suggestedName,
            placeHolder: suggestedName,
            prompt: "Name for this Workspace (folder and workspace name)",
          });

          if (!userInput) {
            logger.log("User cancelled Workspace name input.");
            return;
          }

          spaceName = userInput;
        } else {
          logger.log(
            `Using default workspace folder name from Stack (no prompt): ${spaceName}`
          );
        }

        let rootDir = configDefaultRoot;
        if (!rootDir) {
          const folderPick = await vscode.window.showOpenDialog({
            canSelectFolders: true,
            canSelectFiles: false,
            canSelectMany: false,
            openLabel: "Select root folder for the Workspace",
          });

          if (!folderPick || folderPick.length === 0) {
            logger.log("User cancelled root folder selection.");
            return;
          }
          rootDir = folderPick[0].fsPath;
        }

        logger.log(`Final root dir: ${rootDir}`);
        await devSpaceCreator.createDevSpace(stack, spaceName, rootDir);
      } catch (err: any) {
        const message = err?.message ?? String(err);
        logger.log(`Top-level error: ${message}`);
        void vscode.window.showErrorMessage(
          `DevSpaces error: ${message}. See DevSpaces output.`
        );
        console.error(err);
      }
    }
  );
}
