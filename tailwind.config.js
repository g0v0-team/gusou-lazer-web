/**
 * 以 CSS 变量为来源的颜色，Tailwind 无法解析 `var(--x, #hex)` 的透明度，
 * 因此用函数式颜色定义：带 `/20` 修饰符时输出 color-mix，不带时保持纯变量引用。
 * @param {string} variable
 * @param {string} fallback
 */
const themeColor = (variable, fallback) => {
  return ({ opacityValue }) => {
    const color = `var(${variable}, ${fallback})`;
    if (opacityValue === undefined) return color;

    const raw = String(opacityValue);
    const percent = raw.endsWith('%') ? raw : `calc(${raw} * 100%)`;
    return `color-mix(in srgb, ${color} ${percent}, transparent)`;
  };
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    screens: {
      xs: '475px',
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        /* ---------- 语义层（唯一推荐用法） ---------- */
        page: 'var(--page)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        'surface-3': 'var(--surface-3)',
        elevated: 'var(--surface-elevated)',
        raised: 'var(--surface-raised)',
        line: 'var(--line)',
        'line-strong': 'var(--line-strong)',
        fg: 'var(--fg)',
        'fg-muted': 'var(--fg-muted)',
        'fg-subtle': 'var(--fg-subtle)',
        accent: themeColor('--accent', '#5CA9E5'),
        'accent-hover': 'var(--accent-hover)',
        'accent-solid': themeColor('--accent-solid', '#5CA9E5'),
        'accent-solid-hover': 'var(--accent-solid-hover)',
        'accent-soft': 'var(--accent-soft)',
        'accent-soft-strong': 'var(--accent-soft-strong)',
        'accent-fg': 'var(--fg-on-accent)',
        success: 'var(--success)',
        warning: 'var(--warning)',
        danger: 'var(--danger)',
        'danger-soft': 'var(--danger-soft)',
        'danger-fg': 'var(--fg-on-danger)',
        'medal-1': 'var(--medal-1)',
        'medal-2': 'var(--medal-2)',
        'medal-3': 'var(--medal-3)',

        /* ---------- 个人色（仅头像环 / 个人页 hero / 图表） ---------- */
        'profile-color': themeColor('--profile-color', '#5CA9E5'),

        /* ---------- 旧名兼容：全部收口到强调色，不再各自为政 ----------
         * --osu-pink 曾经被 JS 覆写成用户个人色，导致"品牌色是变量"；
         * 现在它只是 --accent-solid 的别名，个人色请用 bg-profile-color。 */
        'osu-pink': themeColor('--accent-solid', '#5CA9E5'),
        'osu-blue': themeColor('--accent', '#5CA9E5'),
        'osu-purple': themeColor('--accent', '#5CA9E5'),
        primary: themeColor('--accent-solid', '#5CA9E5'),
        secondary: themeColor('--accent', '#5CA9E5'),

        /* ---------- 旧语义名（指向 tokens.css 里的 legacy 别名） ---------- */
        'bg-primary': 'var(--bg-primary)',
        'bg-secondary': 'var(--bg-secondary)',
        'text-primary': 'var(--text-primary)',
        'text-secondary': 'var(--text-secondary)',
        'text-muted': 'var(--text-muted)',
        'border-color': 'var(--border-color)',
        'border-hover': 'var(--border-hover)',
        'card-bg': 'var(--card-bg)',
        'card-bg-hover': 'var(--card-bg-hover)',
        'btn-bg': 'var(--btn-bg)',
        'btn-bg-hover': 'var(--btn-bg-hover)',
        'float-panel-bg': 'var(--float-panel-bg)',
      },
      backgroundColor: {
        card: 'var(--card-bg)',
        'card-hover': 'var(--card-bg-hover)',
        'float-panel': 'var(--float-panel-bg)',
        navbar: 'var(--navbar-bg)',
      },
      borderColor: {
        default: 'var(--border-color)',
        hover: 'var(--border-hover)',
      },
      /* 圆角：7 阶收敛到 3 档 + pill。改尺度而非改调用点，
       * 存量 rounded-xl / 2xl 自动落到 14px，无需批量替换。 */
      borderRadius: {
        none: '0',
        xs: '4px',
        sm: '6px',
        DEFAULT: '8px',
        md: '10px',
        lg: '12px',
        xl: '14px',
        '2xl': '14px',
        '3xl': '16px',
        full: '9999px',
      },
      /* 阴影：压成"贴近纸面"的一档，卡片靠边框分层，不再靠浮起 */
      boxShadow: {
        none: 'none',
        xs: '0 1px 1px rgba(10, 15, 20, 0.04)',
        sm: '0 1px 2px rgba(10, 15, 20, 0.05)',
        DEFAULT: '0 1px 3px rgba(10, 15, 20, 0.07)',
        md: '0 2px 6px rgba(10, 15, 20, 0.07)',
        lg: '0 4px 12px rgba(10, 15, 20, 0.08)',
        xl: '0 6px 18px rgba(10, 15, 20, 0.09)',
        '2xl': '0 10px 28px rgba(10, 15, 20, 0.1)',
        inner: 'inset 0 1px 2px rgba(10, 15, 20, 0.06)',
      },
      maxWidth: {
        wide: '1280px',
        default: '1120px',
        narrow: '768px',
        prose: '448px',
      },
      height: {
        nav: 'var(--h-nav)',
      },
      /* 层叠：新代码只用这六档，不要再写 z-[9999] */
      zIndex: {
        nav: 'var(--z-nav)',
        pop: 'var(--z-pop)',
        overlay: 'var(--z-overlay)',
        modal: 'var(--z-modal)',
        toast: 'var(--z-toast)',
        tooltip: 'var(--z-tooltip)',
      },
      padding: {
        nav: 'var(--h-nav)',
      },
      margin: {
        nav: 'var(--h-nav)',
      },
      fontSize: {
        /* 最小可读字号；低于 11px 不再提供档位 */
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      transitionTimingFunction: {
        design: 'cubic-bezier(0.2, 0, 0.2, 1)',
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
