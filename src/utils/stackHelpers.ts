import * as path from "path";
import * as vscode from "vscode";
import { SpacesLogger } from "../services/SpacesLogger";
import { StackRefresher } from "../services/StackRefresher";
import { directoryHasJson } from "./fsChecks";

const DEFAULT_STACKS_REF = "main";
const DEFAULT_STACKS_FETCH_MODE = "full";
const DEFAULT_STACKS_PATH_IN_REPO = "stacks";

export async function ensureStacksRepoUrl(
  config: vscode.WorkspaceConfiguration,
  logger: SpacesLogger
): Promise<string | null> {
  const existing = (config.get<string>("stacksRepoUrl") || "").trim();
  if (existing) {
    return existing;
  }

  const entered = await vscode.window.showInputBox({
    prompt: "Enter the Git repo URL that contains your Stacks",
    placeHolder: "https://github.com/your-org/devspaces-stacks.git",
    ignoreFocusOut: true,
  });

  if (!entered || !entered.trim()) {
    const msg =
      "No Stacks repo URL provided. Set universalsDevSpaces.stacksRepoUrl to continue";
    logger.log(msg);
    void vscode.window.showErrorMessage(msg);
    return null;
  }

  const url = entered.trim();
  await config.update("stacksRepoUrl", url, vscode.ConfigurationTarget.Global);
  logger.log(`Saved Stacks repo URL to settings: ${url}`);
  return url;
}

export async function getStacksRootFromRepo(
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
      `Using cached Stacks from ${stacksRoot}. Run 'DevSpaces: Refresh Stacks from Repo' to update.`
    );
    return stacksRoot;
  }

  logger.log(
    `Refreshing Stacks from ${stacksRepoUrl} (${stacksRepoRef}, mode=${stacksFetchMode}, path=${stacksRepoPath}) into ${stacksRoot}`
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
