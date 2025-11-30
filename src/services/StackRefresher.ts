import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import { spawn } from "child_process";
import { SpacesLogger } from "./SpacesLogger";
import { StackRefreshOpts as RefreshOpts } from "../types/RefreshOpts";

export class StackRefresher {
  constructor(private readonly logger: SpacesLogger) {}

  async refreshStacks(options: RefreshOpts): Promise<void> {
    const mode = options.mode ?? "sparse";
    if (mode === "archive") {
      try {
        await this.refreshViaArchive(options);
        return;
      } catch (err: any) {
        const msg = String(err);
        const uploadArchiveMissing = msg.includes("git-upload-archive");
        this.logger.log(
          `Archive-based refresh failed, falling back to sparse checkout. Error: ${msg}${
            uploadArchiveMissing
              ? " (Server likely does not support git-upload-archive)"
              : ""
          }`
        );
      }
    }

    await this.refreshViaSparse(options);
  }

  private async refreshViaArchive(options: RefreshOpts) {
    const { repoUrl, ref, cacheDir, targetStacksPath } = options;
    const extractRoot = path.join(cacheDir, "archive-extract");

    this.logger.log(
      `Attempting archive-based fetch of 'stacks' from ${repoUrl} @ ${ref}`
    );

    await fsp.rm(extractRoot, { recursive: true, force: true });
    await fsp.mkdir(extractRoot, { recursive: true });

    await this.runArchive(repoUrl, ref, extractRoot);

    const sourceStacks = path.join(extractRoot, "stacks");
    if (!fs.existsSync(sourceStacks)) {
      throw new Error(
        `Archive did not contain a 'stacks' folder (looked in ${sourceStacks})`
      );
    }

    await this.copyStacks(sourceStacks, targetStacksPath);
    this.logger.log("Stacks refresh complete via archive.");
  }

  private async refreshViaSparse(options: RefreshOpts) {
    const { repoUrl, ref, cacheDir, targetStacksPath } = options;

    await fsp.rm(cacheDir, { recursive: true, force: true });
    await fsp.mkdir(cacheDir, { recursive: true });

    this.logger.log(
      `Cloning with partial clone + sparse checkout to ${cacheDir} (ref=${ref})`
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
      cacheDir
    );

    await this.ensureSparseCheckout(cacheDir);
    await this.fetchAndCheckout(cacheDir, ref);
    await this.reapplySparse(cacheDir);

    const sourceStacks = path.join(cacheDir, "stacks");
    if (!fs.existsSync(sourceStacks)) {
      throw new Error(
        `Sparse checkout did not produce a 'stacks' folder at ${sourceStacks}`
      );
    }

    await this.copyStacks(sourceStacks, targetStacksPath);
    this.logger.log("Stacks refresh complete via sparse checkout.");
  }

  private async copyStacks(sourceStacks: string, targetStacksPath: string) {
    this.logger.log(
      `Syncing stacks from ${sourceStacks} -> ${targetStacksPath}`
    );
    await fsp.rm(targetStacksPath, { recursive: true, force: true });
    await fsp.mkdir(targetStacksPath, { recursive: true });
    await fsp.cp(sourceStacks, targetStacksPath, { recursive: true });
  }

  private async ensureSparseCheckout(repoRoot: string) {
    await this.runGit(["config", "core.sparseCheckout", "true"], repoRoot);
    await this.runGit(["sparse-checkout", "init", "--cone"], repoRoot);
    await this.runGit(["sparse-checkout", "set", "stacks"], repoRoot);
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

  private runArchive(
    repoUrl: string,
    ref: string,
    extractRoot: string
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger.log(
        `git archive --remote ${repoUrl} ${ref} stacks | tar -xf - -C ${extractRoot}`
      );

      const archive = spawn(
        "git",
        ["archive", "--remote", repoUrl, ref, "stacks"],
        {
          shell: process.platform === "win32",
        }
      );

      const tar = spawn("tar", ["-xf", "-", "-C", extractRoot], {
        shell: process.platform === "win32",
      });

      archive.stdout?.pipe(tar.stdin);

      const errors: string[] = [];
      archive.stderr?.on("data", (d) => errors.push(d.toString()));
      tar.stderr?.on("data", (d) => errors.push(d.toString()));

      const fail = (code: number | null, step: "archive" | "tar") => {
        reject(
          new Error(
            `${step} process failed with code ${
              code ?? "unknown"
            }: ${errors.join("; ")}`
          )
        );
      };

      archive.on("error", (err) => reject(err));
      tar.on("error", (err) => reject(err));

      let archiveDone = false;
      let tarDone = false;

      archive.on("exit", (code) => {
        archiveDone = true;
        if (code !== 0) {
          fail(code, "archive");
        } else if (tarDone) {
          resolve();
        }
      });

      tar.on("exit", (code) => {
        tarDone = true;
        if (code !== 0) {
          fail(code, "tar");
        } else if (archiveDone) {
          resolve();
        }
      });
    });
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
