# @payload-kit/language-pt-eu

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Payload CMS](https://img.shields.io/badge/Payload%20CMS-v3-black.svg)](https://payloadcms.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](https://www.typescriptlang.org)

Plugin de localização e tradução em **Português Europeu (pt-PT / pt-EU)** para o **Payload CMS v3**.

Substitui ou complementa o pacote de idiomas português original do Payload CMS (baseado no português do Brasil) por terminologia idiomática, gramática correta e convenções técnicas de Portugal.

---

## 🌟 Principais Vantagens

- 🇵🇹 **100% Português Europeu**: Adequado ao vocabulário empresarial e técnico de Portugal.
- ⚡ **Zero Sobrecarga de Runtime**: Dicionário estático com merge em tempo de compilação/inicialização do Payload.
- 🛠️ **Totalmente Personalizável**: Suporta substituição parcial profunda (`overrides`) para qualquer namespace ou chave.
- 🔄 **Compatibilidade com Versões Anteriores**: Aliases `payloadPluginPtPt` e `ptPtPlugin` incluídos.
- 🐛 **Correções do Pacote Original**: Corrige a fuga de prompt de sistema presente na chave oficial `general.restoring`.

---

## 📖 Glossário de Conversão (PT-BR vs PT-PT)

| Categoria             | Termo PT-BR (Original)        | Termo PT-PT (Este Plugin)        |
| :-------------------- | :---------------------------- | :------------------------------- |
| **Identidade**        | Usuário / Usuários            | Utilizador / Utilizadores        |
| **Segurança**         | Senha                         | Palavra-passe                    |
| **Ficheiros**         | Arquivo / Arquivos            | Ficheiro / Ficheiros             |
| **Ações Principais**  | Salvar / Salvando             | Guardar / A guardar…             |
| **Eliminação**        | Excluir / Deletar / Deletando | Eliminar / A eliminar…           |
| **Reciclagem**        | Lixeira / Esvaziar lixeira    | Lixo / Esvaziar o lixo           |
| **Sessão**            | Fazer login / Sair            | Iniciar sessão / Terminar sessão |
| **Interface**         | Aba / Abas                    | Separador / Separadores          |
| **Dispositivo**       | Tela                          | Ecrã                             |
| **Tempo de Execução** | Carregando...                 | A carregar…                      |
| **Restauração**       | _Prompt leaked_               | A restaurar…                     |

---

## 🚀 Instalação e Utilização

### Utilização Local no Projeto

No ficheiro `payload.config.ts`:

```typescript
import { buildConfig } from "payload";
import { languagePtEuPlugin } from "./plugins/payload-plugin-language-pt-eu/src";
import { en } from "@payloadcms/translations/languages/en";

export default buildConfig({
  // ...
  plugins: [languagePtEuPlugin()],
  i18n: {
    supportedLanguages: { en }, // 'pt' é injetado automaticamente pelo plugin
  },
});
```

### Importação Manual do Dicionário

Caso prefira configurar as linguagens manualmente sem recorrer à função de plugin:

```typescript
import { buildConfig } from "payload";
import { ptPT } from "./plugins/payload-plugin-language-pt-eu/src";
import { en } from "@payloadcms/translations/languages/en";

export default buildConfig({
  i18n: {
    supportedLanguages: {
      pt: ptPT,
      en,
    },
  },
});
```

---

## ⚙️ Opções do Plugin (`LanguagePtEuPluginOptions`)

| Opção         | Tipo                                    | Predefinição | Descrição                                                                                                             |
| :------------ | :-------------------------------------- | :----------- | :-------------------------------------------------------------------------------------------------------------------- |
| `enabled`     | `boolean`                               | `true`       | Ativa ou desativa a injeção do plugin. Se `false`, a configuração é devolvida sem alterações.                         |
| `languageKey` | `string`                                | `"pt"`       | A chave no mapa `i18n.supportedLanguages`. Use `"pt"` para substituir o PT-BR nativo, ou `"pt-PT"` para manter ambos. |
| `overrides`   | `DeepPartial<Language['translations']>` | `undefined`  | Objeto com personalizações profundas para substituir chaves pontuais em qualquer namespace.                           |

### Exemplo Avançado com Opções

```typescript
import { languagePtEuPlugin } from "./plugins/payload-plugin-language-pt-eu/src";

export default buildConfig({
  plugins: [
    languagePtEuPlugin({
      enabled: process.env.NODE_ENV !== "test",
      languageKey: "pt", // Substitui o 'pt' padrão
      overrides: {
        general: {
          dashboard: "Painel de Controlo",
        },
        authentication: {
          login: "Aceder à Plataforma",
        },
      },
    }),
  ],
});
```

---

## 📚 Referência da API (TSDoc)

### Funções

- **`languagePtEuPlugin(options?: LanguagePtEuPluginOptions): Plugin`**
  - Cria e retorna uma função de plugin do Payload CMS que injeta a língua portuguesa europeia no objeto `i18n.supportedLanguages`.
- **`payloadPluginPtPt(options?: LanguagePtEuPluginOptions): Plugin`**
  - Alias mantido por retrocompatibilidade com versões anteriores.
- **`ptPtPlugin(options?: LanguagePtEuPluginOptions): Plugin`**
  - Alias curto mantido por conveniência.

### Variáveis & Objetos

- **`ptPT: Language`**
  - Objeto completo de tradução com tipagem `Language` do `@payloadcms/translations`, compatível com o Date-fns (`dateFNSKey: 'pt'`).

### Tipos Exportados

- **`LanguagePtEuPluginOptions`**: Interface com os parâmetros de configuração do plugin.
- **`PtPtPluginOptions`**: Alias para `LanguagePtEuPluginOptions`.
- **`DeepPartial<T>`**: Utilitário recursivo que torna todas as propriedades de um tipo opcionais.

---

## 📦 Como Exportar para Repositório Standalone

Este plugin foi desenvolvido de modo autónomo, possuindo o seu próprio `package.json`, testes e documentação.

### Opção 1: Git Subtree (Recomendado para manter o histórico de commits)

```bash
# 1. Separar a pasta do plugin num branch isolado
git subtree split -P src/cms/plugins/payload-plugin-language-pt-eu -b plugin-language-pt-eu

# 2. Adicionar o remote do novo repositório GitHub
git remote add origin-plugin git@github.com:threestudio/payload-plugin-language-pt-eu.git

# 3. Enviar o histórico para o novo repositório
git push -u origin-plugin plugin-language-pt-eu:main
```

### Opção 2: Nova pasta independente

```bash
cd src/cms/plugins/payload-plugin-language-pt-eu
git init
git add .
git commit -m "feat: initial commit of @payload-kit/language-pt-eu"
git remote add origin git@github.com:threestudio/payload-plugin-language-pt-eu.git
git push -u origin main
```

---

## 🧪 Testes e Qualidade de Código

Para executar a suite de testes unitários com Vitest:

```bash
pnpm test
```

Para verificar a formatação e as regras do linter:

```bash
pnpm format:check
pnpm lint
```

---

## 📄 Licença

Distribuído sob licença [MIT](LICENSE). © [ThreeStudio](https://github.com/diogomartins).
