// Reads the `--ds-*` declarations of the rule whose selector is exactly
// `selector`, keyed without the `--ds-` prefix.
export function readCssVars(
  css: string,
  selector: string,
): Record<string, string> {
  const rule = /([^{}]+)\{([^{}]*)\}/g;
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const match of withoutComments.matchAll(rule)) {
    if (match[1].trim() !== selector) continue;
    const vars: Record<string, string> = {};
    for (const decl of match[2].matchAll(/--ds-([\w-]+)\s*:\s*([^;]+);/g)) {
      vars[decl[1]] = decl[2].trim();
    }
    return vars;
  }
  return {};
}
