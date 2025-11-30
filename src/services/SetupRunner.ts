import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import * as vscode from "vscode";
import { SpacesLogger } from "./SpacesLogger";
import { StackRepo } from "../types/StackRepo";
import { runShellCommand } from "../utils/shellExec";
import { runVscodeTask } from "../utils/vscodeTasks";

export type SetupItem = { kind: "task" | "command"; value: string };

export class SetupRunner {
  constructor(private readonly logger: SpacesLogger) {}

  async runSetupCommands(repo: StackRepo, repoRoot: string) {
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
          await runShellCommand(item.value, repoRoot, repo.name, this.logger);
        }
      } catch (err: any) {
        this.logger.log(
          `Setup ${item.kind} failed for ${repo.name}: ${err?.message ?? err}`
        );
      }
    }
  }

  private getSetupItems(repo: StackRepo): SetupItem[] {
    const items: SetupItem[] = [];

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

    this.logger.log(
      `Running setup task for ${repoName}: ${taskLabel} (${shellCommand})`
    );

    const task = new vscode.Task(
      { type: "shell", taskLabel },
      vscode.TaskScope.Workspace,
      taskLabel,
      "DevSpaces",
      new vscode.ShellExecution(shellCommand, {
        cwd: taskCwd,
        env: taskDef.options?.env,
      })
    );

    await runVscodeTask(task, repoName, taskLabel, this.logger);
  }
}
