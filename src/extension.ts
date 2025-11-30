import * as vscode from "vscode";
import { SpaceCreator } from "./services/SpaceCreator";
import { GitCloner } from "./services/GitCloner";
import { SpacesLogger } from "./services/SpacesLogger";
import { StackReader } from "./services/StackReader";
import { StackRefresher } from "./services/StackRefresher";
import { CommandDeps } from "./types/CommandDeps";
import { registerCreateDevSpace } from "./commands/createDevSpace";
import { registerRefreshStacks } from "./commands/refreshStacks";
import { registerSwitchStacksBranch } from "./commands/switchStacksBranch";
import { GitRunner } from "./services/GitRunner";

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

export function deactivate() {
  if (!sharedLogger) {
    sharedLogger = new SpacesLogger(false);
  }
  sharedLogger.log("DevSpaces extension deactivated.");
}
