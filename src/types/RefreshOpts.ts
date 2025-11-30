import { StackFetchMode } from "../types/StackFetchMode";

export interface StackRefreshOpts {
  repoUrl: string;
  ref: string;
  cacheDir: string;
  targetStacksPath: string;
  stacksPathInRepo?: string;
  mode?: StackFetchMode;
}
