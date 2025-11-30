import * as fs from "fs";
import * as path from "path";
import { SpacesLogger } from "./SpacesLogger";
import { StackRepo } from "../types/StackRepo";
import { GitRunner } from "./GitRunner";

export class GitCloner {
  constructor(
    private readonly logger: SpacesLogger,
    private readonly gitRunner: GitRunner
  ) {}

  async runClone(repo: StackRepo, targetDir: string, cwd: string) {
    await this.cloneRepository(repo, targetDir, cwd);
    await this.configureAdditionalRemotes(repo, targetDir);
  }

  private cloneRepository(
    repo: StackRepo,
    targetDir: string,
    cwd: string
  ): Promise<void> {
    return this.gitRunner.run(
      ["clone", repo.url, targetDir],
      cwd,
      `clone ${repo.name}`
    );
  }

  async configureAdditionalRemotes(repo: StackRepo, targetDir: string) {
    const remotes = repo.remotes?.filter(
      (remote) => remote.name?.trim() && remote.url?.trim()
    );

    if (!remotes || remotes.length === 0) {
      return;
    }

    const repoRoot = path.resolve(targetDir);
    const gitDir = path.join(repoRoot, ".git");
    if (!fs.existsSync(gitDir)) {
      this.logger.log(
        `Skipping additional remotes for ${repo.name}: not a git repo at ${repoRoot}`
      );
      return;
    }

    for (const remote of remotes) {
      try {
        await this.gitRunner.run(
          ["remote", "add", remote.name, remote.url],
          repoRoot,
          `remote add ${repo.name}`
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
}
