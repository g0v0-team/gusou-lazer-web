export const homePage = {
  hero: {
    tagline: '自由开放的节奏体验',
    descriptionPrefix: 'g0v0! 是一个自由开放的节奏游戏服务器，',
    descriptionHighlight: '支持 stable 和 lazer 双客户端',
    descriptionSuffix: '及 RX/AP pp 计算，旨在提供更自由的节奏体验。',
    statusOperational: '服务正常运行中',
    statusCommunity: '加入 QQ / Discord 社区获取支持与更新',
    joinCta: '快来加入',
    viewProfile: '查看资料',
    viewRankings: '查看排行榜',
    register: '注册',
    login: '登录',
    featuresTitle: '功能特色',
    featuresSubtitle: '探索我们为您提供的丰富功能和特色服务',
    featuresPrev: '上一个特性',
    featuresNext: '下一个特性',
    featuresGoTo: '第 {{current}} 项，共 {{total}} 项',
    featuresExpand: '查看说明',
    featuresCollapse: '收起说明',
    featuresDetailsLabel: '更多说明',
    community: {
      qq: 'QQ群',
      discord: 'Discord',
      github: 'GitHub',
      discordTag: '咕哦!',
    },
  },

  features: {
    items: {
      crossPlatform: {
        title: '跨平台支持',
        content: 'g0v0! 支持多种桌面与移动平台，细致的底层优化让您能在不同设备上都能流畅享受游戏。',
        imageAlt: '跨平台支持',
        details: {
          clients: 'Windows、macOS、Linux、Android 与 iOS 都有对应的客户端与安装指引。',
          framework: 'g0v0! 对底层框架的图形渲染、音频处理、网络通信进行了优化，更佳体验只为你。',
        },
        actions: {
          install: '开始安装',
        },
      },
      beatmapMirror: {
        title: '谱面加速下载',
        content: '我们使用了多种谱面镜像源加速服务，并支持自动检测可用性与智能切换，谱面下载不烧心！',
        imageAlt: '谱面加速下载',
        details: {
          mirrors: '多个镜像源会自动测速，优先返回当前网络下最快的节点。',
        },
      },
      community: {
        title: '活跃的社区支持',
        content: '我们拥有活跃的官方 QQ 社群和 Discord 服务器，炫耀成绩、求助建议、聊天吹水都可以！',
        imageAlt: '活跃的社区支持',
        details: {
          channels: '官方 QQ 群与 Discord 频道同步公告，维护与更新信息第一时间发布。',
          maintainer: '维护者社群长期在线，遇到问题时可以直接反馈，处理往往会更快。',
        },
        actions: {
          qq: '加入 QQ 群',
          discord: 'Discord 频道',
        },
      },
      customization: {
        title: '极致客制化',
        content: '我们支持随意改名，上传自定义头图，以及创建花哨的个人简介和签名，在这里充分发挥您的想象力',
        imageAlt: '最强客制化',
        details: {
          profile: '头像、头图、个人简介、签名与主题色都可以自行上传和调整。',
          client: '传统风格 UI、定制主题背景与主题歌...更多设置可在 g0v0! 客户端探索。',
        },
      },
      developerApi: {
        title: '全开发者友好',
        content: '我们的服务端提供开放自由、文档详尽的 v1/v2 API 接口。“人类 API”用不了？别担心，我们都为您考虑好了。',
        imageAlt: '全开发者友好',
        details: {
          rest: 'v1 与 v2 两版 REST 接口，覆盖各种常见场景。',
          openapi: '提供完整的 OpenAPI 描述，可直接生成客户端或联调用的桩代码。',
          yolo: '字面上的开放自由，没有奇奇怪怪的限制。就算是 AI Agent 也可以用！',
        },
        actions: {
          docs: '查看后端文档',
        },
      },
      openSource: {
        title: '开源开放',
        content: '服务端/客户端全部开源免费，代码透明。服务端还提供了插件支持，可通过插件来扩充服务端能力。',
        imageAlt: '开源开放',
        actions: {
          org: '查看我们的 GitHub 组织',
          plugins: '插件开发文档',
        },
      },
      rulesetLeaderboard: {
        title: '规则集进榜',
        content: '我们支持自定义 Ruleset 模式的分数计算、成绩上传与排行榜。“小众”模式不再小众！',
        imageAlt: '规则集进榜',
        details: {
          score: '自定义 Ruleset 的成绩同样进入 pp 计算与排行榜。',
          compat: '兼容 lazer 的 Ruleset 接口，客户端无需额外改动。',
        },
        actions: {
          rulesets: '查看咕服定制 Ruleset',
        },
      },
      userBeatmaps: {
        title: '用户谱面提交',
        content: '我们允许您提交自制的谱面或在官方服务器中无法计算 pp 的未上榜谱面并通过审核（开发中）',
        imageAlt: '用户谱面提交',
        details: {
          submit: '自制谱面与官方未上榜谱面都可以提交审核。',
          review: '审核通过后即可计算 pp 并参与排行（开发中）。',
        },
      },
    },
  },
} as const;
