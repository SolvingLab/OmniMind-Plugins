// 产品改名的清单：OmniMind → SailX。
// 这是从桌面主仓库带过来的同一套工具（core.mjs、rename.mjs），本文件里的 RULES 是其中 OmniMind → SailX 的那部分，逐字相同，不要改；
// 本仓库自己的事只写在 FROZEN_TREES、FROZEN_EXCEPT、KEPT 里。改名合并、各分支跟上之后，整个目录删除。
//
// 本目录自身不参与改名（见 FROZEN_TREES），所以这里可以照写旧名。

/** 旧名的任意大小写写法；用来判断一个文件、一段路径还有没有要处理的东西。 */
export const OLD_NAME = /omnimind/i;

/**
 * 替换规则，按顺序执行，大小写敏感。前面是不能交给通用规则的特例，后面是通用规则。
 * OmniMind 的五种大小写各有去处：`omniMind` 与 `omnimind` 在代码里并存（如 omniMindAccount / omnimindAccount），
 * 映射到同一个写法会撞名，所以分别落到 `sailX` 与 `sailx`。
 */
export const RULES = [
  // 英文冠词：an OmniMind… → a SailX…
  [/\b([Aa])n (?=OmniMind)/g, "$1 "],
  // 下面几条的 (\\*) 接住写在正则里的转义点（dev\.omnimind\.app），替换时原样带回。
  // 应用 ID 换到自己的域名下。旧的 dev.omnimind.* 对应一个不属于我们的域名。
  [/dev(\\*)\.omnimind\1\.app/g, "cn$1.piailab$1.sailx"],
  [/dev(\\*)\.omnimind\1\.mobile/g, "cn$1.piailab$1.sailx$1.mobile"],
  // 未打包的 Windows 开发态原来就用 cn.piailab.*，不加后缀会和新的正式应用 ID 撞上。
  [/cn(\\*)\.piailab\1\.omnimind/g, "cn$1.piailab$1.sailx$1.unpackaged"],
  // 远程主机上的系统服务标签。
  [/com(\\*)\.omnimind\1\.server/g, "cn$1.piailab$1.sailx$1.server"],
  // 「V2」是相对旧仓库 V1 说的，新名字不带：仓库 OmniMind-V2 → SailX、OmniMind-V2-Mobile → SailX-Mobile，
  // 指向仓库检出的变量 OMNIMIND_V2_DIR → SAILX_DIR。V1 是另一个产品，见 KEPT。
  [/OmniMind[- ]V2(?![0-9A-Za-z])/g, "SailX"],
  [/OMNIMIND_V2(?=_)/g, "SAILX"],
  [/omnimind-v2(?![0-9a-z])/g, "sailx"],
  [/OMNIMIND/g, "SAILX"],
  [/OmniMind/g, "SailX"],
  [/Omnimind/g, "Sailx"],
  [/omniMind/g, "sailX"],
  [/omnimind/g, "sailx"],
];

/**
 * 整棵不动的目录或文件（前缀匹配）：内容和路径都保持原样。只放历史记录、证据存档、
 * 被校验值钉住不能改字的文件（如已经应用过的数据库迁移）、从别的仓库原样带入的副本。每条写明原因。
 */
export const FROZEN_TREES = [
  { prefix: "scripts/brand-rename/", why: "改名清单和脚本自己" },
  {
    prefix: "plugins/context7/INSTALL.txt",
    why: "context7 当初导入时的安装步骤记录，里面的目录和插件 ID 是当时的原文",
  },
  {
    prefix: "plugins/context7/SOURCE.json",
    why: "context7 的来源记录，install 一节是当时的导入步骤原文",
  },
  {
    prefix: "plugins/context7/recipe.json",
    why: "context7 当初导入用的配方记录，路径和插件 ID 是当时的原文",
  },
];

/** 冻结目录里仍要跟着改的现行文件。 */
export const FROZEN_EXCEPT = [];

/** 内容不按文本处理的文件（只看扩展名；这些文件的路径仍然会改名）。 */
export const BINARY_EXTENSIONS = new Set(
  (
    ".png .jpg .jpeg .gif .webp .ico .icns .bmp .tif .tiff .avif .woff .woff2 .ttf .otf .eot " +
    ".zip .gz .tgz .br .xz .7z .tar .pdf .mp3 .mp4 .mov .wav .ogg .webm .wasm .node .exe .dll .so " +
    ".dylib .a .lib .bin .traineddata .db .sqlite .p12 .crt .keychain-db"
  ).split(" "),
);

/** 暂时保留的旧名。这次一次切完，保持为空；core.mjs 需要这个导出。 */
export const HELD = [];

/**
 * 永久保留的旧名：指的是别的东西，或者是历史，或者是改了会让已有数据读不出来的格式标记。
 * 一条是 { why, forms }：forms 里每一项是一个正则，或者 { files: [改名后的路径…], pattern } 表示只在这几个文件里才算数。
 * 尽量窄：只盖住确实要留的那几个字，不要盖住整行。
 */
export const KEPT = [
  {
    why: "来源记录：图标当初从哪个仓库的哪个路径原样拷来（latex、ssh-remote-ops 的 SOURCE.json 和 icon-NOTICE.md），写的是那个仓库当时的路径",
    forms: [
      /omnimind\/packages\/desktop\/src\/renderer\/public\/material-icons\//g,
      /omnimind\/liscence\/THIRD-PARTY-NOTICES\.md/g,
    ],
  },
  {
    why: "README 末尾 2026-10-10 验收记录里引用的提交说明，是当时的原文",
    forms: [{ files: ["README.md"], pattern: /feat: bootstrap OmniMind-Plugins aggregator/g }],
  },
];
