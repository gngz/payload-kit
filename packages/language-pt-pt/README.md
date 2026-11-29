# @payload-kit/language-pt-pt

European Portuguese (`pt-PT`) translation plugin for Payload CMS. Replaces or complements Payload's built-in Brazilian Portuguese (`pt`) dictionary with terminology and conventions used in Portugal, and fixes the leaked prompt string in `general.restoring`.

## Installation

```bash
pnpm add @payload-kit/language-pt-pt
```

Peer dependencies: `payload` (`^3.0.0`), `@payloadcms/translations` (`^3.0.0`).

## Usage

Register `languagePtPtPlugin` in `payload.config.ts`:

```ts
import { buildConfig } from "payload";
import { en } from "@payloadcms/translations/languages/en";
import { languagePtPtPlugin } from "@payload-kit/language-pt-pt";

export default buildConfig({
  plugins: [languagePtPtPlugin()],
  i18n: {
    supportedLanguages: { en },
  },
});
```

By default, the plugin registers under the `"pt"` key in `i18n.supportedLanguages`, replacing Payload's default Brazilian Portuguese dictionary. Set `languageKey: "pt-PT"` if you want both variants available side by side.

### Manual dictionary import

If you prefer to wire `i18n.supportedLanguages` without the plugin wrapper, import `ptPT` from the `./translations` subpath:

```ts
import { buildConfig } from "payload";
import { en } from "@payloadcms/translations/languages/en";
import { ptPT } from "@payload-kit/language-pt-pt/translations";

export default buildConfig({
  i18n: {
    supportedLanguages: {
      pt: ptPT,
      en,
    },
  },
});
```

## Configuration options

| Option        | Type                                    | Default     | Description                                                                                                     |
| :------------ | :-------------------------------------- | :---------- | :-------------------------------------------------------------------------------------------------------------- |
| `enabled`     | `boolean`                               | `true`      | Enables or disables the plugin. When `false`, returns the config unchanged.                                     |
| `languageKey` | `string`                                | `"pt"`      | Key injected into `i18n.supportedLanguages`. Use `"pt"` to replace built-in `pt-BR`, or `"pt-PT"` to keep both. |
| `overrides`   | `DeepPartial<Language["translations"]>` | `undefined` | Partial translation overrides merged into any namespace or key.                                                 |

Example with overrides:

```ts
languagePtPtPlugin({
  languageKey: "pt",
  overrides: {
    general: {
      dashboard: "Painel de Controlo",
    },
    authentication: {
      login: "Aceder à Plataforma",
    },
  },
});
```

## Terminology examples

| Context  | Built-in `pt` (pt-BR) | `@payload-kit/language-pt-pt` (pt-PT) |
| :------- | :-------------------- | :------------------------------------ |
| Users    | Usuário / Usuários    | Utilizador / Utilizadores             |
| Password | Senha                 | Palavra-passe                         |
| Files    | Arquivo / Arquivos    | Ficheiro / Ficheiros                  |
| Save     | Salvar / Salvando     | Guardar / A guardar…                  |
| Delete   | Excluir / Deletar     | Eliminar / A eliminar…                |
| Trash    | Lixeira               | Lixo                                  |
| Session  | Fazer login / Sair    | Iniciar sessão / Terminar sessão      |
| Tabs     | Aba / Abas            | Separador / Separadores               |
| Screen   | Tela                  | Ecrã                                  |
| Loading  | Carregando...         | A carregar…                           |

## Exports

- `@payload-kit/language-pt-pt`: `languagePtPtPlugin`, `payloadPluginPtPt`, `ptPtPlugin`, `ptPT`, and types `LanguagePtPtPluginOptions`, `PtPtPluginOptions`, `DeepPartial`.
- `@payload-kit/language-pt-pt/translations`: `ptPT` (`Language` object with `dateFNSKey: "pt"`).

## License

MIT
