import * as fs from "fs";
import * as fsp from "fs/promises";
import * as path from "path";
import { SpacesLogger } from "./SpacesLogger";
import { StackDef } from "../types/StackDef";

export class StackReader {
  constructor(private readonly logger: SpacesLogger) {}

  async readStacks(stacksRoot: string): Promise<StackDef[]> {
    const exists = fs.existsSync(stacksRoot);
    if (!exists) {
      this.logger.log(`Stacks root does not exist: ${stacksRoot}`);
      return [];
    }

    const entries = await fsp.readdir(stacksRoot, { withFileTypes: true });
    const stacks: StackDef[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) {
        continue;
      }

      const full = path.join(stacksRoot, entry.name);
      try {
        const content = await fsp.readFile(full, "utf8");
        const stack = JSON.parse(content) as StackDef;
        if (stack.name && Array.isArray(stack.repos)) {
          stack.path = path.relative(stacksRoot, full).replace(/\\/g, "/");
          stacks.push(stack);
          this.logger.log(`Loaded Stack: ${stack.name} from ${full}`);
        } else {
          this.logger.log(
            `Skipping invalid Stack Def (missing name/repos): ${full}`
          );
        }
      } catch (err) {
        this.logger.log(`Failed to read Stack Def ${full}: ${err}`);
        console.error(`Failed to read Stack Def ${full}`, err);
      }
    }

    return stacks;
  }
}
