import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import { spawn } from "child_process";
import { SpacesLogger } from "./SpacesLogger";
import { StackRefreshOpts as RefreshOpts } from "../types/RefreshOpts";

const DEFAULT_STACKS_PATH_IN_REPO = "stacks";

export class StackRefresher {
  constructor(private readonly logger: SpacesLogger) {}

  async refreshStacks(options: RefreshOpts): Promise<void> {
    const stacksPath = this.normalizeStacksPath(options.stacksPathInRepo);
    const mode = options.mode ?? "full";
    const ref = options.ref?.trim() || "main";
    const normalized: RefreshOpts = { ...options, ref };

    if (mode === "sparse") {
      await this.refreshViaSparse(normalized, stacksPath);
      return;
    }

    await this.refreshViaFull(normalized, stacksPath);
  }

  private async refreshViaFull(options: RefreshOpts, stacksPath: string) {
    const { repoUrl, ref, cacheDir, targetStacksPath } = options;
    const parentDir = path.dirname(cacheDir);

    await fsp.rm(cacheDir, { recursive: true, force: true });
    await fsp.mkdir(parentDir, { recursive: true });

    this.logger.log(
      `Cloning full repo from ${repoUrl} @ ${ref || "default branch"} into ${cacheDir}`
    );

    const cloneArgs = ["clone", "--depth=1"];
    if (ref) {
      cloneArgs.push("--branch", ref, "--single-branch");
    }
    cloneArgs.push(repoUrl, cacheDir);

    await this.runGit(cloneArgs, parentDir);

    const sourceStacks = path.join(cacheDir, stacksPath);
    if (!fs.existsSync(sourceStacks)) {
      throw new Error(
        `Stacks folder not found at ${sourceStacks}. Update universalsDevSpaces.stacksRepoPath to the correct path within the repo.`
      );
    }

    await this.copyStacks(sourceStacks, targetStacksPath);
    this.logger.log("Stacks refresh complete via full clone.");
  }

  private async refreshViaSparse(options: RefreshOpts, stacksPath: string) {
    const { repoUrl, ref, cacheDir, targetStacksPath } = options;
    const parentDir = path.dirname(cacheDir);

    await fsp.rm(cacheDir, { recursive: true, force: true });
    await fsp.mkdir(parentDir, { recursive: true });

    this.logger.log(
      `Cloning with partial clone + sparse checkout to ${cacheDir} (ref=${ref}, path=${stacksPath})`
    );

    await this.runGit(
      [
        "clone",
        "--filter=blob:none",
        "--no-checkout",
        "--depth=1",
        "--origin",
        "origin",
        repoUrl,
        cacheDir,
      ],
      parentDir
    );

    await this.ensureSparseCheckout(cacheDir, stacksPath);
    await this.fetchAndCheckout(cacheDir, ref);
    await this.reapplySparse(cacheDir);

    const sourceStacks = path.join(cacheDir, stacksPath);
    if (!fs.existsSync(sourceStacks)) {
      throw new Error(
        `Sparse checkout did not produce a stacks folder at ${sourceStacks}. Update universalsDevSpaces.stacksRepoPath to the correct path within the repo.`
      );
    }

    await this.copyStacks(sourceStacks, targetStacksPath);
    this.logger.log("Stacks refresh complete via sparse checkout.");
  }

  private normalizeStacksPath(stacksPathInRepo?: string): string {
    const trimmed =
      stacksPathInRepo?.trim().replace(/^[/\\]+/, "").replace(/[/\\]+$/, "") ??
      "";
    return trimmed || DEFAULT_STACKS_PATH_IN_REPO;
  }

  private async copyStacks(sourceStacks: string, targetStacksPath: string) {
    this.logger.log(
      `Syncing stacks from ${sourceStacks} -> ${targetStacksPath}`
    );
    await fsp.rm(targetStacksPath, { recursive: true, force: true });
    await fsp.mkdir(targetStacksPath, { recursive: true });
    await fsp.cp(sourceStacks, targetStacksPath, { recursive: true });
  }

  private async ensureSparseCheckout(repoRoot: string, stacksPath: string) {
    await this.runGit(["config", "core.sparseCheckout", "true"], repoRoot);
    await this.runGit(["sparse-checkout", "init", "--cone"], repoRoot);
    await this.runGit(["sparse-checkout", "set", stacksPath], repoRoot);
  }

  private async fetchAndCheckout(repoRoot: string, ref: string) {
    this.logger.log(`Fetching ${ref} from origin with depth=1`);
    await this.runGit(
      ["fetch", "--filter=blob:none", "--depth=1", "origin", ref],
      repoRoot
    );
    await this.runGit(["checkout", "-B", ref, `origin/${ref}`], repoRoot);
  }

  private async reapplySparse(repoRoot: string) {
    // Reapply patterns to ensure only the sparse paths exist in working tree.
    await this.runGit(["sparse-checkout", "reapply"], repoRoot);
  }

  private runGit(args: string[], cwd: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger.log(`git ${args.join(" ")}`);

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
          resolve();
        } else {
          reject(new Error(`git ${args.join(" ")} failed with exit ${code}`));
        }
      });

      child.on("error", (err) => reject(err));
    });
  }
}
