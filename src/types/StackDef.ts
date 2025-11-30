import { StackRepo } from "./StackRepo";

export interface StackDef {
  name: string;
  description?: string;
  platform?: string;
  defaultFolder?: string;
  rootRepoIndex?: number;
  repos: StackRepo[];
}
