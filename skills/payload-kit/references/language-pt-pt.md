# `@payload-kit/language-pt-pt`

European Portuguese (`pt-PT`) Admin UI translations plugin for Payload CMS with deep dictionary override support.

## Install

```bash
pnpm add @payload-kit/language-pt-pt
```

Peer dependencies: `payload ^3.0.0`, `@payloadcms/translations ^3.0.0`.

## Minimal configuration

```ts
import { buildConfig } from "payload";
import { languagePtPtPlugin } from "@payload-kit/language-pt-pt";

export default buildConfig({
  i18n: {
    fallbackLanguage: "pt",
  },
  plugins: [languagePtPtPlugin()],
});
```

By default, `languagePtPtPlugin()` registers the European Portuguese dictionary under `i18n.supportedLanguages["pt"]`, replacing Payload's default Brazilian Portuguese (`pt`) translations while preserving any other languages already configured in `i18n.supportedLanguages`.

## Plugin options (`LanguagePtPtPluginOptions`)

| Option        | Type                                    | Default     | Notes                                                                                                                                                                                  |
| ------------- | --------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`     | `boolean`                               | `true`      | Set to `false` to leave `config.i18n` unmodified                                                                                                                                       |
| `languageKey` | `"pt" \| "pt-PT" \| string`             | `"pt"`      | Key under `i18n.supportedLanguages`. Use `"pt-PT"` to keep Payload's default `"pt"` (PT-BR) alongside PT-PT                                                                            |
| `overrides`   | `DeepPartial<Language["translations"]>` | `undefined` | Deep-merged overrides for any Payload translation namespace (`authentication`, `dashboard`, `error`, `fields`, `folder`, `general`, `localization`, `upload`, `validation`, `version`) |

## Keeping both `pt` (PT-BR) and `pt-PT`

```ts
import { en } from "@payloadcms/translations/languages/en";
import { pt } from "@payloadcms/translations/languages/pt";
import { buildConfig } from "payload";
import { languagePtPtPlugin } from "@payload-kit/language-pt-pt";

export default buildConfig({
  i18n: {
    supportedLanguages: { en, pt },
  },
  plugins: [
    languagePtPtPlugin({
      languageKey: "pt-PT",
    }),
  ],
});
```

## Deep overrides

```ts
languagePtPtPlugin({
  overrides: {
    general: {
      dashboard: "Painel Central",
    },
    authentication: {
      login: "Iniciar sessão",
    },
  },
});
```

## Direct translation import

If you prefer registering the language manually in `i18n.supportedLanguages` without the plugin wrapper, import `ptPT` from `@payload-kit/language-pt-pt` or `@payload-kit/language-pt-pt/translations`:

```ts
import { ptPT } from "@payload-kit/language-pt-pt/translations";
```

## Exports

- `languagePtPtPlugin` (preferred; `payloadPluginPtPt` and `ptPtPlugin` are deprecated aliases)
- `ptPT` (also exported from `@payload-kit/language-pt-pt/translations`)
- Types: `LanguagePtPtPluginOptions`, `DeepPartial` (`PtPtPluginOptions` is a deprecated alias)
