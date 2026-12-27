#!/usr/bin/env node
// 按 manifest.mjs 把仓库里的旧名改成新名：文件内容和路径一起改。
//
// 用法：
//   node scripts/brand-rename/rename.mjs                 只统计，不动文件
//   node scripts/brand-rename/rename.mjs --write         真的改
//   node scripts/brand-rename/rename.mjs --report <文件>  另把明细（每种保留写法命中多少、读不了的文件）写成 JSON
//
// 只处理 git 已跟踪的文件，改完由脚本自己暂存（不要再 git add -A：忽略规则里的名字也改了，
// 本机原来被忽略的目录会被一起加进去）。本机被忽略的同名目录和文件（如项目里的配置目录、开发缓存）顺手改名，不进提交。
// 结果只由「当前已跟踪的文件 + manifest」决定，同一份输入跑几次结果都一样；改完再跑一次应当是零改动。
// 所以整份输出不用逐个文件审：检出某个脚本生成的提交的前一个提交，用那里的脚本重跑，得到的树应当和它逐字节相同。
// 这样的提交登记在 follow.mjs 里，别的分支靠它跟上。
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PROTECTED, isBinary, isFrozen, transform, transformPath } from "./core.mjs";
import { OLD_NAME } from "./manifest.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
function decodeText(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(buffer);
  } catch {
    return null;
  }
}

function main(argv) {
  const write = argv.includes("--write");
  const reportAt = argv.includes("--report") ? argv[argv.indexOf("--report") + 1] : null;
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, maxBuffer: 1 << 28 })
    .toString("utf8")
    .split("\0")
    .filter(Boolean);

  // 本机被忽略的条目要在忽略规则被改写之前列出来；整个被忽略的目录只列目录本身。
  const ignoredLocal = write
    ? execFileSync(
        "git",
        ["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"],
        { cwd: ROOT, maxBuffer: 1 << 28 },
      )
        .toString("utf8")
        .split("\0")
        .filter(Boolean)
        .map((path) => path.replace(/\/$/, ""))
        .filter((path) => !isFrozen(path))
    : [];

  const hits = new Map();
  const unreadable = [];
  const contentChanges = [];
  const moves = [];
  for (const path of tracked) {
    if (isFrozen(path)) continue;
    const nextPath = transform(path, null, hits); // 路径里的命中也计数：有的写法只出现在文件名里
    if (nextPath !== path) moves.push([path, nextPath]);
    if (isBinary(path)) continue;
    const absolute = join(ROOT, path);
    if (!existsSync(absolute)) continue; // 工作区里已删除、还没提交的文件
    const buffer = readFileSync(absolute);
    const text = decodeText(buffer);
    if (text === null) {
      if (OLD_NAME.test(buffer.toString("latin1"))) unreadable.push(path);
      continue;
    }
    const next = transform(text, nextPath, hits);
    if (next !== text) contentChanges.push([path, next]);
  }

  if (write) {
    // 先改内容（此时文件还在旧路径），再挪路径。
    for (const [path, next] of contentChanges) writeFileSync(join(ROOT, path), next);
    // 目录整体改名，被忽略的内容（node_modules、构建产物、本机配置）跟着走，不留孤儿目录。
    // 由浅到深：处理到某一层时，它的上级已经是新名字。
    const directories = new Map();
    for (const [from, to] of moves) {
      const fromParts = from.split("/");
      const toParts = to.split("/");
      for (let depth = 1; depth < fromParts.length; depth += 1) {
        if (fromParts[depth - 1] === toParts[depth - 1]) continue;
        directories.set(fromParts.slice(0, depth).join("/"), [
          [...toParts.slice(0, depth - 1), fromParts[depth - 1]].join("/"),
          toParts.slice(0, depth).join("/"),
        ]);
      }
    }
    const byDepth = [...directories.values()].sort(
      (a, b) => a[1].split("/").length - b[1].split("/").length,
    );
    for (const [current, target] of byDepth) {
      if (existsSync(join(ROOT, target))) {
        throw new Error(`目录改名的目标已存在：${target}（来自 ${current}）。先清掉它再重跑。`);
      }
      renameSync(join(ROOT, current), join(ROOT, target));
    }
    for (const [from, to] of moves) {
      const fromName = from.slice(from.lastIndexOf("/") + 1);
      const toDirectory = to.includes("/") ? to.slice(0, to.lastIndexOf("/")) : "";
      const current = toDirectory ? `${toDirectory}/${fromName}` : fromName;
      if (current === to || !existsSync(join(ROOT, current))) continue;
      if (existsSync(join(ROOT, to))) throw new Error(`文件改名的目标已存在：${to}`);
      mkdirSync(dirname(join(ROOT, to)), { recursive: true });
      renameSync(join(ROOT, current), join(ROOT, to));
    }
    let localMoves = 0;
    for (const path of ignoredLocal) {
      const to = transformPath(path);
      const current = join(dirname(to), path.slice(path.lastIndexOf("/") + 1));
      if (join(current) === join(to) || !existsSync(join(ROOT, current))) continue;
      if (existsSync(join(ROOT, to))) continue; // 新名字已经有了：留给人看，不覆盖
      renameSync(join(ROOT, current), join(ROOT, to));
      localMoves += 1;
    }
    if (localMoves) console.log(`本机被忽略的同名目录和文件跟着改名：${localMoves} 个（不进提交）`);
    // 只暂存脚本自己动过的路径。-f：有几份文件是越过忽略规则强制跟踪的，不加会被当成删除。
    const touched = new Set(contentChanges.map(([path]) => transformPath(path)));
    for (const [from, to] of moves) touched.add(from).add(to);
    if (touched.size) {
      execFileSync("git", ["add", "-A", "-f", "--pathspec-from-file=-", "--pathspec-file-nul"], {
        cwd: ROOT,
        input: [...touched].join("\0"),
        env: { ...process.env, GIT_LITERAL_PATHSPECS: "1" },
        maxBuffer: 1 << 28,
      });
    }
  }

  console.log(
    `${write ? "已改" : "将改（没加 --write，未动文件）"}：内容 ${contentChanges.length} 个文件，路径 ${moves.length} 个文件`,
  );
  const forms = PROTECTED.map(({ id, group, pattern, files }) => ({
    group,
    pattern: String(pattern),
    files,
    count: hits.get(id) ?? 0,
  }));
  for (const [group, entries] of Object.entries(Object.groupBy(forms, (form) => form.group))) {
    console.log(`  保留 ${group}：${entries.reduce((sum, form) => sum + form.count, 0)} 处`);
  }
  // 一处都没命中的写法已经没用了（对端切完，或者当初登记的地方已经删掉），留着只会让清单越来越难读。
  for (const form of forms.filter((form) => form.count === 0)) {
    console.log(`  没有命中、该从清单里删掉：${form.group} ${form.pattern}`);
  }
  if (unreadable.length)
    console.log(`  含旧名但不是 UTF-8 文本、未处理内容：${unreadable.length} 个文件`);
  if (reportAt) {
    writeFileSync(
      reportAt,
      JSON.stringify({ contentFiles: contentChanges.length, moves, forms, unreadable }, null, 2),
    );
  }
  return 0;
}

process.exit(main(process.argv.slice(2)));
