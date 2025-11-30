import { spawn } from "child_process";
import { SpacesLogger } from "./SpacesLogger";
import { StackRepo } from "../types/StackRepo";

export class GitCloner {
  constructor(private readonly logger: SpacesLogger) {}

  runClone(repo: StackRepo, targetDir: string, cwd: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger.log(`Running: git clone ${repo.url} ${targetDir}`);

      const child = spawn("git", ["clone", repo.url, targetDir], {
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
          this.logger.log(`Clone completed for ${repo.name}`);
          resolve();
        } else {
          this.logger.log(`git clone failed for ${repo.name} (exit ${code})`);
          reject(new Error(`git clone failed: exit ${code}`));
        }
      });

      child.on("error", (err) => {
        this.logger.log(`git clone error for ${repo.name}: ${err}`);
        reject(err);
      });
    });
  }
}
