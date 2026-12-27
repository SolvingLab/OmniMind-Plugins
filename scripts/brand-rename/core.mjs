// 改名的判定与替换：改名脚本（rename.mjs）和防回潮检查（scripts/check-brand-names.mjs）共用这一份。
import { extname } from "node:path";

import {
  BINARY_EXTENSIONS,
  FROZEN_EXCEPT,
  FROZEN_TREES,
  HELD,
  KEPT,
  OLD_NAME,
  RULES,
} from "./manifest.mjs";

// 占位符的两个边界用私有区字符：替换规则碰不到；每次挑正文里没出现过的，所以不会和正文撞上。
function unusedChar(text) {
  let code = 0xe000;
  while (text.includes(String.fromCharCode(code))) code += 1;
  return String.fromCharCode(code);
}

/** 清单里要保留的每一种写法，摊平成一条条：{ id, group, pattern, files? }。 */
export const PROTECTED = [...KEPT.map((entry) => ({ ...entry, group: "kept" })), ...HELD].flatMap(
  ({ group, forms }, index) =>
    forms.map((form, formIndex) => ({
      id: `${group}#${index}.${formIndex}`,
      group,
      ...(form instanceof RegExp ? { pattern: form } : form),
    })),
);

function applyRules(text) {
  let result = text;
  for (const [pattern, replacement] of RULES) result = result.replace(pattern, replacement);
  return result;
}

/**
 * 先把要保留的写法换成占位符，跑完替换规则再换回来。
 * path 是文件改名后的路径，只用来判断限文件的写法适不适用；传 null 表示只用不限文件的写法。
 */
export function transform(text, path, hits) {
  if (!OLD_NAME.test(text)) return text;
  const open = unusedChar(text);
  const close = unusedChar(text + open);
  const saved = [];
  let masked = text;
  for (const { id, pattern, files } of PROTECTED) {
    if (files && !files.includes(path)) continue;
    masked = masked.replace(pattern, (match) => {
      if (!OLD_NAME.test(match)) return match;
      if (hits) hits.set(id, (hits.get(id) ?? 0) + 1);
      saved.push(match);
      return `${open}${saved.length - 1}${close}`;
    });
  }
  // 一段被保留的写法里可能套着更早保留的另一段（冻结目录的路径里带着 V1 的名字），还原时一层层展开。
  const placeholder = new RegExp(`${open}(\\d+)${close}`, "g");
  const restore = (part) => part.replace(placeholder, (_, index) => restore(saved[Number(index)]));
  return restore(applyRules(masked));
}

/** 路径只用不限文件的写法。 */
export const transformPath = (path) => transform(path, null);

const frozenExcept = new Set(FROZEN_EXCEPT);
export const isFrozen = (path) =>
  !frozenExcept.has(path) && FROZEN_TREES.some(({ prefix }) => path.startsWith(prefix));

/** 内容不按文本处理的文件（路径仍然会改名）。 */
export const isBinary = (path) => BINARY_EXTENSIONS.has(extname(path).toLowerCase());
