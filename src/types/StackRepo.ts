export interface StackRemote {
  name: string;
  url: string;
}

export interface StackRepo {
  name: string;
  folder?: string;
  url: string;
  role?: string;
  remotes?: StackRemote[];
}
