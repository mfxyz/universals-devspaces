# UNIVERSALS.DevSpaces

DevSpaces is a VS Code extension that removes friction when assembling multi-repo dev environments.
It provides a predictable, repeatable way to open and work on complex **Stacks** without manual setup or guesswork.

It's not perfect, but we tried git submodules, monorepos, and custom scripts; they all hurt more.

## Features

- Fetch stack definitions from a git repo
- Choose a stack to create a dev space from
- Pick a name and root folder
- Clone all repos for that stack as siblings inside the dev space
- Open the workspace in the current or new window
- Refresh stacks from the repo on demand
- Bundle known remotes with each repo in the stack definition

## Setup (Quick Start)

If your team is already using DevSpaces:

1. Install [UNIVERSALS.DevSpaces](https://marketplace.visualstudio.com/items?itemName=metafury.universals-devspaces) from the VS Code Marketplace
2. Press `F1` to open the command palette, then `UNIVERSALS.DevSpaces: Create Space from Stack`
3. Provide your Stacks git URL when prompted (you'll need to ask your team for this if you don't have it)
4. Choose a Stack, name your DevSpace, and pick a root folder to create in
5. Wait for the repos to clone, and you'll be prompted to open the new workspace
6. Dev happy!

## Stacks Repo

If you're the first in your team to use DevSpaces, you first need to create your own Stacks repo:

1. Create a new git repository somewhere accessible to your team (GitHub, Azure DevOps, etc)
2. Copy over [`sample-stacks-repo/stacks`](https://github.com/mfxyz/universals-devspaces/tree/main/sample-stacks-repo)
3. Edit the JSON files to define your own Stacks

## Stack Definitions

A Stack Definition is a `json` file that describes a set of git repositories to clone for a given dev environment.
Each file corresponds to one Stack and will be displayed in the stack picker when creating a new dev space.

- A Stack can include an optional `folders` array to pre-create directories in the dev space root
- Repos can optionally define additional remotes via a `remotes` array
- Each repo entry also supports a `folder` (or `defaultFolder`) field to control where it is cloned relative to the dev space root

## Output & Logging

DevSpaces writes activity to the **UNIVERSALS.DevSpaces** Output Channel.
YOu can open it via `View > Output` (or `Ctrl/Cmd+Shift+U`) and pick **UNIVERSALS.DevSpaces** from the dropdown
that normally shows `Tasks` or `Git`.

Errors during clone/configuration are shown there in detail; the extension also surfaces a toast for critical failures.

## Commands

- `UNIVERSALS.DevSpaces: Create Space from Stack`
  Choose a stack, name your dev space, and pick a root folder to create the dev space in.

- `UNIVERSALS.DevSpaces: Refresh Stacks from Repo`
  Manually refresh the list of stacks from the configured git repo.

- `UNIVERSALS.DevSpaces: Switch Stacks Branch`
  Change the branch or ref used to fetch stacks.

## Configuration

Most are auto-set on first use/ updated via the above commands:

- `universalsDevSpaces.stacksRepoUrl`  
  **Required.** Git repository URL that contains Stack JSON files.

- `universalsDevSpaces.stacksRepoRef`  
  Branch or ref to fetch when refreshing stacks, defaults to `main`

- `universalsDevSpaces.stacksRepoPath`  
  Path inside the repo that contains stack JSON files, defaults to `stacks`

- `universalsDevSpaces.defaultRoot`  
  Default root directory where dev spaces will be created

## Known Issues

Access control for private repos is simply assumed.

## Development

UNIVERSALS.DevSpaces is built using [Bun](https://bun.sh/). To set up a dev environment:

```bash
bun install
# Press F5 in VS Code to launch an Extension Development Host
bun compile
```

## License

CCL-1.0 license, see [https://ccl.fyi/license](https://ccl.fyi/license) for details.

UNIVERSALS is a [META/FURY](https://metafury.xyz) Venture.
