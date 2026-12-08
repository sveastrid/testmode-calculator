// Shows typed input in textbook form: stacked fractions, raised exponents, root signs.
import { escapeHtml } from "../ui/dom.js";

const SYMBOLS = { pi: "π", Infinity: "∞", theta: "θ", lambda: "λ", mu: "μ", sigma: "σ", chi2: "χ²", Ans: "Ans" };
const OPS = { "*": "·", "-": "−", "<=": "≤", ">=": "≥", "!=": "≠", "==": "=" };
const FN_NAMES = { listToMatr: "List▸matr", matrToList: "Matr▸list", asin: "sin⁻¹", acos: "cos⁻¹", atan: "tan⁻¹", asinh: "sinh⁻¹", acosh: "cosh⁻¹", atanh: "tanh⁻¹", log10: "log", chi2pdf: "χ²pdf", chi2cdf: "χ²cdf", invChi2: "invχ²" };

/** Convert a math.js node tree to HTML. */
export function toHtml(node) {
  return render(node);
}

function wrap(html, cls) { return `<span class="${cls}">${html}</span>`; }
function paren(html) { return `<span class="pp">(</span>${html}<span class="pp">)</span>`; }
function strip(node) { return node && node.type === "ParenthesisNode" ? node.content : node; }

function render(node) {
  if (!node) return "";
  switch (node.type) {
    case "ConstantNode":
      if (typeof node.value === "string") return escapeHtml(`"${node.value}"`);
      if (node.value === Infinity) return "∞";
      return escapeHtml(String(node.value)).replace(/e\+?(-?\d+)$/i, "·10<sup>$1</sup>");
    case "SymbolNode":
      if (/^_M[A-J]$/.test(node.name)) return wrap(`[${node.name[2]}]`, "pv mat-name");
      return wrap(escapeHtml(SYMBOLS[node.name] ?? node.name), "pv");
    case "ParenthesisNode":
      return paren(render(node.content));
    case "OperatorNode":
      return renderOp(node);
    case "FunctionNode":
      return renderFn(node);
    case "ArrayNode":
      if (node.items.length && node.items.every((it) => it.type === "ArrayNode")) return "[" + node.items.map((r) => "[" + r.items.map(render).join(", ") + "]").join(", ") + "]";
      return "{" + node.items.map(render).join(", ") + "}";
    case "AssignmentNode":
      return `${render(node.object)}${node.index ? render(node.index) : ""} = ${render(node.value)}`;
    case "FunctionAssignmentNode":
      return `${escapeHtml(node.name)}(${node.params.map(escapeHtml).join(", ")}) = ${render(node.expr)}`;
    case "ConditionalNode":
      return `${render(node.condition)} ? ${render(node.trueExpr)} : ${render(node.falseExpr)}`;
    case "IndexNode":
      return "[" + node.dimensions.map(render).join(", ") + "]";
    case "AccessorNode":
      return render(node.object) + render(node.index);
    default:
      return escapeHtml(node.toString());
  }
}

function renderOp(node) {
  const [a, b] = node.args;
  if (node.fn === "unaryMinus") return "−" + render(a);
  if (node.fn === "unaryPlus") return "+" + render(a);
  if (node.op === "'") return render(a) + "ᵀ";
  const op0 = node.op.replace(/^\.(?=[*\/^])/, "");
  if (op0 === "/") {
    return `<span class="frac"><span class="num">${render(strip(a))}</span><span class="den">${render(strip(b))}</span></span>`;
  }
  if (op0 === "^") {
    return `${render(a)}<sup>${render(strip(b))}</sup>`;
  }
  if (node.op === "!") return render(a) + "!";
  if (node.op === "%" && node.args.length === 1) return render(a) + "%";
  if (op0 === "*" && node.implicit) return render(a) + render(b);
  const op = OPS[op0] ?? op0;
  if (node.args.length === 1) return escapeHtml(op) + render(a);
  return `${render(a)} ${escapeHtml(op)} ${render(b)}`;
}

function renderFn(node) {
  const name = node.fn?.name ?? node.name;
  const args = node.args;
  if (name === "sqrt" && args.length === 1) return `<span class="root">√<span class="rad">${render(strip(args[0]))}</span></span>`;
  if (name === "cbrt" && args.length === 1) return `<span class="root"><sup class="idx">3</sup>√<span class="rad">${render(strip(args[0]))}</span></span>`;
  if (name === "nthRoot" && args.length === 2) return `<span class="root"><sup class="idx">${render(args[1])}</sup>√<span class="rad">${render(strip(args[0]))}</span></span>`;
  if (name === "abs" && args.length === 1) return `|${render(args[0])}|`;
  if (name === "log" && args.length === 2) return `log<sub>${render(args[1])}</sub>${paren(render(args[0]))}`;
  if (name === "exp" && args.length === 1) return `e<sup>${render(args[0])}</sup>`;
  const shown = FN_NAMES[name] ?? name;
  return `<span class="fn">${escapeHtml(shown)}</span>${paren(args.map(render).join(", "))}`;
}
