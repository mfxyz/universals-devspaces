export interface StackRemote {
  name: string;
  url: string;
}

export interface StackRepo {
  name: string;
  folder?: string;
  defaultFolder?: string;
  url: string;
  role?: string;
  setupTask?: string;
  setupMode?: "auto" | "prompt" | "none";
  remotes?: StackRemote[];
  setupCommand?: string | string[];
  promptForSetup?: boolean;
}
