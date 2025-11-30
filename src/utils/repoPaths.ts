import { StackRepo } from "../types/StackRepo";

export const getRepoFolderName = (repo: StackRepo): string =>
  repo.folder?.trim() || repo.defaultFolder?.trim() || repo.name;
