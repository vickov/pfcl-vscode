// PFCL VS Code extension — thin client over pfcl-lsp.
// The server does all the work; this file only spawns it and wires
// the .pfcl document selector. Design: PFCL_Language_Server.md §8.
const vscode = require("vscode");
const { workspace } = vscode;
const { LanguageClient, TransportKind } = require("vscode-languageclient/node");

let client;

function activate(context) {
  const config = workspace.getConfiguration("pfcl");
  const serverOptions = {
    command: config.get("serverPath") || "pfcl-lsp",
    transport: TransportKind.stdio,
  };
  const clientOptions = {
    documentSelector: [{ scheme: "file", language: "pfcl" }],
    initializationOptions: {
      catalogDirs: config.get("catalogDirs") || [],
    },
    synchronize: {
      // Catalog edits reload the catalog server-side on save.
      fileEvents: workspace.createFileSystemWatcher("**/*.fn.yaml"),
    },
  };
  client = new LanguageClient("pfcl", "PFCL Language Server", serverOptions, clientOptions);
  client.start();
  context.subscriptions.push({ dispose: () => client && client.stop() });

  // Type-directed catalog search — the editor face of `pfcl --find`.
  context.subscriptions.push(
    vscode.commands.registerCommand("pfcl.findByType", async () => {
      const query = await vscode.window.showInputBox({
        prompt: "Type shape to search for",
        placeHolder: "List<Float> -> Float",
      });
      if (!query) return;
      const result = await client.sendRequest("pfcl/findByType", { query });
      if (result && result.error) {
        vscode.window.showWarningMessage("pfcl: " + result.error);
        return;
      }
      if (!result || result.length === 0) {
        vscode.window.showInformationMessage(
          "No catalog entries match this type — you are holding the signature of what to build next.");
        return;
      }
      const pick = await vscode.window.showQuickPick(
        result.map((m) => ({ label: m.name, description: m.type })),
        { placeHolder: `${result.length} match(es)` });
      if (!pick) return;
      const ed = vscode.window.activeTextEditor;
      if (ed) ed.edit((b) => b.insert(ed.selection.active, pick.label));
    }));
}

function deactivate() {
  return client ? client.stop() : undefined;
}

module.exports = { activate, deactivate };
