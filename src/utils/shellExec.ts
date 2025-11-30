import { spawn } from "child_process";
import { SpacesLogger } from "../services/SpacesLogger";

export function runShellCommand(
  command: string,
  cwd: string,
  context: string,
  logger: SpacesLogger
): Promise<void> {
  return new Promise((resolve, reject) => {
    logger.log(`Running setup command for ${context}: ${command}`);
    const child = spawn(command, {
      cwd,
      shell: true,
    });

    child.stdout?.on("data", (data) => logger.log(data.toString().trimEnd()));
    child.stderr?.on("data", (data) => logger.log(data.toString().trimEnd()));

    child.on("exit", (code) => {
      if (code === 0) {
        logger.log(`Setup command completed for ${context}: ${command}`);
        resolve();
      } else {
        reject(new Error(`setup command exited with code ${code}`));
      }
    });

    child.on("error", (err) => reject(err));
  });
}
