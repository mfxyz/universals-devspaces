import * as vscode from "vscode";
import * as fsp from "fs/promises";
import * as path from "path";
import { SpacesLogger } from "./SpacesLogger";
import { GitCloner } from "./GitCloner";
import { StackDef } from "../types/StackDef";
import { SetupRunner } from "./SetupRunner";
import { RepoManager } from "./RepoManager";
import { ExtensionInstaller } from "./ExtensionInstaller";
import { FolderScaffolder } from "./FolderScaffolder";
import { WorkspaceBuilder } from "./WorkspaceBuilder";

export class SpaceCreator {
  private readonly setupRunner: SetupRunner;
  private readonly repoManager: RepoManager;
  private readonly extensionInstaller: ExtensionInstaller;
  private readonly folderScaffolder: FolderScaffolder;
  private readonly workspaceBuilder: WorkspaceBuilder;

  constructor(
    private readonly logger: SpacesLogger,
    private readonly gitCloner: GitCloner,
    private readonly context: vscode.ExtensionContext
  ) {
    this.setupRunner = new SetupRunner(logger);
    this.repoManager = new RepoManager(logger, gitCloner, this.setupRunner);
    this.extensionInstaller = new ExtensionInstaller(logger);
    this.folderScaffolder = new FolderScaffolder(logger);
    this.workspaceBuilder = new WorkspaceBuilder(logger, context);
  }

  async createDevSpace(stack: StackDef, spaceName: string, root: string) {
    this.logger.log("");
    this.logger.log("==========================================");
    this.logger.log(`Creating Workspace: ${spaceName}`);
    this.logger.log(`Root:  ${root}`);
    this.logger.log(`Stack: ${stack.name}`);
    this.logger.log("==========================================");

    const spaceRoot = path.join(root, spaceName);
    await fsp.mkdir(spaceRoot, { recursive: true });
    this.logger.log(`Created Workspace folder: ${spaceRoot}`);

    await this.repoManager.cloneRepos(stack.repos, spaceRoot);
    await this.folderScaffolder.ensureFolders(spaceRoot, stack, spaceName);
    await this.extensionInstaller.installExtensions(stack, spaceRoot);
    await this.workspaceBuilder.generateWorkspaceFile(
      spaceRoot,
      stack,
      spaceName
    );
  }
}
