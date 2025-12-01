> UNIVERSALS.DevSpaces is in preview - git it a try, your biggest is us changing the Stack Def, feedback welcome!

# UNIVERSALS.DevSpaces

A VS Code extension that removes friction when assembling multi-repo dev environments.

## Overview

DevSpaces provides teams a predictable, repeatable way to open and work on complex **Stacks**,
checking them out into a **DevSpace** and getting them setup without manual setup or guesswork.

It's not perfect, but we tried git submodules, monorepos, and custom scripts; they all hurt more.

## Features

- Fetch Stack definitions from a git repo
- Choose a Stack to create a DevSpace from, inc. a name and root folder
- Clone all repos for that Stack as siblings inside the DevSpace
- Open the workspace in the current or new window
- Install extensions `auto | prompt | none` from the root repo's `.vscode/extensions.json`
- Run post-clone commands (inc those in `tasks.json`), e.g. `bun | npm install`
- Bundle known remotes with each repo in the stack definition
- Refresh from the Stacks repo on demand

## Setup

If your team is already using DevSpaces:

1. Install [UNIVERSALS.DevSpaces](https://marketplace.visualstudio.com/items?itemName=metafury.universals-devspaces) from the VS Code Marketplace
2. Press `F1` to open the command palette, then `UNIVERSALS.DevSpaces: Create Space from Stack`
3. Provide your Stacks git URL when prompted (you'll need to ask your team for this if you don't have it)
4. Choose a Stack, name your DevSpace, and pick a root folder to create in
5. Wait for the repos to clone [See Logging](#logging), and you'll be prompted to open the new workspace
6. Dev happy!

## Stacks Repo

If you're the first in your team to use DevSpaces, you'll also need to create a Stacks repo:

1. Create a new git repos somewhere accessible to your team (GitHub, Azure DevOps, etc)
2. Copy over [`sample-stacks-repo/stacks`](https://github.com/mfxyz/universals-devspaces/tree/main/sample-stacks-repo)
3. Edit the JSON files to define your own Stacks

### Stack Defs

A Stack Definition is a `json` file in your Stacks repo that describes a set of git repos to clone for a given DevSpace.
Each corresponds to one Stack and will be displayed in the Stack Picker when creating a new DevSpace.

- A Stack can include an optional `folders` array to pre-create directories in the dev space root
- Stacks include _N_ repos, each with a `name` and `url` field which can
  - define additional remotes via `remotes` array
  - specify a `folder` to control where it's cloned relative to DevSpace root
  - run `setupTask` (matching a VS Code task label in `.vscode/tasks.json`) or `setupCommand` (string or array) to auto-run post-clone
  - control setup prompting with `setupMode: "prompt" | "auto" | "none"` (legacy `promptForSetup` still supported)
  - declare `extensions` and control install prompting via `extensionsMode: "prompt" | "auto" | "none"` (host repo's `.vscode/extensions.json` also honored if present)

## Logging

DevSpaces writes activity to its own Output Channel. Open via the `View > Output` menu (or `Ctrl/ Cmd+Shift+U`)
then pick **UNIVERSALS.DevSpaces** from the dropdown that normally shows `Tasks` or `Git`.

Errors during clone/ configuration are shown there in detail. DevSpaces also surfaces a toast for critical failures.

## Commands

Within the `UNIVERSALS.DevSpaces` extension via the command palette (`F1`) you can also `Refresh Stacks from Repo`, and `Switch Stacks Branch`.

Commands manipulate configuration items; `universalsDevSpaces`, `stacksRepoUrl`, `stacksRepoRef`, `stacksRepoPath`, and `defaultRoot`.

## Known Issues

- Access control for private repos is assumed; probably fine most of the time
- No support for resync; if you change a Stack Def, current practice is to delete and recreate using DevSpaces

## Development

[UNIVERSALS.DevSpaces source is on git](https://github.com/mfxyz/universals-devspaces) PRs welcome.
The solution is built using [Bun](https://bun.sh/), to set up a dev environment:

```bash
bun install
bun compile
```

You can then run the extension in a VS Code Extension Dev Host via `F5`.

## License

CCL-1.0 license, see [https://ccl.fyi/license](https://ccl.fyi/license) for details.

UNIVERSALS is a [META/FURY](https://metafury.xyz) Venture.
