import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import * as vscode from "vscode";
import { SpacesLogger } from "./SpacesLogger";
import { StackDef } from "../types/StackDef";
import { getRepoFolderName } from "../utils/repoPaths";

export const PENDING_DIALOG_STATE_KEY = "devspacesPendingStackDialog";

export type PendingStackDialogState = {
  workspacePath: string;
  stackName: string;
  repos: string[];
  stackDefUrl?: string;
};

export class WorkspaceBuilder {
  constructor(
    private readonly logger: SpacesLogger,
    private readonly context: vscode.ExtensionContext
  ) {}

  async generateWorkspaceFile(
    spaceRoot: string,
    stack: StackDef,
    spaceName: string
  ) {
    if (stack.repos.length === 0) {
      const msg = `Stack '${stack.name}' has no repos defined.`;
      this.logger.log(`Error: ${msg}`);
      void vscode.window.showErrorMessage(`DevSpaces: ${msg}`);
      return;
    }

    const hostRepo = stack.repos[0];
    const hostFolderName = getRepoFolderName(hostRepo);
    const hostRoot = path.join(spaceRoot, hostFolderName);

    if (!fs.existsSync(hostRoot)) {
      const msg = `Expected workspace-root repo folder not found: ${hostRoot}`;
      this.logger.log(`Error: ${msg}`);
      void vscode.window.showErrorMessage(`DevSpaces: ${msg}`);
      return;
    }

    this.logger.log(
      `Workspace root repo: ${hostRepo.name} (folder: ${hostFolderName})`
    );

    const folders = stack.repos.map((repo, index) => {
      const folderName = getRepoFolderName(repo);
      const repoPath = path.join(spaceRoot, folderName);

      if (index === 0) {
        return { path: "." };
      }

      const relative = path.relative(hostRoot, repoPath).replace(/\\/g, "/");
      this.logger.log(
        `Workspace folder entry: ${repo.name} -> ${relative || "."}`
      );

      return { path: relative || "." };
    });

    const workspace = {
      folders,
      settings: {},
    };

    const workspacePath = path.join(hostRoot, `${spaceName}.code-workspace`);
    const exists = fs.existsSync(workspacePath);

    if (exists) {
      const choice = await vscode.window.showInformationMessage(
        `Workspace file already exists (${workspacePath}). What would you like to do?`,
        { modal: false },
        { title: "Overwrite" },
        { title: "Keep existing" }
      );

      if (!choice || choice.title === "Keep existing") {
        this.logger.log(
          `Workspace file kept (existing): ${workspacePath}; skipping regeneration.`
        );
        await this.promptToOpenWorkspace(workspacePath, stack);
        return;
      }

      this.logger.log(`Overwriting existing workspace file: ${workspacePath}`);
    }

    await fsp.writeFile(
      workspacePath,
      JSON.stringify(workspace, null, 2),
      "utf8"
    );

    this.logger.log(`Workspace file written: ${workspacePath}`);
    await this.promptToOpenWorkspace(workspacePath, stack);
  }

  private async promptToOpenWorkspace(workspacePath: string, stack: StackDef) {
    const uri = vscode.Uri.file(workspacePath);
    const choice = await vscode.window.showInformationMessage(
      `Open the Workspace for Stack '${stack.name}'?`,
      { modal: false },
      { title: "Open in New Window" },
      { title: "Open in Current Window" }
    );

    if (!choice) {
      this.logger.log("User chose not to open the workspace automatically.");
      await this.context.globalState.update(
        PENDING_DIALOG_STATE_KEY,
        undefined
      );
      return;
    }

    await this.context.globalState.update(PENDING_DIALOG_STATE_KEY, {
      workspacePath,
      stackName: stack.name,
      repos: stack.repos.map((r) => r.name).filter(Boolean),
      stackDefUrl: stack.url,
    } satisfies PendingStackDialogState);

    await this.context.globalState.update("devspacesFocusExplorerOnOpen", true);

    const forceNewWindow = choice.title === "Open in New Window";
    this.logger.log(
      `Opening Workspace (${
        forceNewWindow ? "new window" : "current window"
      })...`
    );
    await vscode.commands.executeCommand(
      "vscode.openFolder",
      uri,
      forceNewWindow
    );
  }
}
