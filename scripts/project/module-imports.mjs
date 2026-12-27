import { parse } from "acorn";
const forbidden = new Set([
  "WebAssembly",
  "require",
  "process",
  "Buffer",
  "window",
  "document",
  "globalThis",
]);
export function moduleImports(file, src) {
  const ast = parse(src, {
    ecmaVersion: "latest",
    sourceType: "module",
    onToken(token) {
      if (token.type.label === "name" && forbidden.has(token.value))
        throw new Error(
          `Forbidden runtime identifier ${token.value} in ${file}`,
        );
      if (
        (token.type.label === "string" || token.type.label === "template") &&
        /\.wasm\b/i.test(token.value)
      )
        throw new Error(`WASM resource in ${file}`);
    },
  });
  const imports = [];
  function visit(node) {
    if (node.type === "ImportExpression")
      throw new Error(`Dynamic import in ${file}`);
    if (
      node.type === "ImportDeclaration" ||
      node.type === "ExportAllDeclaration" ||
      node.type === "ExportNamedDeclaration"
    ) {
      if (node.source) imports.push(node.source.value);
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) visit(item);
      } else if (child?.type) visit(child);
    }
  }
  visit(ast);
  return imports;
}
