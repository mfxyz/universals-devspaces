import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import { SpaceCreator } from "./services/SpaceCreator";
import { GitCloner } from "./services/GitCloner";
import { SpacesLogger } from "./services/SpacesLogger";
import { StackReader } from "./services/StackReader";
import { StackRefresher } from "./services/StackRefresher";
import { CommandDeps } from "./types/CommandDeps";
import { registerCreateDevSpace } from "./commands/createWorkspace";
import { registerRefreshStacks } from "./commands/refreshStacks";
import { registerSwitchStacksBranch } from "./commands/switchStacksBranch";
import { GitRunner } from "./services/GitRunner";
import {
  PENDING_DIALOG_STATE_KEY,
  PendingStackDialogState,
} from "./services/WorkspaceBuilder";

let sharedLogger: SpacesLogger | null = null;

function buildServices(context: vscode.ExtensionContext): CommandDeps {
  const logger = new SpacesLogger();
  sharedLogger = logger;
  const gitRunner = new GitRunner(logger);
  const gitCloner = new GitCloner(logger, gitRunner);
  const stackReader = new StackReader(logger);
  const devSpaceCreator = new SpaceCreator(logger, gitCloner, context);
  const stackRefresher = new StackRefresher(logger, gitRunner);
  return { logger, stackReader, devSpaceCreator, stackRefresher };
}

export function activate(context: vscode.ExtensionContext) {
  const services = buildServices(context);
  const logger = services.logger;
  logger.log("DevSpaces extension activated.");
  void focusExplorerIfRequested(context);
  startPendingDialogWatcher(context, logger);

  const createDevSpace = registerCreateDevSpace(context, services);
  const refreshStacks = registerRefreshStacks(context, services);
  const switchStacksBranch = registerSwitchStacksBranch(services);

  context.subscriptions.push(createDevSpace, refreshStacks, switchStacksBranch);
}

async function focusExplorerIfRequested(context: vscode.ExtensionContext) {
  const shouldFocus = context.globalState.get<boolean>(
    "devspacesFocusExplorerOnOpen"
  );
  if (shouldFocus) {
    await vscode.commands.executeCommand("workbench.view.explorer");
    await context.globalState.update("devspacesFocusExplorerOnOpen", false);
  }
}

async function showPendingStackDialog(
  context: vscode.ExtensionContext,
  logger: SpacesLogger
) {
  const pending = context.globalState.get<PendingStackDialogState>(
    PENDING_DIALOG_STATE_KEY
  );
  const workspaceFile = vscode.workspace.workspaceFile?.fsPath;

  if (!pending) {
    return;
  }

  const matched =
    workspaceFile && pathsEqual(pending.workspacePath, workspaceFile);

  if (!workspaceFile) {
    logger.log(
      "Pending DevSpace dialog found but workspace not ready; waiting for workspace."
    );
    return;
  }

  if (!matched) {
    logger.log(
      `Pending DevSpace dialog found, waiting for matching workspace (${pending.workspacePath}). Current: ${workspaceFile}`
    );
    return;
  }

  await context.globalState.update(PENDING_DIALOG_STATE_KEY, undefined);

  const workspacePathToUse = workspaceFile || pending.workspacePath;
  const readmeUri = await findReadmeForWorkspace(workspacePathToUse, logger);
  if (readmeUri) {
    logger.log(`Opening README preview: ${readmeUri.fsPath}`);
    await vscode.commands.executeCommand("markdown.showPreview", readmeUri);
  } else {
    logger.log("No README found to auto-open.");
  }

  const detailLines = [
    `StackDef: ${pending.stackDefUrl}`,
    pending.repos?.length ? `Repos: ${pending.repos.join(", ")}` : undefined,
    `Workspace: ${pending.workspacePath}`,
    ` `,
    `README.md has been opened to help get you started.`,
  ]
    .filter(Boolean)
    .join("\n");

  await vscode.window.showInformationMessage(
    `DevSpaces: Your ${pending.stackName} Workspace is Ready!`,
    {
      modal: true,
      detail: detailLines,
    }
  );
  logger.log("DevSpace ready dialog dismissed.");
}

export function deactivate() {
  if (!sharedLogger) {
    sharedLogger = new SpacesLogger(false);
  }
  sharedLogger.log("DevSpaces extension deactivated.");
}

function pathsEqual(a: string, b: string) {
  return path.normalize(a).toLowerCase() === path.normalize(b).toLowerCase();
}

function startPendingDialogWatcher(
  context: vscode.ExtensionContext,
  logger: SpacesLogger
) {
  const tryShow = () => void showPendingStackDialog(context, logger);

  // Initial attempt on activation
  tryShow();

  // Retry once when workspace folders change (e.g., soon after window load)
  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders(tryShow)
  );
}

async function findReadmeForWorkspace(
  workspaceFile: string,
  logger: SpacesLogger
): Promise<vscode.Uri | null> {
  const workspaceDir = path.dirname(workspaceFile);
  const candidates = ["README.md", "Readme.md", "readme.md"].map((name) =>
    path.join(workspaceDir, name)
  );

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return vscode.Uri.file(candidate);
    }
  }

  logger.log(`No README found next to workspace file (${workspaceDir}).`);
  return null;
}
