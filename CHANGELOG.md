## Universals.DevSpaces Changelog

To request a feature or report a bug, visit the [GitHub Issues page](https://github.com/mfxyz/universals-devspaces/issues).

## 0.0.4 2025.12.01

- Create additional git remotes per-repo
- Auto-run post-clone setup tasks/ commands per-repo
- Auto-install extensions from root or per-repo
- Control prompting for setup and extension installs per-repo
- Optionally show Stack details once complete
- Prompt to keep or overwrite existing `.code-workspace` files
- Specify a folder per-repo in Stack Def, enable/ disable custom root folder via `permitCustomFolder`
- Updated sample Stacks repo and logging documentation
- Significant refactor of command registration and service construction

## 0.0.3 2025.11.30

- Add folders to Stack Defs
- Updated logo
- Made name consistent across extension, documentation, and marketplace
- Added changelog and tidied documentation

## 0.0.2 2025.11.30

- Updated sample Stacks repo structure in documentation
- Improved user prompts for Stacks repo URL config
- Enhanced logging for Stack refresh and creation processes
- Added support for sparse checkout mode when fetching Stacks from the repo
- Prompt opposed to auto-open after checking out a new Stack
- Fixed issue with branch switching not updating Stacks correctly

## 0.0.1 2025.11.29

- Initial release of META/FURY Universals.DevSpaces extension.
