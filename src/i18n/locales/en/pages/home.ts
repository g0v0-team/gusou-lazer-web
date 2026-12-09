export const homePage = {
  hero: {
    tagline: 'A free and open rhythm experience',
    descriptionPrefix: 'g0v0! is a free and open rhythm game server with ',
    descriptionHighlight: 'support for both stable and lazer clients',
    descriptionSuffix: ' and RX/AP pp calculation, designed to offer a freer rhythm experience.',
    statusOperational: 'All services are operational',
    statusCommunity: 'Join our QQ / Discord community for support and updates',
    joinCta: 'Join Now',
    viewProfile: 'View profile',
    viewRankings: 'View rankings',
    register: 'Sign up',
    login: 'Sign in',
    featuresTitle: 'Feature highlights',
    featuresSubtitle: 'Discover the rich features and services we provide for you',
    featuresPrev: 'Previous feature',
    featuresNext: 'Next feature',
    featuresGoTo: 'Feature {{current}} of {{total}}',
    featuresExpand: 'See details',
    featuresCollapse: 'Hide details',
    featuresDetailsLabel: 'More details',
    community: {
      qq: 'QQ Group',
      discord: 'Discord',
      github: 'GitHub',
      discordTag: 'g0v0!',
    },
  },

  features: {
    items: {
      crossPlatform: {
        title: 'Cross-platform support',
        content:
          'g0v0! supports multiple desktop and mobile platforms. Thanks to dedicated framework optimizations, you can enjoy the game across your devices smoothly.',
        imageAlt: 'Cross-platform support',
        details: {
          clients: 'Clients and setup guides for Windows, macOS, Linux, Android and iOS.',
          framework:
            'Optimized graphics, audio and networking for the g0v0! framework. Better experience, just for you.',
        },
        actions: {
          install: 'Get started',
        },
      },
      beatmapMirror: {
        title: 'Faster beatmap downloads',
        content:
          'We use multiple beatmap mirror services with automatic availability detection and smart switching. No more endless waiting!',
        imageAlt: 'Faster beatmap downloads',
        details: {
          mirrors: 'Mirrors are speed-tested automatically and the fastest node is used.',
        },
      },
      community: {
        title: 'Active community support',
        content:
          'Our official QQ group and Discord server provide the perfect place to ask for help, share highlights, or just hang around.',
        imageAlt: 'Active community support',
        details: {
          channels:
            'Announcements are mirrored between the official QQ group and Discord. Grab maintenance notes and new updates right away.',
          maintainer: 'Feel free to contact maintainers directly. They are usually online and will respond quickly.',
        },
        actions: {
          qq: 'Join the QQ group',
          discord: 'Discord server',
        },
      },
      customization: {
        title: 'Ultimate customization',
        content:
          'Freely change your username, upload custom banners, and create a dazzling profile and signature—let your creativity run wild.',
        imageAlt: 'Ultimate customization',
        details: {
          profile: 'Avatar, cover, bio, signature and accent colour are all yours to tune.',
          client: 'Legacy style UI, custom background and theme music... More customizations inside the g0v0! client.',
        },
      },
      developerApi: {
        title: 'All developer friendly',
        content:
          'Our server provides open and well-documented v1/v2 APIs for everyone. Rejected by "human" APIs? No worries, we always have you covered.',
        imageAlt: 'All developer friendly',
        details: {
          rest: 'v1 and v2 REST endpoints for all kinds of common use cases.',
          openapi: 'Fully described in OpenAPI, so clients and fixtures can be generated.',
          yolo: 'Literally free and open, no confusing restrictions. AI agents are welcome!',
        },
        actions: {
          docs: 'View backend document',
        },
      },
      openSource: {
        title: 'Open and transparent',
        content:
          'Both the server and client are open source. The server also provides plugin support so you can extend it with plugins.',
        imageAlt: 'Open and transparent',
        actions: {
          org: 'View our GitHub organization',
          plugins: 'Plugin development docs',
        },
      },
      rulesetLeaderboard: {
        title: 'Ruleset leaderboards',
        content:
          'We support custom ruleset score calculations, submissions plus robust leaderboard support. You no longer play alone!',
        imageAlt: 'Ruleset leaderboards',
        details: {
          score: 'Scores from custom rulesets feed into pp calculation and the rankings.',
          compat: 'Compatible with the lazer ruleset interface — no client changes needed.',
        },
        actions: {
          rulesets: 'View g0v0! custom rulesets',
        },
      },
      userBeatmaps: {
        title: 'User-submitted beatmaps',
        content:
          'Submit your own beatmaps or ranked-ineligible maps from the official server and get them approved here (in development).',
        imageAlt: 'User-submitted beatmaps',
        details: {
          submit: 'Submit your own maps or official ones that never made the leaderboard.',
          review: 'Once approved they count for pp and rankings (in progress).',
        },
      },
    },
  },
} as const;
