import { StackRepo } from "./StackRepo";

export interface StackDef {
  url?: string;
  path?: string;
  name: string;
  description?: string;
  platform?: string;
  defaultFolder?: string;
  folders?: string[];
  rootRepoIndex?: number;
  repos: StackRepo[];
  extensions?: string[];
  extensionsMode?: "auto" | "prompt" | "none";
  permitCustomFolder?: boolean;
}
