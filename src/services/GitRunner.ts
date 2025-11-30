import { spawn } from "child_process";
import { SpacesLogger } from "./SpacesLogger";

export class GitRunner {
  constructor(private readonly logger: SpacesLogger) {}

  async run(args: string[], cwd: string, context?: string): Promise<void> {
    const prefix = context ? `[${context}] ` : "";
    this.logger.log(`${prefix}git ${args.join(" ")}`);

    return new Promise((resolve, reject) => {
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
            `${prefix}git ${args.join(" ")} completed successfully`
          );
          resolve();
        } else {
          const message = `${prefix}git ${args.join(" ")} failed with exit ${code}`;
          this.logger.log(message);
          reject(new Error(message));
        }
      });

      child.on("error", (err) => {
        const message = `${prefix}git ${args.join(" ")} error: ${err}`;
        this.logger.log(message);
        reject(err);
      });
    });
  }
}
