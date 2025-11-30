import * as vscode from "vscode";

export class SpacesLogger {
  private readonly output = vscode.window.createOutputChannel(
    "UNIVERSALS.DevSpaces"
  );
  private readonly autoShow: boolean;

  constructor(autoShow = true) {
    this.autoShow = autoShow;
    if (this.autoShow) {
      this.output.show(true);
    }
  }

  log(message: string) {
    this.output.appendLine(message);
    if (this.autoShow) {
      this.output.show(true);
    }
  }
}
