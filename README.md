# MetaFury DevSpaces

Creates multi repo dev spaces from predefined stacks of repositories.

## Features

- Choose a stack (for example: Arxane)
- Pick a dev space name and root folder
- Clones all repos for that stack as siblings inside the dev space
- Creates `build/` and `tools/` folders
- Generates a `.code-workspace` file
- Opens the workspace in VS Code

## Commands

- `MetaFury: Create Dev Space`

## Configuration

- `metafuryDevSpaces.stacksPath`  
  Optional absolute path to a folder that contains stack JSON definitions.  
  If empty, the extension uses the built in `stacks` folder.

- `metafuryDevSpaces.defaultRoot`  
  Optional default root directory where dev spaces will be created.  
  If empty, you will be prompted to choose a folder.

## Development

```bash
npm install
npm run watch
# Press F5 in VS Code to launch an Extension Development Host
```
