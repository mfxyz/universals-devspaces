import * as path from "path";
import * as fs from "fs";
import * as vscode from "vscode";
import { SpaceCreator } from "./services/SpaceCreator";
import { GitCloner } from "./services/GitCloner";
import { SpacesLogger } from "./services/SpacesLogger";
import { StackReader } from "./services/StackReader";
import { StackRefresher } from "./services/StackRefresher";
import { StackDef } from "./types/StackDef";
import { StackRepo } from "./types/StackRepo";

let sharedLogger: SpacesLogger | null = null;

const DEFAULT_STACKS_REPO_URL = "";
const DEFAULT_STACKS_REF = "main";
const DEFAULT_STACKS_FETCH_MODE = "full";
const DEFAULT_STACKS_PATH_IN_REPO = "stacks";

function buildServices(context: vscode.ExtensionContext) {
  const logger = new SpacesLogger();
  sharedLogger = logger;
  const gitCloner = new GitCloner(logger);
  const stackReader = new StackReader(logger);
  const devSpaceCreator = new SpaceCreator(logger, gitCloner, context);
  const stackRefresher = new StackRefresher(logger);
  return { logger, stackReader, devSpaceCreator, stackRefresher };
}

async function ensureStacksRepoUrl(
  config: vscode.WorkspaceConfiguration,
  logger: SpacesLogger
): Promise<string | null> {
  const existing = (config.get<string>("stacksRepoUrl") || "").trim();
  if (existing) {
    return existing;
  }

  const entered = await vscode.window.showInputBox({
    prompt: "Enter the Git repository URL that contains your stacks",
    placeHolder: "https://github.com/your-org/devspaces-stacks.git",
    ignoreFocusOut: true,
  });

  if (!entered || !entered.trim()) {
    const msg =
      "No stacks repo URL provided. Set universalsDevSpaces.stacksRepoUrl to continue.";
    logger.log(msg);
    vscode.window.showErrorMessage(msg);
    return null;
  }

  const url = entered.trim();
  await config.update("stacksRepoUrl", url, vscode.ConfigurationTarget.Global);
  logger.log(`Saved stacks repo URL to settings: ${url}`);
  return url;
}

function getRepoFolderName(repo: StackRepo): string {
  return repo.folder?.trim() || repo.defaultFolder?.trim() || repo.name;
}

async function getStacksRootFromRepo(
  context: vscode.ExtensionContext,
  stackRefresher: StackRefresher,
  logger: SpacesLogger,
  forceRefresh: boolean
): Promise<string | null> {
  const config = vscode.workspace.getConfiguration("universalsDevSpaces");
  const stacksRepoUrl = await ensureStacksRepoUrl(config, logger);
  if (!stacksRepoUrl) {
    return null;
  }

  const stacksRepoRef =
    (config.get<string>("stacksRepoRef") || DEFAULT_STACKS_REF).trim() ||
    DEFAULT_STACKS_REF;
  const stacksRepoPath =
    (
      config.get<string>("stacksRepoPath") || DEFAULT_STACKS_PATH_IN_REPO
    ).trim() || DEFAULT_STACKS_PATH_IN_REPO;
  const stacksFetchModeSetting =
    (
      config.get<string>("stacksFetchMode") || DEFAULT_STACKS_FETCH_MODE
    ).trim() || DEFAULT_STACKS_FETCH_MODE;
  const stacksFetchMode =
    stacksFetchModeSetting === "sparse" ? "sparse" : "full";

  const stacksRoot = path.join(context.globalStorageUri.fsPath, "stacks");
  const cacheDir = path.join(context.globalStorageUri.fsPath, "stacks-cache");

  const stacksPresent = directoryHasJson(stacksRoot);
  if (!forceRefresh && stacksPresent) {
    logger.log(
      `Using cached stacks from ${stacksRoot}. Run 'DevSpaces: Refresh Stacks from Repo' to update.`
    );
    return stacksRoot;
  }

  logger.log(
    `Refreshing stacks from ${stacksRepoUrl} (${stacksRepoRef}, mode=${stacksFetchMode}, path=${stacksRepoPath}) into ${stacksRoot}`
  );

  await stackRefresher.refreshStacks({
    repoUrl: stacksRepoUrl,
    ref: stacksRepoRef,
    cacheDir,
    targetStacksPath: stacksRoot,
    stacksPathInRepo: stacksRepoPath,
    mode: stacksFetchMode,
  });

  return stacksRoot;
}

function directoryHasJson(dir: string): boolean {
  if (!fs.existsSync(dir)) {
    return false;
  }

  try {
    const entries = fs.readdirSync(dir);
    return entries.some((e) => e.toLowerCase().endsWith(".json"));
  } catch {
    return false;
  }
}

