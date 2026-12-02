import React from 'react';
import { useTranslation } from 'react-i18next';

interface HelpItem {
  /** 同时是 i18n key 的后半段：helpPanel.items.<id>.name / .desc */
  id: string;
  /** 标签写法，语言无关，所以留在代码里 */
  snippet: string;
  /** 只有一个词的描述时，用样式把它本身变成示例 */
  demoClass?: string;
}

interface HelpGroup {
  key: string;
  items: HelpItem[];
}

const HELP_GROUPS: HelpGroup[] = [
  {
    key: 'format',
    items: [
      { id: 'bold', snippet: '[b]…[/b]', demoClass: 'font-semibold text-text-secondary' },
      { id: 'italic', snippet: '[i]…[/i]', demoClass: 'italic' },
      { id: 'underline', snippet: '[u]…[/u]', demoClass: 'underline' },
      { id: 'strike', snippet: '[strike]…[/strike]', demoClass: 'line-through' },
      { id: 'spoiler', snippet: '[spoiler]…[/spoiler]' },
    ],
  },
  {
    key: 'color',
    items: [
      { id: 'color', snippet: '[color=…]…[/color]' },
      { id: 'size', snippet: '[size=150]…[/size]' },
    ],
  },
  {
    key: 'layout',
    items: [
      { id: 'centre', snippet: '[centre]…[/centre]' },
      { id: 'heading', snippet: '[heading]…[/heading]' },
      { id: 'quote', snippet: '[quote]…[/quote]' },
    ],
  },
  {
    key: 'list',
    items: [
      { id: 'list', snippet: '[list][*]…[/list]' },
      { id: 'listOrdered', snippet: '[list=1][*]…[/list]' },
    ],
  },
  {
    key: 'code',
    items: [
      { id: 'inlineCode', snippet: '[c]…[/c]' },
      { id: 'codeBlock', snippet: '[code]…[/code]' },
    ],
  },
  {
    key: 'media',
    items: [
      { id: 'url', snippet: '[url=…]…[/url]' },
      { id: 'profile', snippet: '[profile=…]…[/profile]' },
      { id: 'email', snippet: '[email=…]…[/email]' },
      { id: 'img', snippet: '[img]…[/img]' },
      { id: 'youtube', snippet: '[youtube]…[/youtube]' },
      { id: 'audio', snippet: '[audio]…[/audio]' },
    ],
  },
  {
    key: 'interactive',
    items: [
      { id: 'box', snippet: '[box=…]…[/box]' },
      { id: 'spoilerbox', snippet: '[spoilerbox]…[/spoilerbox]' },
      { id: 'notice', snippet: '[notice]…[/notice]' },
      { id: 'imagemap', snippet: '[imagemap]…[/imagemap]' },
    ],
  },
];

const TIP_KEYS = ['pairing', 'nesting', 'params', 'preview'] as const;

/**
 * 帮助页：完整的标签语法说明。
 *
 * 这里只讲「怎么写」，不做「点一下插入」——插入是工具栏的职责，
 * 混在一起会让这份清单既不好读、也不好用。
 */
const BBCodeHelpPanel: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <p className="text-sm leading-relaxed text-text-secondary">
        {t('profile.bbcodeEditor.helpPanel.intro')}
      </p>

      {HELP_GROUPS.map((group) => (
        <section key={group.key} className="space-y-0.5">
          <h3 className="px-1.5 pb-1 text-sm font-semibold tracking-[0.06em] text-text-secondary">
            {t(`profile.bbcodeEditor.helpPanel.groups.${group.key}`)}
          </h3>
          {group.items.map((item) => (
            <div
              key={item.id}
              className="rounded-lg px-2.5 py-2 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-md font-medium text-text-primary">
                  {t(`profile.bbcodeEditor.helpPanel.items.${item.id}.name`)}
                </span>
                <code className="max-w-[58%] flex-shrink-0 truncate rounded-md bg-black/[0.05] px-1.5 py-0.5 font-mono text-[10.5px] leading-normal text-text-secondary dark:bg-white/[0.07]">
                  {item.snippet}
                </code>
              </div>
              <p className={`mt-1 text-sm leading-[1.6] text-text-muted ${item.demoClass ?? ''}`}>
                {t(`profile.bbcodeEditor.helpPanel.items.${item.id}.desc`)}
              </p>
            </div>
          ))}
        </section>
      ))}

      <div className="rounded-xl bg-osu-pink/[0.07] p-3">
        <h3 className="text-sm font-semibold text-text-primary">
          {t('profile.bbcodeEditor.helpPanel.tips.title')}
        </h3>
        <ul className="mt-1.5 space-y-1">
          {TIP_KEYS.map((key) => (
            <li key={key} className="flex gap-1.5 text-sm leading-relaxed text-text-secondary">
              <span className="mt-2 h-2 w-2 flex-shrink-0 rounded-full bg-osu-pink/60" />
              <span>{t(`profile.bbcodeEditor.helpPanel.tips.${key}`)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default React.memo(BBCodeHelpPanel);
