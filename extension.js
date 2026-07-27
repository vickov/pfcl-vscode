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

  // Capability negotiation: a custom request is used only if the server
  // advertised it at initialize. Features degrade to an update hint on
  // older servers; no version arithmetic on either side.
  const pflCaps = () =>
    (client.initializeResult &&
     client.initializeResult.capabilities.experimental &&
     client.initializeResult.capabilities.experimental.pfcl) || {};
  const serverVersion = () =>
    (client.initializeResult && client.initializeResult.serverInfo &&
     client.initializeResult.serverInfo.version) || "unknown";

  // Type-directed catalog search — the editor face of `pfcl --find`.
  context.subscriptions.push(
    vscode.commands.registerCommand("pfcl.findByType", async () => {
      if (!pflCaps().findByType) {
        vscode.window.showWarningMessage(
          "pfcl-lsp " + serverVersion() +
          " does not support find-by-type — update: cargo install pfcl-lsp");
        return;
      }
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

  // On-request evaluation — the interactive trigger of the server's
  // execution seam. Evaluates the selection if there is one, else the
  // whole document. Result kinds mirror the wire: value, error (with
  // pipeline stage), budgetExhausted.
  const evalOut = vscode.window.createOutputChannel("PFCL Eval");
  context.subscriptions.push(evalOut);
  context.subscriptions.push(
    vscode.commands.registerCommand("pfcl.eval", async () => {
      if (!pflCaps().eval) {
        vscode.window.showWarningMessage(
          "pfcl-lsp " + serverVersion() +
          " does not support eval — update: cargo install pfcl-lsp");
        return;
      }
      const ed = vscode.window.activeTextEditor;
      if (!ed || ed.document.languageId !== "pfcl") {
        vscode.window.showInformationMessage("Open a .pfcl document to evaluate.");
        return;
      }
      const sel = ed.selection;
      const params = sel && !sel.isEmpty
        ? { text: ed.document.getText(sel) }
        : { uri: ed.document.uri.toString() };
      const r = await client.sendRequest("pfcl/eval", params);
      if (r && r.value !== undefined) {
        evalOut.appendLine("= " + r.value);
        vscode.window.showInformationMessage("PFCL: " + r.value);
      } else if (r && r.budgetExhausted) {
        evalOut.appendLine("! budget exhausted: " + r.message);
        vscode.window.showWarningMessage("PFCL: budget exhausted — " + r.message);
      } else if (r && r.error) {
        evalOut.appendLine("! " + r.error.stage + " error: " + r.error.message);
        vscode.window.showWarningMessage(
          "PFCL " + r.error.stage + " error: " + r.error.message.split("\n")[0]);
      } else {
        evalOut.appendLine("! unexpected response: " + JSON.stringify(r));
      }
    }));
}

function deactivate() {
  return client ? client.stop() : undefined;
}

module.exports = { activate, deactivate };
