import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import * as vscode from "vscode";
import { SpacesLogger } from "./SpacesLogger";
import { GitCloner } from "./GitCloner";
import { SetupRunner } from "./SetupRunner";
import { StackRepo } from "../types/StackRepo";
import { getRepoFolderName } from "../utils/repoPaths";

export class RepoManager {
  constructor(
    private readonly logger: SpacesLogger,
    private readonly gitCloner: GitCloner,
    private readonly setupRunner: SetupRunner
  ) {}

  async cloneRepos(repos: StackRepo[], spaceRoot: string) {
    for (const repo of repos) {
      const folderName = getRepoFolderName(repo);
      const target = path.join(spaceRoot, folderName);
      this.logRepoSummary(repo, folderName);

      if (fs.existsSync(target)) {
        this.logger.log(`Skipping ${repo.name}, already exists at ${target}`);
        await this.gitCloner.configureAdditionalRemotes(repo, target);
        await this.setupRunner.runSetupCommands(repo, target);
        continue;
      }

      const targetParent = path.dirname(target);
      if (!fs.existsSync(targetParent)) {
        await fsp.mkdir(targetParent, { recursive: true });
      }

      this.logger.log(`Preparing to clone: ${repo.name} -> ${folderName}`);
      try {
        await this.gitCloner.runClone(repo, target, spaceRoot);
        await this.setupRunner.runSetupCommands(repo, target);
      } catch (err: any) {
        this.logger.log(`Error cloning ${repo.name}: ${err?.message ?? err}`);
        void vscode.window.showErrorMessage(
          `DevSpaces: Failed to clone ${repo.name}. See DevSpaces output.`
        );
      }
    }
  }

  private logRepoSummary(repo: StackRepo, folderName: string) {
    const remotes =
      repo.remotes?.map((r) => r.name || r.url).filter(Boolean) ?? [];
    const setupTask = repo.setupTask ? `task:${repo.setupTask}` : null;
    const setupCommands = Array.isArray(repo.setupCommand)
      ? repo.setupCommand
      : repo.setupCommand
      ? [repo.setupCommand]
      : [];
    const setupMode = repo.setupMode ?? (repo.promptForSetup === false ? "auto" : "prompt");

    const setupBits = [
      setupTask,
      ...setupCommands.map((c) => `cmd:${c}`),
      `mode:${setupMode}`,
    ].filter(Boolean);

    const summaryParts = [
      `folder=${folderName}`,
      remotes.length ? `remotes=${remotes.join("|")}` : null,
      setupBits.length ? `setup=${setupBits.join(",")}` : null,
    ].filter(Boolean);

    this.logger.log(`Repo config: ${repo.name} (${summaryParts.join(" ")})`);
  }
}
