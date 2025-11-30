export type StackFetchMode = "archive" | "sparse";

export interface StackRefreshOpts {
  repoUrl: string;
  ref: string;
  cacheDir: string;
  targetStacksPath: string;
  mode?: StackFetchMode;
}
