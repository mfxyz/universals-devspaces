# Universals DevSpaces VS Code Extension

Universals DevSpaces removes the friction, inconsistency, and wasted time involved in assembling multi-repo dev environments. Stack definitions are always pulled from a git repository so teams can share curated setups without bundling files into the extension.

## Features

- Fetch stack definitions from a git repository (full clone by default, sparse checkout available)
- Choose a stack to create a dev space from
- Pick a dev space name and root folder
- Clone all repos for that stack as siblings inside the dev space
- Create `build/` and `tools/` folders
- Generate a `.code-workspace` file
- Open the workspace in VS Code

## Commands

- `DevSpaces: Create Space from Stack`
- `DevSpaces: Refresh Stacks from Repo`
- `DevSpaces: Switch Stacks Branch`

## Configuration

- `metafuryDevSpaces.stacksRepoUrl`  
  **Required.** Git repository URL that contains stack JSON files.

- `metafuryDevSpaces.stacksRepoRef`  
  Branch or ref to fetch when refreshing stacks. Defaults to `main`.

- `metafuryDevSpaces.stacksRepoPath`  
  Path inside the repo that contains stack JSON files. Defaults to `stacks`.

- `metafuryDevSpaces.stacksFetchMode`  
  `full` (default) clones the whole repo.  
  `sparse` clones only the configured `stacksRepoPath`.

- `metafuryDevSpaces.defaultRoot`  
  Optional default root directory where dev spaces will be created. If empty, you will be prompted to choose a folder.

## Setup (quick start)

1) Put your stack definitions in a git repo using the structure shown in `sample-stacks-repo/` (defaults to a `stacks/` folder with JSON files like `example-stack.json`).  
2) In VS Code settings, set:
   - `metafuryDevSpaces.stacksRepoUrl` to your repo URL  
   - `metafuryDevSpaces.stacksRepoPath` if you store stacks somewhere other than `stacks`  
   - `metafuryDevSpaces.stacksRepoRef` (optional) to the branch or tag to pull  
3) Run `DevSpaces: Refresh Stacks from Repo`, then `DevSpaces: Create Space from Stack`.
## Development

```bash
npm install
npm run watch
# Press F5 in VS Code to launch an Extension Development Host
```
