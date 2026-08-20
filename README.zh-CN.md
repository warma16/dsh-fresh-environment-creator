# dsh-fresh-environment-creator （dsh 新鲜隔离环境生成器）

一条命令，为 Agent 实验与插件开发拉起一个干净、完全隔离的 dsh profile。

---

## 为什么做这件事

做 Agent 实验，最怕的不是「它不行」，而是「它不干净」：上一场实验留下的技能、会话、凭据、workspace
悄悄混进来，让结果无法归因。做插件开发同理——你要的是一个纯净、可预期的起点，而不是被全局设置和
用户技能污染过的环境。

所以我们想做这样一件事：把「隔离沙箱」变成一件顺手、一致、随手可得的事，让每个人都能从同一个干净
底盘出发，去做实验、去写插件。这个工具就是第一步。

---

## 它能做什么

dsh-fresh <name> 生成一个与参考 profile profiles/arktrans-exp 完全同构的全新 dsh profile，做到五个
「只属于自己」：

1. settings.yaml 与 .credentials.yaml 只读本 profile 自己的文档（不再共享全局一份）；
2. workspace、消息反馈、投影缓存只落在本 profile 的 storages 目录；
3. 会话日志只落在本 profile 的 sessions 目录（别的 profile 的会话不会涌进来）；
4. 技能目录为空：注入 code-noskill 预设（web 模式下唯一真正生效的技能抑制层）；
5. WebUI 端口可独立指定（默认 5000，仍可被 --port 覆盖）。

全部改动都只作用于该 profile，不碰任何全局设置。

---

## 用 npx 直接运行（无需安装）

包发布到 npm registry 后，可以不用任何安装步骤直接运行——npx 首次会自动下载，然后把新 profile
写进真实 $DSH_HOME：

    npx -y @ocero/dsh-fresh-environment-creator my-sandbox
    npx -y @ocero/dsh-fresh-environment-creator --help

本地未发布前，可先 npm link（之后用 dsh-fresh 命令）或直接跑入口：

    npm link
    dsh-fresh my-sandbox


## 快速开始

需要 Node >= 18：

    npm install        # 或 pnpm install
    npm link           # 暴露 dsh-fresh 命令

创建一个隔离 profile（会写到真实 $DSH_HOME 下，让 dsh 能识别）：

    dsh-fresh my-sandbox
    dsh --profile my-sandbox --dump-config
    dsh --profile my-sandbox

---

## 生成结构

    $DSH_HOME/profiles/<name>/
    ├── cordis.yml          空组合根（整套组合由 patch 层构成）
    ├── cordis.patch.yml    按 id 的 profile 级覆盖层
    ├── settings.yaml       profile 级用户设置（含默认 agent 预设）
    ├── .credentials.yaml   profile 级凭据（填入你的密钥）
    ├── package.json        清单：dsh.profile.bundles
    ├── pnpm-workspace.yaml pnpm 安装根（nodeLinker: hoisted）
    ├── storages/           隔离的 workspace / 反馈 / 投影缓存
    └── sessions/           隔离的会话日志

    $DSH_HOME/.agent-presets/code-noskill/
    ├── agent.cordis.yml    Code-Mode 预设（skill 行已禁用）
    └── preset.yml

---

## 隔离为什么生效

dsh 有三个容易混为一谈的配置平面：

| 平面 | 文件 | 关键点 |
| --- | --- | --- |
| Bundle / 组合 | cordis.patch.yml | 每个 profile 独立的按 id 覆盖层 |
| 用户设置 | settings.yaml、.credentials.yaml | 默认全局共享，需 patch 改到本 profile |
| 技能注入 | web-app bundle + agent presets | web 模式下技能 100% 来自 preset 层 |

两个最大的坑，本工具直接帮你绕开：

- profile 自己的 settings / credentials 是死文件：除非在 cordis.patch.yml 里把 settings、credentials
  提供方的 path 指到本 profile 文档，否则读的是全局那份。
- 在宿主层禁用 skill-filesystem 没用（web 模式）：技能注册在自己 preset 的 scope 层。真正的开关是
  code-noskill 预设（其 agent.cordis.yml 里 skill 行 disabled）并被设为默认。

---

## dsh 如何识别 profile

dsh 只在 $DSH_HOME/profiles/<name>/package.json 存在时加载自定义 profile；否则只认内置模板名，
未知名字会报 "profile ... does not exist"。因此要用默认 --dsh-home 运行（写进真实 ~/.dsh）。

默认 bundle（@deepseek-ai/dsh-base、@deepseek-ai/dsh-web-app）是 in-box，会从 dsh 安装目录解析，
无需 profile 内 pnpm install；只有第三方 bundle（如 @ocero-plugin/harmony-validate）才需要装进
profile。

---

## 参数

    dsh-fresh <name> [options]
      --dsh-home <path>           DSH home（默认 $DSH_HOME 或 ~/.dsh）
      --bundles a,b,c             bundle 列表（默认 dsh-base,dsh-web-app）
      --preset <name>             要安装并设为默认的 no-skill 预设（默认 code-noskill）
      --no-preset                 不安设任何自定义默认预设
      --host-skills / --no-host-skills  是否加宿主层技能禁用（默认加）
      --web / --no-web            是否加 webserver 端口覆盖（默认加）
      --port <n>                  WebUI 端口（默认 5000）
      --model provider:model      默认模型（默认 deepseek-official:deepseek-v4-pro）
      --credential K=V            写入一条字面凭据（可重复）
      --credential-env K=ENVVAR   从当前环境变量写一条凭据（可重复）
      --install                   写完 profile 后在其中运行 pnpm install
      --force                     覆盖已存在的 profile 目录
      --dry-run                   只打印将生成的文件，不写盘
      -h, --help                  显示帮助

---

## 程序化调用

    import { createProfile } from "@ocero/dsh-fresh-environment-creator";

    const report = await createProfile({
      name: "my-sandbox",
      dshHome: process.env.DSH_HOME,
      credentials: { DEEPSEEK_API_KEY: "sk-..." },
      dryRun: true,   // 仅预览；去掉则实际写入
    });
    console.log(report.dir);

---

## 验证

    dsh --profile my-sandbox --dump-config   # 组合层：确认 patch 已合入（!!js 未求值属正常）

改动全部需要重启进程后，并开一个全新会话才生效；旧会话历史里的技能目录不会消失。

---

## 测试

    npm test    # node --test（只往系统临时目录写入）

---

## 一起的路

这个工具是「人人都能有一致好环境去实验和写插件」的第一步。它刻意保持小、无依赖、可复现；后续可以
自然生长：模板预设库、插件 bundle 快速注入、按实验一键打包 / 复现环境等。

如果你也在为某个实验或插件开一个独立沙箱，欢迎直接用它，也欢迎把「你觉得还缺的沙箱能力」带回来。
