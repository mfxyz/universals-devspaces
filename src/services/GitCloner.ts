import { spawn } from "child_process";
import { SpacesLogger } from "./SpacesLogger";
import { StackRepo } from "../types/StackRepo";

export class GitCloner {
  constructor(private readonly logger: SpacesLogger) {}

  async runClone(repo: StackRepo, targetDir: string, cwd: string) {
    await this.cloneRepository(repo, targetDir, cwd);
    await this.configureAdditionalRemotes(repo, targetDir);
  }

  private cloneRepository(
    repo: StackRepo,
    targetDir: string,
    cwd: string
  ): Promise<void> {
    return this.runGitCommand(
      ["clone", repo.url, targetDir],
      cwd,
      `git clone ${repo.url} ${targetDir}`,
      repo.name
    );
  }

  private async configureAdditionalRemotes(
    repo: StackRepo,
    targetDir: string
  ) {
    const remotes = repo.remotes?.filter(
      (remote) => remote.name?.trim() && remote.url?.trim()
    );

    if (!remotes || remotes.length === 0) {
      return;
    }

    for (const remote of remotes) {
      try {
        await this.runGitCommand(
          ["remote", "add", remote.name, remote.url],
          targetDir,
          `git remote add ${remote.name} ${remote.url}`,
          repo.name
        );
      } catch (err: any) {
        this.logger.log(
          `Failed to add remote '${remote.name}' for ${repo.name}: ${
            err?.message ?? err
          }`
        );
      }
    }
  }

  private runGitCommand(
    args: string[],
    cwd: string,
    commandLog: string,
    repoName: string
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger.log(`Running: ${commandLog}`);

      const child = spawn("git", args, {
        cwd,
        shell: process.platform === "win32",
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
            `${args[0]} completed for ${repoName}: git ${args.join(" ")}`
          );
          resolve();
        } else {
          this.logger.log(`git ${args[0]} failed for ${repoName} (exit ${code})`);
          reject(new Error(`git ${args[0]} failed: exit ${code}`));
        }
      });

      child.on("error", (err) => {
        this.logger.log(`git ${args[0]} error for ${repoName}: ${err}`);
        reject(err);
      });
    });
  }
}
