import { StackRepo } from "../types/StackRepo";

export const getRepoFolderName = (repo: StackRepo): string =>
  repo.folder?.trim() || repo.name;
