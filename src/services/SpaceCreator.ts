import * as vscode from "vscode";
import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import { SpacesLogger } from "./SpacesLogger";
import { GitCloner } from "./GitCloner";
import { StackRepo } from "../types/StackRepo";
import { StackDef } from "../types/StackDef";

const getRepoFolderName = (repo: StackRepo): string =>
  repo.folder?.trim() || repo.defaultFolder?.trim() || repo.name;

export class SpaceCreator {
  constructor(
    private readonly logger: SpacesLogger,
    private readonly gitCloner: GitCloner,
    private readonly context: vscode.ExtensionContext
  ) {}

  async createDevSpace(stack: StackDef, spaceName: string, root: string) {
    this.logger.log("");
    this.logger.log("==========================================");
    this.logger.log(`Creating Dev Space: ${spaceName}`);
    this.logger.log(`Root:  ${root}`);
    this.logger.log(`Stack: ${stack.name}`);
    this.logger.log("==========================================");

    const spaceRoot = path.join(root, spaceName);
    await fsp.mkdir(spaceRoot, { recursive: true });
    this.logger.log(`Created dev space folder: ${spaceRoot}`);

    // clone in array order: first repo will be workspace root
    await this.cloneRepos(stack.repos, spaceRoot);
    await this.ensureFolders(spaceRoot, stack, spaceName);
    await this.generateWorkspaceFile(spaceRoot, stack, spaceName);
  }

  private async cloneRepos(repos: StackRepo[], spaceRoot: string) {
    for (const repo of repos) {
      const folderName = getRepoFolderName(repo);
      const target = path.join(spaceRoot, folderName);

      if (fs.existsSync(target)) {
        this.logger.log(`Skipping ${repo.name}, already exists at ${target}`);
        await this.gitCloner.configureAdditionalRemotes(repo, target);
        continue;
      }

      const targetParent = path.dirname(target);
      if (!fs.existsSync(targetParent)) {
        await fsp.mkdir(targetParent, { recursive: true });
      }

      this.logger.log(`Preparing to clone: ${repo.name} -> ${folderName}`);
      try {
        await this.gitCloner.runClone(repo, target, spaceRoot);
      } catch (err: any) {
        this.logger.log(`Error cloning ${repo.name}: ${err?.message ?? err}`);
        vscode.window.showErrorMessage(
          `DevSpaces: Failed to clone ${repo.name}. See DevSpaces output.`
        );
        // carry on to next repo; change to "return" if you want hard fail
      }
    }
  }

  private async ensureFolders(
    spaceRoot: string,
    stack: StackDef,
    spaceName: string
  ) {
    const foldersToCreate =
      stack.folders?.filter((folder) => folder && folder.trim().length > 0) ??
      [];

    if (foldersToCreate.length === 0) {
      this.logger.log("No stack folders configured; skipping folder creation.");
      return;
    }

    for (const folderName of foldersToCreate) {
      const target = path.join(spaceRoot, folderName);
      if (!fs.existsSync(target)) {
        await fsp.mkdir(target, { recursive: true });
        this.logger.log(`Created folder: ${target}`);
      }
    }

    if (stack.platform === "dotnet") {
      const buildFolderName = foldersToCreate.find(
        (folder) => folder.toLowerCase() === "build"
      );
      if (!buildFolderName) {
        this.logger.log(
          "Stack platform is dotnet but no 'build' folder configured; skipping build script scaffold."
        );
        return;
      }

      const buildRoot = path.join(spaceRoot, buildFolderName);
      const buildScript = path.join(buildRoot, "build-dotnet.ps1");
      if (fs.existsSync(buildScript)) {
        return;
      }

      await fsp.writeFile(
        buildScript,
        `# Dotnet build script for ${spaceName}\n# TODO: customize\n`,
        "utf8"
      );
      this.logger.log(
        `Created placeholder dotnet build script: ${buildScript}`
      );
    }
  }

  private async generateWorkspaceFile(
    spaceRoot: string,
    stack: StackDef,
    spaceName: string
  ) {
    if (stack.repos.length === 0) {
      const msg = `Stack '${stack.name}' has no repos defined.`;
      this.logger.log(`Error: ${msg}`);
      vscode.window.showErrorMessage(`DevSpaces: ${msg}`);
      return;
    }

    // first repo in the stack is treated as the workspace root
    const hostRepo = stack.repos[0];
    const hostFolderName = getRepoFolderName(hostRepo);
    const hostRoot = path.join(spaceRoot, hostFolderName);

    if (!fs.existsSync(hostRoot)) {
      const msg = `Expected workspace-root repo folder not found: ${hostRoot}`;
      this.logger.log(`Error: ${msg}`);
      vscode.window.showErrorMessage(`DevSpaces: ${msg}`);
      return;
    }

    this.logger.log(
      `Workspace root repo: ${hostRepo.name} (folder: ${hostFolderName})`
    );

    // Build the folders list relative to the host repo
    const folders = stack.repos.map((repo, index) => {
      const folderName = getRepoFolderName(repo);
      const repoPath = path.join(spaceRoot, folderName);

      if (index === 0) {
        // workspace root itself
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
    await fsp.writeFile(
      workspacePath,
      JSON.stringify(workspace, null, 2),
      "utf8"
    );

    this.logger.log(`Workspace file written: ${workspacePath}`);

    const uri = vscode.Uri.file(workspacePath);
    const choice = await vscode.window.showInformationMessage(
      "Open the new dev space workspace?",
      { modal: false },
      { title: "Open in Current Window" },
      { title: "Open in New Window" }
    );

    if (!choice) {
      this.logger.log("User chose not to open the workspace automatically.");
      return;
    }

    // Request explorer focus on next activation (new or reloaded window)
    await this.context.globalState.update(
      "devspacesFocusExplorerOnOpen",
      true
    );

    const forceNewWindow = choice.title === "Open in New Window";
    this.logger.log(
      `Opening workspace (${forceNewWindow ? "new window" : "current window"})...`
    );
    await vscode.commands.executeCommand(
      "vscode.openFolder",
      uri,
      forceNewWindow
    );
  }
}
