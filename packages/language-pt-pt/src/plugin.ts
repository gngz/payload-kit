import type { Language } from "@payloadcms/translations";
import type { Config, Plugin } from "payload";

import { ptPT } from "./translations";
import type { LanguagePtPtPluginOptions } from "./types";

/**
Recursively merges translation objects together, giving precedence to source values.

@internal
@param target - The baseline dictionary object.
@param source - The custom override dictionary object.
@returns A new deeply merged dictionary.
*/
const FORBIDDEN_MERGE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function deepMerge<T extends Record<string, unknown>>(
  target: T,
  source?: Record<string, unknown>,
): T {
  if (!source) return target;
  const output = { ...target };

  for (const [key, sourceValue] of Object.entries(source)) {
    if (FORBIDDEN_MERGE_KEYS.has(key)) {
      continue;
    }

    const targetValue = Object.hasOwn(target, key) ? target[key] : undefined;

    if (
      sourceValue &&
      targetValue &&
      typeof sourceValue === "object" &&
      typeof targetValue === "object" &&
      !Array.isArray(sourceValue) &&
      !Array.isArray(targetValue)
    ) {
      output[key as keyof T] = deepMerge(
        targetValue as Record<string, unknown>,
        sourceValue as Record<string, unknown>,
      ) as T[keyof T];
    } else if (sourceValue !== undefined) {
      output[key as keyof T] = sourceValue as T[keyof T];
    }
  }

  return output;
}

/**
Payload CMS European Portuguese (`pt-PT`) Language Plugin.

@remarks
Injects European Portuguese language support into the Payload CMS configuration.
By default, replaces the built-in Brazilian Portuguese dictionary (`pt`) with an
idiomatic European Portuguese language pack, respecting Portuguese technical
terminology, orthographic conventions, and natural phrasing.

Can also be configured with a custom key (such as `"pt-PT"`), disabled conditionally,
or customized with deep overrides.

@param options - Optional configuration options (see {@link LanguagePtPtPluginOptions}).
@returns A Payload {@link Plugin} function that transforms the incoming Payload configuration.

@example
Basic usage in `payload.config.ts`:
```typescript
import { buildConfig } from 'payload';
import { languagePtPtPlugin } from '@payload-kit/language-pt-pt';

export default buildConfig({
  // ...
  plugins: [
    languagePtPtPlugin(),
  ],
});
```

@example
Coexisting with default PT-BR under key `'pt-PT'`:
```typescript
export default buildConfig({
  plugins: [
    languagePtPtPlugin({
      languageKey: 'pt-PT',
    }),
  ],
});
```

@example
Customizing specific terms with `overrides`:
```typescript
export default buildConfig({
  plugins: [
    languagePtPtPlugin({
      overrides: {
        general: {
          dashboard: 'Área do Administrador',
        },
      },
    }),
  ],
});
```

@see {@link LanguagePtPtPluginOptions} for all available configuration options.
@public
*/
export const languagePtPtPlugin =
  (options: LanguagePtPtPluginOptions = {}): Plugin =>
  (incomingConfig: Config): Config => {
    const { enabled = true, languageKey = "pt", overrides } = options;

    if (!enabled) {
      return incomingConfig;
    }

    const mergedLanguage: Language = overrides
      ? {
          ...ptPT,
          translations: deepMerge(ptPT.translations, overrides),
        }
      : ptPT;

    const existingSupportedLanguages = incomingConfig.i18n?.supportedLanguages || {};

    return {
      ...incomingConfig,
      i18n: {
        ...incomingConfig.i18n,
        supportedLanguages: {
          ...existingSupportedLanguages,
          [languageKey]: mergedLanguage,
        },
      },
    };
  };

/**
Backward compatibility alias for {@link languagePtPtPlugin}.

@deprecated Prefer using {@link languagePtPtPlugin}.
@public
*/
export const payloadPluginPtPt = languagePtPtPlugin;

/**
Short alias for {@link languagePtPtPlugin}.

@deprecated Prefer using {@link languagePtPtPlugin}.
@public
*/
export const ptPtPlugin = languagePtPtPlugin;
