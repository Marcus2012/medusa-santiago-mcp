const ts = require("typescript")

// Compile test sources with the installed TypeScript compiler. This avoids
// native SWC materialization outside the workspace on restricted Windows hosts.
module.exports = {
  process(source, filename) {
    const result = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: {
        target: ts.ScriptTarget.ES2021,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        sourceMap: true,
      },
    })
    return { code: result.outputText, map: result.sourceMapText }
  },
}
