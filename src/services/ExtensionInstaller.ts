import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import * as vscode from "vscode";
import { SpacesLogger } from "./SpacesLogger";
import { StackDef } from "../types/StackDef";
import { getRepoFolderName } from "../utils/repoPaths";

export class ExtensionInstaller {
  constructor(private readonly logger: SpacesLogger) {}

  async installExtensions(stack: StackDef, spaceRoot: string) {
    const ids = new Set(
      stack.extensions?.map((id) => id.trim()).filter((id) => id.length > 0) ??
        []
    );

    const hostRepo = stack.repos[0];
    if (hostRepo) {
      const hostFolder = getRepoFolderName(hostRepo);
      const hostRoot = path.join(spaceRoot, hostFolder);
      const extensionsFile = path.join(hostRoot, ".vscode", "extensions.json");
      if (fs.existsSync(extensionsFile)) {
        try {
          const raw = await fsp.readFile(extensionsFile, "utf8");
          const parsed = JSON.parse(raw) as {
            recommendations?: string[];
            unwantedRecommendations?: string[];
          };
          parsed.recommendations
            ?.map((id) => id.trim())
            .filter((id) => id.length > 0)
            .forEach((id) => ids.add(id));
        } catch (err: any) {
          this.logger.log(
            `Failed to read extensions.json from host repo: ${
              err?.message ?? err
            }`
          );
        }
      }
    }

    const mode = this.getExtensionsMode(stack);
    if (mode === "none") {
      this.logger.log("Extension install skipped (mode=none).");
      return;
    }

    if (ids.size === 0) {
      this.logger.log("No stack extensions configured.");
      return;
    }

    const missing = Array.from(ids).filter(
      (id) => !vscode.extensions.getExtension(id)
    );
    if (missing.length === 0) {
      this.logger.log("All stack extensions already installed.");
      return;
    }

    const allIds = Array.from(ids).join(", ");
    this.logger.log(
      `Extensions (mode=${mode}): configured=[${allIds}], missing=[${missing.join(
        ", "
      )}]`
    );

    if (mode === "prompt") {
      const choice = await vscode.window.showInformationMessage(
        `Install recommended extensions for this dev space? (${missing.join(
          ", "
        )})`,
        { modal: false },
        { title: "Install" },
        { title: "Skip" }
      );

      if (!choice || choice.title === "Skip") {
        this.logger.log("Extension install skipped by user.");
        return;
      }
    } else {
      this.logger.log(
        `Auto-installing stack extensions: ${missing.join(", ")}`
      );
    }

    for (const ext of missing) {
      try {
        await vscode.commands.executeCommand(
          "workbench.extensions.installExtension",
          ext
        );
        this.logger.log(`Installed extension: ${ext}`);
      } catch (err: any) {
        this.logger.log(
          `Failed to install extension ${ext}: ${err?.message ?? err}`
        );
      }
    }
  }

  private getExtensionsMode(stack: StackDef): "auto" | "prompt" | "none" {
    const mode = stack.extensionsMode;
    if (mode === "auto" || mode === "prompt" || mode === "none") {
      return mode;
    }
    return "prompt";
  }
}
