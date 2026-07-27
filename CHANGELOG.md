# Changelog

## 0.1.2

- "PFCL: Evaluate document or selection" command over the new
  pfcl/eval request: value, staged pipeline errors, and
  budget-exhaustion results in a PFCL Eval output channel.
- Capability negotiation: features gate on the server's
  initialize-time advertisement (capabilities.experimental.pfcl)
  and degrade to an update hint on older servers. Requires
  pfcl-lsp >= the workspace release carrying the advertisement for
  the new features; older servers keep diagnostics/completion/hover.

## 0.1.1

- Repository moved to its own home: github.com/vickov/pfcl-vscode.
- Packaging hygiene: .vscodeignore, CHANGELOG.

## 0.1.0

- Initial release. Thin client over pfcl-lsp: parse + resolve
  diagnostics as you type, catalog completion, hover with signature,
  description, kind, and hash. "PFCL: Find function by type" command
  (pfcl/findByType) with insert-at-cursor. TextMate grammar and
  language configuration for .pfcl files.
