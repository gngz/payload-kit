import type { Language } from "@payloadcms/translations";

/**
Recursively marks all properties of an object type `T` as optional.

@typeParam T - The object type whose properties should be made deeply optional.

@example
```ts
type Config = { server: { port: number; host: string } };
type PartialConfig = DeepPartial<Config>;
// Result: { server?: { port?: number; host?: string } }
```

@public
*/
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends (...arguments_: never[]) => unknown
    ? T[P]
    : T[P] extends object
      ? DeepPartial<T[P]>
      : T[P];
};

/**
Configuration options for the {@link languagePtPtPlugin} Payload CMS plugin.

@public
*/
export interface LanguagePtPtPluginOptions {
  /**
  Whether the European Portuguese plugin is active.
  
  @remarks
  When set to `false`, the plugin immediately returns the incoming configuration
  unmodified, effectively disabling the translation injection.
  
  @defaultValue `true`
  */
  enabled?: boolean;

  /**
  The dictionary key under which European Portuguese translations are registered
  in Payload's `i18n.supportedLanguages` map.
  
  @remarks
  - Setting to `"pt"` replaces Payload's default Portuguese translation (which is Brazilian Portuguese)
    so all Portuguese admin users experience European Portuguese without changing language codes.
  - Setting to `"pt-PT"` adds European Portuguese as an independent language option alongside `"pt"` (PT-BR).
  
  @defaultValue `"pt"`
  
  @example
  ```ts
  // Replace default Portuguese with European Portuguese:
  languagePtPtPlugin({ languageKey: 'pt' })
  
  // Or offer it specifically as pt-PT:
  languagePtPtPlugin({ languageKey: 'pt-PT' })
  ```
  */
  languageKey?: "pt" | "pt-PT" | (string & {});

  /**
  Custom translation overrides to deeply extend or replace specific dictionary keys.
  
  @remarks
  You can override any individual translation key across any namespace
  (`authentication`, `dashboard`, `error`, `fields`, `folder`, `general`, `localization`,
  `upload`, `validation`, `version`) without re-declaring the whole dictionary.
  
  @example
  ```ts
  languagePtPtPlugin({
    overrides: {
      general: {
        dashboard: 'Painel Central',
      },
      authentication: {
        login: 'Entrar na Plataforma',
      },
    },
  })
  ```
  */
  overrides?: DeepPartial<Language["translations"]>;
}

/**
Backward compatibility alias for {@link LanguagePtPtPluginOptions}.

@deprecated Prefer using {@link LanguagePtPtPluginOptions}.
@public
*/
export type PtPtPluginOptions = LanguagePtPtPluginOptions;
