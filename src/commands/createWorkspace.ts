import * as vscode from "vscode";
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

        const spaceName = await vscode.window.showInputBox({
          value: suggestedName,
          placeHolder: suggestedName,
          prompt: "Name for this Workspace (folder and workspace name)",
        });

        if (!spaceName) {
          logger.log("User cancelled Workspace name input.");
          return;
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