export function activate(context: vscode.ExtensionContext) {
  const { logger, stackReader, devSpaceCreator, stackRefresher } =
    buildServices(context);
  logger.log("DevSpaces extension activated.");
  void focusExplorerIfRequested(context);

  const disposable = vscode.commands.registerCommand(
    "universalsDevSpaces.createDevSpace",
    async () => {
      logger.log("");
      logger.log("Command invoked: universalsDevSpaces.createDevSpace");

      try {
        const config = vscode.workspace.getConfiguration("universalsDevSpaces");
        const configDefaultRoot = (
          config.get<string>("defaultRoot") || ""
        ).trim();

        const stacksRoot = await getStacksRootFromRepo(
          context,
          stackRefresher,
          logger,
          false
        );
        if (!stacksRoot) {
          return;
        }

        const stacks = await stackReader.readStacks(stacksRoot);
        if (stacks.length === 0) {
          const msg =
            "No stack definitions found in the stacks repository (expected JSON files).";
          logger.log(msg);
          vscode.window.showErrorMessage(msg);
          return;
        }

        const pickedStack = await vscode.window.showQuickPick(
          stacks.map((s) => ({
            label: s.name,
            description: s.description ?? "",
            stack: s,
          })),
          {
            placeHolder: "Select a stack to create a dev space for",
          }
        );

        if (!pickedStack) {
          logger.log("User cancelled stack selection.");
          return;
        }

        const stack = pickedStack.stack as StackDef;

        const suggestedName =
          stack.defaultFolder && stack.defaultFolder.trim().length > 0
            ? stack.defaultFolder.trim()
            : `${stack.name}-dev`;

        const spaceName = await vscode.window.showInputBox({
          value: suggestedName,
          placeHolder: suggestedName,
          prompt: "Name for this dev space (folder and workspace name)",
        });

        if (!spaceName) {
          logger.log("User cancelled dev space name input.");
          return;
        }

        let rootDir = configDefaultRoot;
        if (!rootDir) {
          const folderPick = await vscode.window.showOpenDialog({
            canSelectFolders: true,
            canSelectFiles: false,
            canSelectMany: false,
            openLabel: "Select root folder for the dev space",
          });

          if (!folderPick || folderPick.length === 0) {
            logger.log("User cancelled root folder selection.");
            return;
          }
          rootDir = folderPick[0].fsPath;
        }

        logger.log(`Final root dir: ${rootDir}`);
        await devSpaceCreator.createDevSpace(stack, spaceName, rootDir);
      } catch (err: any) {
        const message = err?.message ?? String(err);
        logger.log(`Top-level error: ${message}`);
        vscode.window.showErrorMessage(
          `DevSpaces error: ${message}. See DevSpaces output.`
        );
        console.error(err);
      }
    }
  );

  const refreshStacksDisposable = vscode.commands.registerCommand(
    "universalsDevSpaces.refreshStacks",
    async () => {
      logger.log("");
      logger.log("Command invoked: universalsDevSpaces.refreshStacks");

      try {
        const stacksRoot = await getStacksRootFromRepo(
          context,
          stackRefresher,
          logger,
          true
        );
        if (!stacksRoot) {
          return;
        }

        vscode.window.showInformationMessage(
          "DevSpaces: Stacks refreshed from repository."
        );
      } catch (err: any) {
        const message = err?.message ?? String(err);
        logger.log(`Refresh stacks error: ${message}`);
        vscode.window.showErrorMessage(
          `DevSpaces refresh error: ${message}. See DevSpaces output.`
        );
        console.error(err);
      }
    }
  );

  const switchStacksBranchDisposable = vscode.commands.registerCommand(
    "universalsDevSpaces.switchStacksBranch",
    async () => {
      const currentRef =
        vscode.workspace
          .getConfiguration("universalsDevSpaces")
          .get<string>("stacksRepoRef") ||
        DEFAULT_STACKS_REF ||
        DEFAULT_STACKS_REF;

      const newRef = await vscode.window.showInputBox({
        value: currentRef,
        prompt: "Branch or ref to use when refreshing stacks",
        placeHolder: currentRef,
      });

      if (!newRef) {
        logger.log("User cancelled stacks branch switch.");
        return;
      }

      await vscode.workspace
        .getConfiguration("universalsDevSpaces")
        .update("stacksRepoRef", newRef, vscode.ConfigurationTarget.Global);

      logger.log(`Stacks branch updated to '${newRef}'. Triggering refresh...`);

      await vscode.commands.executeCommand("universalsDevSpaces.refreshStacks");
    }
  );

  context.subscriptions.push(
    disposable,
    refreshStacksDisposable,
    switchStacksBranchDisposable
  );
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

export function deactivate() {
  if (!sharedLogger) {
    sharedLogger = new SpacesLogger(false);
  }
  sharedLogger.log("DevSpaces extension deactivated.");
}
