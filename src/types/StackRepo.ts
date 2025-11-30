import { StackRemote } from "./StackRemote";

export interface StackRepo {
  name: string;
  folder?: string;
  url: string;
  role?: string;
  setupTask?: string;
  setupMode?: "auto" | "prompt" | "none";
  remotes?: StackRemote[];
  setupCommand?: string | string[];
  promptForSetup?: boolean;
}
