import * as vscode from "vscode";
import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import { spawn } from "child_process";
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
    await this.installExtensions(stack, spaceRoot);
    await this.generateWorkspaceFile(spaceRoot, stack, spaceName);
  }

  private async cloneRepos(repos: StackRepo[], spaceRoot: string) {
    for (const repo of repos) {
      const folderName = getRepoFolderName(repo);
      const target = path.join(spaceRoot, folderName);

      if (fs.existsSync(target)) {
        this.logger.log(`Skipping ${repo.name}, already exists at ${target}`);
        await this.gitCloner.configureAdditionalRemotes(repo, target);
        await this.runSetupCommands(repo, target);
        continue;
      }

      const targetParent = path.dirname(target);
      if (!fs.existsSync(targetParent)) {
        await fsp.mkdir(targetParent, { recursive: true });
      }

      this.logger.log(`Preparing to clone: ${repo.name} -> ${folderName}`);
      try {
        await this.gitCloner.runClone(repo, target, spaceRoot);
        await this.runSetupCommands(repo, target);
      } catch (err: any) {
        this.logger.log(`Error cloning ${repo.name}: ${err?.message ?? err}`);
        vscode.window.showErrorMessage(
          `DevSpaces: Failed to clone ${repo.name}. See DevSpaces output.`
        );
        // carry on to next repo; change to "return" if you want hard fail
      }
    }
  }

  private async runSetupCommands(repo: StackRepo, repoRoot: string) {
    const setupItems = this.getSetupItems(repo);
    if (setupItems.length === 0) {
      return;
    }

    if (!fs.existsSync(repoRoot)) {
      this.logger.log(
        `Skipping setup for ${repo.name}: folder not found at ${repoRoot}`
      );
      return;
    }

    const description = setupItems
      .map((s) => `${s.kind === "task" ? "task" : "cmd"}: ${s.value}`)
      .join(", ");

    const setupMode = this.getSetupMode(repo);
    if (setupMode === "none") {
      this.logger.log(`Setup disabled for ${repo.name}.`);
      return;
    }

    if (setupMode === "prompt") {
      const choice = await vscode.window.showInformationMessage(
        `Run setup for ${repo.name}? (${description})`,
        { modal: false },
        { title: "Run setup" },
        { title: "Skip" }
      );

      if (!choice || choice.title === "Skip") {
        this.logger.log(`Setup skipped for ${repo.name}.`);
        return;
      }
    } else {
      this.logger.log(
        `Auto-running setup for ${repo.name} without prompt: ${description}`
      );
    }

    for (const item of setupItems) {
      try {
        if (item.kind === "task") {
          await this.runSetupTask(item.value, repoRoot, repo.name);
        } else {
          await this.runShellCommand(item.value, repoRoot, repo.name);
        }
      } catch (err: any) {
        this.logger.log(
          `Setup ${item.kind} failed for ${repo.name}: ${err?.message ?? err}`
        );
      }
    }
  }

  private getSetupItems(
    repo: StackRepo
  ): { kind: "task" | "command"; value: string }[] {
    const items: { kind: "task" | "command"; value: string }[] = [];

    const task = repo.setupTask?.trim();
    if (task) {
      items.push({ kind: "task", value: task });
    }

    const commands = Array.isArray(repo.setupCommand)
      ? repo.setupCommand
      : repo.setupCommand
      ? [repo.setupCommand]
      : [];
    commands
      .map((c) => c.trim())
      .filter((c) => c.length > 0)
      .forEach((c) => items.push({ kind: "command", value: c }));

    return items;
  }

  private getSetupMode(repo: StackRepo): "auto" | "prompt" | "none" {
    const mode = repo.setupMode;
    if (mode === "auto" || mode === "prompt" || mode === "none") {
      return mode;
    }

    // Backward compatibility: promptForSetup=false => auto, otherwise prompt
    if (repo.promptForSetup === false) {
      return "auto";
    }
    return "prompt";
  }

  private async runSetupTask(
    taskLabel: string,
    repoRoot: string,
    repoName: string
  ) {
    const tasksFile = path.join(repoRoot, ".vscode", "tasks.json");
    if (!fs.existsSync(tasksFile)) {
      this.logger.log(
        `Skipping setup task '${taskLabel}' for ${repoName}: no .vscode/tasks.json at ${tasksFile}`
      );
      return;
    }

    let tasksConfig: any;
    try {
      const content = await fsp.readFile(tasksFile, "utf8");
      tasksConfig = JSON.parse(content);
    } catch (err: any) {
      this.logger.log(
        `Failed to read tasks.json for ${repoName}: ${err?.message ?? err}`
      );
      return;
    }

    const taskDef = (tasksConfig.tasks as any[])?.find(
      (t) => t && t.label === taskLabel
    );
    if (!taskDef) {
      this.logger.log(
        `Task '${taskLabel}' not found in tasks.json for ${repoName}`
      );
      return;
    }

    if (taskDef.type !== "shell") {
      this.logger.log(
        `Task '${taskLabel}' for ${repoName} is not a shell task; skipping`
      );
      return;
    }

    const args = Array.isArray(taskDef.args) ? taskDef.args : [];
    const commandParts = [taskDef.command, ...args].filter(
      (p) => typeof p === "string" && p.trim().length > 0
    );
    if (commandParts.length === 0) {
      this.logger.log(
        `Task '${taskLabel}' for ${repoName} has no command; skipping`
      );
      return;
    }

    const taskCwd =
      taskDef.options?.cwd && typeof taskDef.options.cwd === "string"
        ? path.resolve(repoRoot, taskDef.options.cwd)
        : repoRoot;

    const shellCommand = commandParts.join(" ");
    const vscodeTask = new vscode.Task(
      { type: "shell", taskLabel },
      vscode.TaskScope.Workspace,
      taskLabel,
      "DevSpaces",
      new vscode.ShellExecution(shellCommand, {
        cwd: taskCwd,
        env: taskDef.options?.env,
      })
    );

    this.logger.log(
      `Running setup task for ${repoName}: ${taskLabel} (${shellCommand})`
    );

    await this.executeVscodeTask(vscodeTask, repoName, taskLabel);
  }

  private executeVscodeTask(
    task: vscode.Task,
    repoName: string,
    label: string
  ) {
    return new Promise<void>((resolve, reject) => {
      const disposable = vscode.tasks.onDidEndTaskProcess((event) => {
        if (event.execution.task.name !== task.name) {
          return;
        }
        disposable.dispose();
        if (event.exitCode === 0) {
          this.logger.log(`Setup task completed for ${repoName}: ${label}`);
          resolve();
        } else {
          reject(
            new Error(
              `setup task '${label}' exited with code ${event.exitCode}`
            )
          );
        }
      });

      vscode.tasks.executeTask(task).then(
        () => undefined,
        (err) => {
          disposable.dispose();
          reject(err);
        }
      );
    });
  }

  private runShellCommand(
    command: string,
    cwd: string,
    repoName: string
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger.log(`Running setup command for ${repoName}: ${command}`);
      const child = spawn(command, {
        cwd,
        shell: true,
      });

      child.stdout?.on("data", (data) =>
        this.logger.log(data.toString().trimEnd())
      );
      child.stderr?.on("data", (data) =>
        this.logger.log(data.toString().trimEnd())
      );

      child.on("exit", (code) => {
        if (code === 0) {
          this.logger.log(
            `Setup command completed for ${repoName}: ${command}`
          );
          resolve();
        } else {
          reject(new Error(`setup command exited with code ${code}`));
        }
      });

      child.on("error", (err) => {
        reject(err);
      });
    });
  }

  private async installExtensions(stack: StackDef, spaceRoot: string) {
    const ids = new Set(
      stack.extensions?.map((id) => id.trim()).filter((id) => id.length > 0) ??
        []
    );

    // also load from host repo .vscode/extensions.json if present
    const hostRepo = stack.repos[0];
    if (hostRepo) {
      const hostFolder = getRepoFolderName(hostRepo);
      const hostRoot = path.join(spaceRoot, hostFolder);
      const extensionsFile = path.join(hostRoot, ".vscode", "extensions.json");
      if (fs.existsSync(extensionsFile)) {
        try {
          const raw = await fsp.readFile(extensionsFile, "utf8");
          const parsed = JSON.parse(raw) as {
            recommendations?: string[];
            unwantedRecommendations?: string[];
          };
          parsed.recommendations
            ?.map((id) => id.trim())
            .filter((id) => id.length > 0)
            .forEach((id) => ids.add(id));
        } catch (err: any) {
          this.logger.log(
            `Failed to read extensions.json from host repo: ${
              err?.message ?? err
            }`
          );
        }
      }
    }

    if (ids.size === 0) {
      return;
    }

    const mode = this.getExtensionsMode(stack);
    if (mode === "none") {
      this.logger.log("Extension install skipped (mode=none).");
      return;
    }

    const missing = Array.from(ids).filter(
      (id) => !vscode.extensions.getExtension(id)
    );
    if (missing.length === 0) {
      this.logger.log("All stack extensions already installed.");
      return;
    }

    if (mode === "prompt") {
      const choice = await vscode.window.showInformationMessage(
        `Install recommended extensions for this dev space? (${missing.join(
          ", "
        )})`,
        { modal: false },
        { title: "Install" },
        { title: "Skip" }
      );

      if (!choice || choice.title === "Skip") {
        this.logger.log("Extension install skipped by user.");
        return;
      }
    } else {
      this.logger.log(
        `Auto-installing stack extensions: ${missing.join(", ")}`
      );
    }

    for (const ext of missing) {
      try {
        await vscode.commands.executeCommand(
          "workbench.extensions.installExtension",
          ext
        );
        this.logger.log(`Installed extension: ${ext}`);
      } catch (err: any) {
        this.logger.log(
          `Failed to install extension ${ext}: ${err?.message ?? err}`
        );
      }
    }
  }

  private getExtensionsMode(stack: StackDef): "auto" | "prompt" | "none" {
    const mode = stack.extensionsMode;
    if (mode === "auto" || mode === "prompt" || mode === "none") {
      return mode;
    }
    return "prompt";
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
      `Open the DevSpace for Stack '${stack.name}'?`,
      { modal: false },
      { title: "Open in Current Window" },
      { title: "Open in New Window" }
    );

    if (!choice) {
      this.logger.log("User chose not to open the workspace automatically.");
      return;
    }

    // Request explorer focus on next activation (new or reloaded window)
    await this.context.globalState.update("devspacesFocusExplorerOnOpen", true);

    const forceNewWindow = choice.title === "Open in New Window";
    this.logger.log(
      `Opening workspace (${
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
