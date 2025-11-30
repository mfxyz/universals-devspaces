import * as vscode from "vscode";
import { SpacesLogger } from "../services/SpacesLogger";

export function runVscodeTask(
  task: vscode.Task,
  repoName: string,
  label: string,
  logger: SpacesLogger
) {
  return new Promise<void>((resolve, reject) => {
    const disposable = vscode.tasks.onDidEndTaskProcess((event) => {
      if (event.execution.task.name !== task.name) {
        return;
      }
      disposable.dispose();
      if (event.exitCode === 0) {
        logger.log(`Setup task completed for ${repoName}: ${label}`);
        resolve();
      } else {
        reject(new Error(`setup task '${label}' exited with code ${event.exitCode}`));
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
