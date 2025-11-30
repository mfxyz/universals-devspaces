import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import { SpacesLogger } from "./SpacesLogger";
import { StackDef } from "../types/StackDef";

export class FolderScaffolder {
  constructor(private readonly logger: SpacesLogger) {}

  async ensureFolders(spaceRoot: string, stack: StackDef, spaceName: string) {
    const foldersToCreate =
      stack.folders?.filter((folder) => folder && folder.trim().length > 0) ??
      [];

    if (foldersToCreate.length === 0) {
      this.logger.log("No Stack folders configured; skipping creation.");
      return;
    }

    for (const folderName of foldersToCreate) {
      const target = path.join(spaceRoot, folderName);
      if (!fs.existsSync(target)) {
        await fsp.mkdir(target, { recursive: true });
        this.logger.log(`Created folder: ${target}`);
      }
    }

    if (stack.platform !== "dotnet") {
      return;
    }

    const buildFolderName = foldersToCreate.find(
      (folder) => folder.toLowerCase() === "build"
    );
    if (!buildFolderName) {
      this.logger.log(
        "Stack platform is dotnet but no 'build' folder configured; skipping build script scaffold."
      );
      return;
    }

    const buildRoot = path.join(spaceRoot, buildFolderName);
    const buildScript = path.join(buildRoot, "build-dotnet.ps1");
    if (fs.existsSync(buildScript)) {
      return;
    }

    await fsp.writeFile(
      buildScript,
      `# Dotnet build script for ${spaceName}\n# TODO: customize\n`,
      "utf8"
    );
    this.logger.log(`Created placeholder dotnet build script: ${buildScript}`);
  }
}
