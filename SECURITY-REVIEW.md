# Revisão de Segurança — `@payload-kit/*`

- **Âmbito**: Todos os plugins em `packages/` (`@payload-kit/oidc`, `@payload-kit/rbac`, `@payload-kit/audit-logs`, `@payload-kit/password-policy`, `@payload-kit/language-pt-pt`), utilitários partilhados em `internal/utils/`, configuração de CI/CD e cadeia de fornecimento (`.github/workflows/*`, `pnpm-workspace.yaml`, `renovate.json`) e `SECURITY.md`.
- **Estado**: **3.ª passagem — P0 remediados** (em `2026-12-02`). Todos os 5 achados de severidade **Alta** (`SEC-01` a `SEC-05`) — bem como `SEC-06`, `SEC-24` e `SEC-28`, corrigidos em conjunto — foram remediados e cobertos por testes de regressão. Permanecem **21 achados em aberto** (9 Média, 12 Baixa / Infra / Docs).
- **Testes & Dependências**: `296/296` testes unitários e de tipos (`30/30` ficheiros) a passar via `pnpm test`; `pnpm audit --prod` sem vulnerabilidades conhecidas.

---

## Resumo Executivo

Os 5 achados críticos (P0 — Severidade Alta) identificados na auditoria foram integralmente remediados. Permanecem **21 achados em aberto** (P1 e P2):

| Severidade               | Em Aberto | Resolvidos | IDs em Aberto                                                                                          |
| ------------------------ | :-------: | :--------: | ------------------------------------------------------------------------------------------------------ |
| **Alta**                 |     0     |     5      | — (`SEC-01` a `SEC-05` resolvidos)                                                                     |
| **Média**                |     9     |     1      | `SEC-07`, `SEC-08`, `SEC-09`, `SEC-10`, `SEC-11`, `SEC-12`, `SEC-13`, `SEC-22`, `SEC-23` (`SEC-06` ok) |
| **Baixa / Infra / Docs** |    12     |     2      | `SEC-14`–`SEC-21`, `SEC-25`, `SEC-26`, `SEC-27`, `SEC-29` (`SEC-24`, `SEC-28` ok)                      |

### Tabela de Achados

| ID       | Severidade | Plugin / Área     | Estado        | Título                                                                                                               |
| -------- | ---------- | ----------------- | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| `SEC-01` | Alta       | `rbac`            | **Resolvido** | Confusão entre coleções de autenticação (`user.collection` validado em runtime quando `userCollectionSlug` ativo)    |
| `SEC-02` | Alta       | `rbac`            | **Resolvido** | `createRbac()` normaliza explicitamente opções omitidas sem herdar a configuração global                             |
| `SEC-03` | Alta       | `oidc`            | **Resolvido** | _Account Takeover_ pré-verificação: `syncOrProvisionUser` valida `auth.verify` antes de qualquer mutação na BD       |
| `SEC-04` | Alta       | `password-policy` | **Resolvido** | DoS de memória e CPU com palavras-passe gigantes (`maxLength` em 1.º, guarda UTF-16 $O(1)$, contagem sem alocações)  |
| `SEC-05` | Alta       | `audit-logs`      | **Resolvido** | Relação `audit-logs.user` estritamente limitada a `usersCollectionSlug` em ambientes com múltiplas coleções `auth`   |
| `SEC-06` | Média      | `oidc`            | **Resolvido** | Verificação estrita `claims.email_verified === true` em `callback-user-sync.ts`                                      |
| `SEC-07` | Média      | `oidc`            | Aberto        | Ausência de verificação obrigatória da presença do claim `exp` em `verifyIdToken`                                    |
| `SEC-08` | Média      | `rbac`            | Aberto        | `fieldNot()` falha aberto em valores _falsy_ não booleanos; `fieldOr()`/`fieldAnd()` usam _truthiness_               |
| `SEC-09` | Média      | `rbac`            | Aberto        | `syncUserRolesField` expõe funções privilegiadas sem proteção de escrita e ignora campos aninhados                   |
| `SEC-10` | Média      | `password-policy` | Aberto        | Contaminação cruzada de PII entre utilizadores via _spread_ incondicional de `req.user`                              |
| `SEC-11` | Média      | `password-policy` | Aberto        | Bypass da política em `resetPassword` quando o campo `password` está dentro de campos de layout                      |
| `SEC-12` | Média      | `audit-logs`      | Aberto        | `includeFields` ignorado nos _snapshots_ automáticos de `create`, `delete` e globais                                 |
| `SEC-13` | Média      | `audit-logs`      | Aberto        | _Stack overflow_ / travessia exponencial em `sanitizeValue`, expansão de `Buffer` e mutação via `"__proto__"`        |
| `SEC-22` | Média      | `audit-logs`      | Aberto        | Atualizações apenas a campos sensíveis (palavra-passe, API key, TOTP) são silenciosamente omitidas dos registos      |
| `SEC-23` | Média      | `CI/CD`           | Aberto        | GitHub Actions sem _pin_ por SHA, imagem `:latest` no Semgrep e `npx --yes wrangler@4` sem versão fixa               |
| `SEC-14` | Baixa      | `audit-logs`      | Aberto        | Spoofing de IP por omissão no 1.º elemento de `x-forwarded-for` e parsing permissivo de sufixos                      |
| `SEC-15` | Baixa      | `internal/utils`  | Aberto        | `isDefaultAdminUser` falha aberto sem `user.collection` e faz fallback a `role`/`roles`                              |
| `SEC-16` | Baixa      | `oidc`            | Aberto        | Duplo `decodeURIComponent` em `returnTo`, comparação não constante em `savedState` e `oidcSub` sem `unique`          |
| `SEC-17` | Baixa      | `rbac`            | Aberto        | `user.capabilities` sem `Object.hasOwn`, `Array` como `Where`, `hasCapability(admin, "")`, matcher e docs `not()`    |
| `SEC-18` | Baixa      | `audit-logs`      | Aberto        | Control chars em `userEmail`/`summary`, C1/BiDi em `stripControlChars`, `/prune` sempre exposto e `prune-task`       |
| `SEC-19` | Baixa      | `password-policy` | Aberto        | Bypass de `rejectPersonalInfo` em emails com segmentos curtos e `hasRepeatedCharacters` sem flag `/s`                |
| `SEC-20` | Baixa      | `language-pt-pt`  | Aberto        | `deepMerge` não sanitiza nem clona recursivamente objetos novos inexistentes em `target`                             |
| `SEC-21` | Baixa      | `CI / Docs`       | Aberto        | `.github/workflows/security.yml` omite `internal` no Semgrep e `SECURITY.md` desatualizado                           |
| `SEC-24` | Baixa      | `rbac`            | **Resolvido** | `rolesFieldName: ""` tratado explicitamente via `typeof explicitFieldName === "string"` em `resolveUserRoles`        |
| `SEC-25` | Baixa      | `rbac`            | Aberto        | `anonymousRole` não é normalizado com `.trim()` nem rejeita strings apenas com espaços                               |
| `SEC-26` | Baixa      | `audit-logs`      | Aberto        | Passagem de `req` partilhado envenena a transação PostgreSQL (`25P02`) e quebra a garantia _non-blocking_            |
| `SEC-27` | Baixa      | `audit-logs`      | Aberto        | `BigInt` falha na serialização e `Map`/`Set`/`RegExp` colapsam para `{}` em `sanitizeValue`                          |
| `SEC-28` | Baixa      | `audit-logs`      | **Resolvido** | Fallback de `userEmail` usa `resolveAuditUserEmail` com coerção `String(record.id)`                                  |
| `SEC-29` | Baixa      | `CI/CD`           | Aberto        | Interpolação direta de `${{ github.base_ref }}` em `ci.yml` e ausência de `permissions: {}` no topo de `release.yml` |

---

## Achados de Severidade Alta

### `SEC-01` — `[rbac]` Confusão entre coleções de autenticação (`user.collection` nunca é validado em runtime)

- **Plugin**: `@payload-kit/rbac`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-863 (Autorização Incorreta / Confusão entre Coleções de Autenticação)
- **Ficheiros**:
  - `packages/rbac/src/types.ts` (linha 166)
  - `packages/rbac/src/plugin.ts` (linhas 56, 189, 213)
  - `packages/rbac/src/roles/checker.ts` (linhas 18–66)
  - `packages/rbac/src/capabilities/resolver.ts` (linhas 74–121)
  - `packages/rbac/src/capabilities/checker.ts` (linhas 23–47)
  - `packages/rbac/src/access/guards.ts` (linha 8)
  - `packages/rbac/src/access/field-guards.ts` (linhas 6–8)

#### Explicação Técnica

A opção `RbacPluginOptions.userCollectionSlug` (`packages/rbac/src/types.ts:166`) é utilizada apenas em `syncUserRolesField` (`packages/rbac/src/plugin.ts:56`) e **nunca** é verificada em runtime contra `req.user.collection`.

No Payload CMS v3, `req.user` é preenchido para qualquer coleção com `auth: true` (por exemplo, `users` para equipa interna e `customers` ou `partners` para utilizadores externos) e identifica a coleção de origem através de `req.user.collection`. No entanto:

```ts
// packages/rbac/src/access/guards.ts:8
const checkAuthenticated: Access = ({ req: { user } }: AccessArgs) => Boolean(user);

// packages/rbac/src/access/field-guards.ts:6-8
const checkFieldAuthenticated: FieldAccess = ({ req: { user } }: FieldAccessArgs) => Boolean(user);

// packages/rbac/src/roles/checker.ts:37
const configuredValue = Object.hasOwn(user, fieldName) ? user[fieldName] : undefined;
```

Além disso, `createRbac()` expõe `requireAuth` (`plugin.ts:189`) e `requireFieldAuth` (`plugin.ts:213`) diretamente sem vincular a validação da coleção configurada.

#### Impacto

Numa aplicação com `rbacPlugin({ userCollectionSlug: "users", superAdminRole: "admin", ... })` e uma coleção externa `customers` com auto-registo e um campo `role` editável (ex.: cargo ou função na empresa), um cliente registado com `role: "admin"` que se autentique via `/api/customers/login` satisfaz `requireAuth()`, `requireRole("admin")` e `requireCapability(...)`, obtendo escalada completa de privilégios sobre recursos internos.

#### Remediação Recomendada

1. Propagar `userCollectionSlug` (ou `allowedUserCollections?: readonly string[]`) através de `RbacConfig`, `createRbac()` e das opções de verificação (`resolveUserRoles`, `resolveUserCapabilities`, `hasCapability`, `requireAuth`, `requireFieldAuth`).
2. Quando `userCollectionSlug` estiver configurado e o utilizador não pertencer à coleção esperada (`user.collection !== userCollectionSlug`), falhar fechado (devolver `[]` / `false`). Nota: ao implementar, preservar compatibilidade com chamadas programáticas unitárias quando `userCollectionSlug` não estiver configurado, ou atualizar os testes para fornecer `collection` quando configurado.

---

### `SEC-02` — `[rbac]` `createRbac()` herda silenciosamente a configuração global quando opções são omitidas

- **Plugin**: `@payload-kit/rbac`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-668 / CWE-269 (Quebra de Isolamento / Escalada Inesperada de Privilégios)
- **Ficheiros**:
  - `packages/rbac/src/plugin.ts` (linhas 109–253)
  - `packages/rbac/src/capabilities/checker.ts` (linhas 29–32)
  - `packages/rbac/src/capabilities/resolver.ts` (linhas 87–88, 110–111)
  - `packages/rbac/src/roles/checker.ts` (linhas 24–25, 30–34)

#### Explicação Técnica

`createRbac()` é documentado como uma instância isolada ligada às suas próprias opções. Embora `options.roles` seja obrigatório (não fazendo fallback), todas as 4 opções de segurança opcionais (`superAdminRole`, `anonymousRole`, `rolesFieldName`, `allowDirectUserCapabilities`) são encaminhadas como `undefined` quando omitidas:

```ts
// packages/rbac/src/plugin.ts:155-162
hasCapability(user, capability, {
  roles: options.roles,
  superAdminRole: options.superAdminRole, // undefined se omitido
  anonymousRole: options.anonymousRole, // undefined se omitido
  rolesFieldName: options.rolesFieldName, // undefined se omitido
  allowDirectUserCapabilities: options.allowDirectUserCapabilities, // undefined se omitido
  ...checkOptions,
});
```

Os helpers internos usam `=== undefined` / `??` para fazer fallback para `getRbacConfig()`:

```ts
// packages/rbac/src/capabilities/checker.ts:29-32
const superAdminRole =
  options?.superAdminRole === undefined
    ? (globalConfig?.superAdminRole ?? null)
    : options.superAdminRole;
```

#### Impacto

Se a aplicação registar `rbacPlugin({ roles: mainRoles, superAdminRole: "admin", anonymousRole: "public", allowDirectUserCapabilities: true })` e criar uma instância isolada restritiva `const billingRbac = createRbac({ roles: billingRoles })` omitindo propositadamente `superAdminRole`, `anonymousRole` e `allowDirectUserCapabilities`, a instância `billingRbac` herda silenciosamente todas as definições permissivas globais:

- Qualquer utilizador `"admin"` faz bypass completo a todas as verificações de `billingRbac`.
- Qualquer utilizador com `user.capabilities: ["*"]` ganha acesso total em `billingRbac`.
- Pedidos não autenticados recebem a função `"public"` em `billingRbac.resolveRoles(null)` / `hasRole(null, "public")`.

#### Remediação Recomendada

Normalizar explicitamente todas as opções omitidas dentro de `createRbac()` antes de as encaminhar:

- `superAdminRole: options.superAdminRole ?? null`
- `anonymousRole: options.anonymousRole ?? null`
- `allowDirectUserCapabilities: options.allowDirectUserCapabilities ?? false`
- Passar uma flag ou valor normalizado para `rolesFieldName` (ou um campo `isolated?: boolean` / resolução prévia) de modo que `rolesFieldName` nunca consulte `getRbacConfig()` a partir de uma instância isolada.

---

### `SEC-03` — `[oidc]` _Account Takeover_ pré-verificação: `syncOrProvisionUser` muta a BD antes de validar `auth.verify`

- **Plugin**: `@payload-kit/oidc`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-287 / CWE-367 (Associação de Conta antes da Verificação de Email)
- **Ficheiros**:
  - `packages/oidc/src/endpoints/callback.ts` (linhas 87–109)
  - `packages/oidc/src/endpoints/callback-user-sync.ts` (linhas 206–273, 275–340)
  - `packages/oidc/src/endpoints/callback-session.ts` (linhas 46–57)

#### Explicação Técnica

O bloqueio de `collectionAuthConfig.verify && user._verified !== true` em `createPayloadSessionResponse` (`callback-session.ts:47`) executa **depois** de `syncOrProvisionUser` (`callback.ts:87-94`) já ter efetuado escritas na base de dados (`request.payload.update` na linha 263 e `request.payload.create` na linha 319):

```ts
// packages/oidc/src/endpoints/callback.ts:87-109
const user = await syncOrProvisionUser({ ... }); // já executa payload.update / payload.create!
const response = await createPayloadSessionResponse({ ... }); // só bloqueia auth.verify aqui (linha 47)
```

#### Impacto

Numa aplicação com `auth: { verify: true }` na coleção `users` e `requireVerifiedEmail: false` no plugin OIDC:

1. Uma vítima cria uma conta local (`vitima@empresa.pt`) e ainda não clicou no link de verificação (`_verified: false`).
2. Um atacante autentica-se no fornecedor OIDC com uma conta não verificada usando o mesmo endereço `vitima@empresa.pt` (`email_verified: false` ou ausente).
3. `syncOrProvisionUser` encontra a conta local por email (`findExistingUser`, `callback-user-sync.ts:48-70`) e **grava na base de dados**: associa `oidcSub: sub_do_atacante`, define `authProvider: "oidc"`, limpa `loginAttempts` e atualiza funções.
4. Só depois `createPayloadSessionResponse` rejeita a sessão com `sso_unverified_email`.
5. Quando a vítima verifica finalmente o seu email (`_verified: true`), o atacante inicia sessão novamente por OIDC; `existingBySub` (`callback-user-sync.ts:29-44`) encontra a conta da vítima já associada ao `oidcSub` do atacante e concede acesso total (**_account takeover_**).
6. Adicionalmente, com `autoCreateUser: true`, tentativas de login não verificadas continuam a criar utilizadores órfãos na BD (e potencialmente a disparar emails de verificação) antes de serem rejeitadas.

#### Remediação Recomendada

Validar `collectionAuthConfig.verify` **antes** de qualquer `payload.update` ou `payload.create` dentro de `syncOrProvisionUser`:

- Se `collectionAuthConfig.verify` estiver ativo:
  - Para utilizador existente: exigir `existingUser._verified === true || claims.email_verified === true` antes de associar `oidcSub` ou atualizar o registo.
  - Para novo utilizador: exigir `claims.email_verified === true` antes de executar `payload.create`.

---

### `SEC-04` — `[password-policy]` DoS de memória e CPU com palavras-passe gigantes (regressão de `SEC-13`)

- **Plugin**: `@payload-kit/password-policy`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-400 (Consumo Não Controlado de Recursos / DoS)
- **Ficheiros**:
  - `packages/password-policy/src/rules.ts` (linhas 357–372)
  - `packages/password-policy/src/validator.ts` (linha 22)

#### Explicação Técnica

Na função `buildPasswordRules` (`rules.ts:357-372`), executada sequencialmente por `createPasswordValidator` (`validator.ts:22`), `minLength` está colocado **antes** de `maxLength` e ambas as regras usam `[...password].length` sem qualquer pré-limite de tamanho UTF-16:

```ts
// packages/password-policy/src/rules.ts:357-372
const rules: PasswordRule[] = [
  {
    check: (password) => [...password].length >= minLength,
    ...
  },
  {
    check: (password) => [...password].length <= maxLength,
    ...
  },
];
```

#### Impacto

Um atacante não autenticado pode enviar uma palavra-passe de 5–10 MB para `POST /api/users/reset-password` ou para um endpoint público de registo (`POST /api/users`):

1. A regra `minLength` executa primeiro e materializa `[...password]`, alocando um array de ~10 milhões de strings (~160–320 MB de heap + pausa severa de GC) e devolve `true`.
2. A regra `maxLength` executa a seguir e volta a materializar `[...password]` uma **segunda vez**, duplicando a alocação de memória antes de finalmente rejeitar o pedido.
3. Poucos pedidos concorrentes são suficientes para provocar OOM crash ou bloquear o _event loop_ do Node.js.

#### Remediação Recomendada

1. Colocar a regra `maxLength` **em primeiro lugar** (palavras-passe curtas continuam a passar `maxLength` e a falhar em `minLength`, mantendo exatamente as mesmas mensagens de erro).
2. Adicionar uma guarda $O(1)$ de comprimento UTF-16 antes de iterar: como cada _code point_ Unicode ocupa no máximo 2 unidades UTF-16, `if (password.length > maxLength * 2) return false;` rejeita entradas gigantes em tempo e memória constantes.
3. Substituir `[...password].length` por uma função auxiliar sem alocações (`for (const _ of password)`) com _short-circuit_ assim que o limite seja atingido.

---

### `SEC-05` — `[audit-logs]` Atribuição falsa ou evasão silenciosa de auditoria em ambientes com múltiplas coleções `auth`

- **Plugin**: `@payload-kit/audit-logs`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-778 (Registo Insuficiente / Integridade do Rasto de Auditoria)
- **Ficheiros**:
  - `packages/audit-logs/src/collections/audit-logs.ts` (linhas 108–117)
  - `packages/audit-logs/src/hooks/after-change.ts` (linhas 80, 90)
  - `packages/audit-logs/src/hooks/after-change-global.ts` (linhas 72, 82)
  - `packages/audit-logs/src/hooks/after-delete.ts` (linhas 55, 65)
  - `packages/audit-logs/src/hooks/after-logout.ts` (linhas 33–40)

#### Explicação Técnica

A coleção `audit-logs` define o campo de relação `user` apontado exclusivamente para `usersCollectionSlug` (por omissão `"users"`):

```ts
// packages/audit-logs/src/collections/audit-logs.ts:108-112
{ name: "user", type: "relationship", relationTo: usersCollectionSlug as CollectionSlug, index: true }

// packages/audit-logs/src/hooks/after-change.ts:90 (idem em after-change-global.ts:82 e after-delete.ts:65)
user: user?.id ?? undefined,
```

Os hooks `after-change`, `after-change-global` e `after-delete` nunca verificam se `(user as { collection?: string })?.collection === usersCollectionSlug` (ao contrário de `after-login`/`after-logout`, que são anexados apenas à coleção `usersCollectionSlug`, embora `after-logout.ts:33-40` também não valide explicitamente `user.collection`).

#### Impacto

Numa aplicação Payload com múltiplas coleções `auth` (ex.: `users` para administradores e `customers` para clientes):

1. **Atribuição falsa (IDs inteiros auto-incrementados em Postgres/SQLite)**: uma alteração efetuada pelo cliente `customers.id = 1` grava `user: 1`, ficando atribuída no registo de auditoria a `users.id = 1` (tipicamente o primeiro administrador do sistema).
2. **Evasão silenciosa de auditoria e erro de transação (UUIDs / chaves estrangeiras)**: `payload.create` falha a validação de relação/FK porque o ID do cliente não existe em `users`. O bloco `catch` engole o erro e o evento de auditoria perde-se silenciosamente; adicionalmente, como `req` é passado a `payload.create` (`after-change.ts:80`), um erro SQL de FK em PostgreSQL coloca a transação partilhada em estado abortado (`25P02`), quebrando a operação principal (ver também `SEC-26`).

#### Remediação Recomendada

Preencher `user` apenas quando o ator autenticado pertence à coleção esperada (`(user as { collection?: string })?.collection === usersCollectionSlug`), mantendo sempre `userEmail` (e opcionalmente o slug da coleção de origem nos metadados) para preservar a rastreabilidade de utilizadores externos.

---

## Achados de Severidade Média

### `SEC-06` — `[oidc]` Verificação não estrita (`truthy`) em `claims.email_verified` contorna `auth.verify`

- **Plugin**: `@payload-kit/oidc`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-697 (Comparação Incorreta)
- **Ficheiro**: `packages/oidc/src/endpoints/callback-user-sync.ts` (linhas 251–253 e 329)

#### Explicação Técnica

Ao contrário de `findExistingUser` (`callback-user-sync.ts:52`, `claims.email_verified !== true`) e `callback.ts:82` (`claims.email_verified === true`), as linhas 251–253 e 329 avaliam `claims.email_verified` por _truthiness_:

```ts
if (claims.email_verified) {
  updateData._verified = true;
}
// e na criação (linha 329):
...(claims.email_verified && { _verified: true }),
```

#### Impacto

Se um fornecedor de identidade (por exemplo, uma ponte SAML/LDAP ou um mapeador de claims personalizado) devolver `"false"` como string, a expressão avalia como `true`, gravando `_verified: true` na BD e contornando a verificação `auth.verify` em `callback-session.ts:47`.

#### Remediação Recomendada

Substituir ambas as verificações por igualdade estrita booleana: `claims.email_verified === true`.

---

### `SEC-07` — `[oidc]` Ausência de verificação obrigatória da presença do claim `exp` em `verifyIdToken`

- **Plugin**: `@payload-kit/oidc`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-613 (Expiração Insuficiente de Sessão/Token) / OIDC Core 1.0 §3.1.3.7
- **Ficheiro**: `packages/oidc/src/lib/id-token-verifier.ts` (linhas 82–87, 112–143)

#### Explicação Técnica

De acordo com a RFC 7519, o `jwtVerify` da biblioteca `jose` valida `exp` **apenas se o claim estiver presente**, aceitando silenciosamente tokens sem `exp`. Contudo, o OIDC Core 1.0 (§2 e §3.1.3.7 regra 9) define `exp` como obrigatório em todos os ID Tokens.

#### Impacto

Um fornecedor OIDC mal configurado ou comprometido que emita um `id_token` sem claim `exp` é aceite indefinidamente sem validação de expiração.

#### Remediação Recomendada

Após `jwtVerify`, exigir explicitamente `typeof payload.exp === "number"`, lançando `OidcTokenError("sso_invalid_token", ...)` caso falte.

---

### `SEC-08` — `[rbac]` `fieldNot()` falha aberto em valores _falsy_ não booleanos; `fieldOr()`/`fieldAnd()` usam _truthiness_

- **Plugin**: `@payload-kit/rbac`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-636 (_Not Failing Securely / Fail-Open_)
- **Ficheiro**: `packages/rbac/src/access/field-combinators.ts` (linhas 37, 79, 108–109)

#### Explicação Técnica

Ao contrário de `not()` ao nível de coleção (`packages/rbac/src/access/combinators.ts:154-160`), que valida `typeof result === "boolean"` e lança `TypeError` caso contrário, `fieldNot()` nega diretamente o retorno:

```ts
export function fieldNot<...>(rule: FieldAccess<TData, TSiblingData>): FieldAccess<TData, TSiblingData> {
  return async (arguments_: FieldAccessArgs<TData, TSiblingData>) => {
    const isResult = await rule(arguments_);
    return !isResult;
  };
}
```

Além disso, `fieldOr()` (`linha 37`) e `fieldAnd()` (`linha 79`) avaliam o retorno com _truthiness_ (`if (await rule(arguments_))` / `if (!(await rule(arguments_)))`) em vez de `=== true`.

#### Impacto

- Se uma regra personalizada passada a `fieldNot()` devolver `undefined` (ex.: ramo sem `return`) ou `null`, `!undefined === true`, concedendo acesso ao campo (_fail-open_).
- Se uma função de coleção `Access` que devolve uma query `Where` (objeto) for passada por engano a `fieldOr()`/`fieldAnd()`, o objeto é _truthy_ e concede acesso irrestrito ao campo.

#### Remediação Recomendada

Usar comparação estrita `=== true` em `fieldOr()` e `fieldAnd()`, e exigir `typeof isResult === "boolean"` em `fieldNot()` (lançando `TypeError` em valores inválidos, consistente com `not()`).

---

### `SEC-09` — `[rbac]` `syncUserRolesField` expõe funções privilegiadas sem proteção de escrita e ignora campos aninhados

- **Plugin**: `@payload-kit/rbac`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-269 / CWE-862 (Gestão Imprópria de Privilégios)
- **Ficheiro**: `packages/rbac/src/plugin.ts` (linhas 52–87)

#### Explicação Técnica

1. Quando `syncUserRolesField: true` está ativo (`plugin.ts:72-76`), o plugin injeta todas as funções configuradas (incluindo `superAdminRole` / `"admin"`) nas `options` do campo `select` sem verificar nem aplicar `access.create` / `access.update`. No Payload CMS, campos sem `access` definido permitem leitura e escrita a qualquer utilizador autorizado a criar/editar o documento.
2. O ciclo `collection.fields.map(...)` (`plugin.ts:69-79`) percorre apenas campos de topo; se o campo `role` estiver dentro de `tabs`, `row`, `collapsible` ou `group`, é silenciosamente ignorado (ficando dessincronizado quanto a `options` e `defaultValue`).

#### Impacto

Se a aplicação anfitriã permitir registo público ou edição de perfil próprio e esquecer o `access` ao nível do campo de função, um utilizador pode enviar `{ role: "admin" }` e escalar privilégios.

#### Remediação Recomendada

1. Quando `syncUserRolesField: true` e `selectField.access` não definir `create`/`update`, aplicar por omissão proteção restrita a `superAdminRole` (ou `() => false` se não houver `superAdminRole`), preservando qualquer `access` já configurado pelo programador.
2. Percorrer recursivamente contentores de layout (`tabs`, `row`, `collapsible`, `group`).

---

### `SEC-10` — `[password-policy]` Contaminação cruzada de PII entre utilizadores via _spread_ incondicional de `req.user`

- **Plugin**: `@payload-kit/password-policy`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-200 / CWE-840 (Exposição Indireta de PII / Lógica de Validação Incorreta)
- **Ficheiro**: `packages/password-policy/src/plugin.ts` (linhas 87–100)

#### Explicação Técnica

Em `createPasswordFieldValidator`:

```ts
const mergedData = {
  ...userRecord,
  ...siblingData,
  ...(fieldOptions?.data as Record<string, unknown> | undefined),
  password: value,
};
```

(Por contraste, o hook `beforeValidate` nas linhas 160–163 funde `originalDoc` + `data` e não faz _spread_ de `req.user`.)

#### Impacto

Quando um administrador autenticado (`req.user`) cria um novo utilizador ou altera a palavra-passe de outro utilizador cujo payload não inclui `name` ou `username`, `mergedData` herda o `name` e `username` **do administrador**. A palavra-passe do outro utilizador passa a ser rejeitada se coincidir com dados pessoais do administrador (causando falsos positivos e um oráculo indireto sobre o nome/username do administrador).

#### Remediação Recomendada

Incluir `userRecord` apenas quando o utilizador autenticado está a atualizar o **próprio** documento: `fieldOptions?.operation === "update" && fieldOptions?.id !== undefined && String(userRecord.id) === String(fieldOptions.id)`.

---

### `SEC-11` — `[password-policy]` Bypass da política em `resetPassword` quando o campo `password` está dentro de campos de layout

- **Plugin**: `@payload-kit/password-policy`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-521 (Bypass de Requisitos de Palavra-Passe Fraca)
- **Ficheiro**: `packages/password-policy/src/plugin.ts` (linhas 28–71)

#### Explicação Técnica

`attachPasswordFieldValidator` (`fields.map(...)`, linha 34) inspeciona apenas `collection.fields` de primeiro nível. Se uma coleção definir um campo `password` personalizado dentro de `tabs`, `row` ou `collapsible`, `hasPasswordField` fica `false` e o plugin acrescenta um segundo campo `password` no final do array (`linhas 60-70`). Em `resetPassword`, o Payload procura o primeiro campo com `name === "password"` em `flattenedFields`, encontrando o campo aninhado **sem** o validador de política.

#### Impacto

Em coleções que organizem o campo `password` dentro de `tabs`/`row`/`collapsible`, a redefinição de palavra-passe (`resetPassword`) contorna integralmente a política de palavras-passe.

#### Remediação Recomendada

Percorrer recursivamente campos de layout (`tabs`, `row`, `collapsible`) em `attachPasswordFieldValidator` antes de decidir acrescentar um campo `password` virtual no topo.

---

### `SEC-12` — `[audit-logs]` `includeFields` ignorado nos _snapshots_ automáticos de `create`, `delete` e globais

- **Plugin**: `@payload-kit/audit-logs`
- **Estado**: Aberto (verificado + nuance em globais)
- **Categoria**: CWE-532 (Inserção de Informação Sensível em Registos de Auditoria)
- **Ficheiros**:
  - `packages/audit-logs/src/hooks/after-change.ts` (linhas 69–71)
  - `packages/audit-logs/src/hooks/after-change-global.ts` (linhas 26, 64)
  - `packages/audit-logs/src/hooks/after-delete.ts` (linhas 24, 47)
  - `packages/audit-logs/src/types.ts` (linhas 38–43, 50–53)

#### Explicação Técnica

`types.ts` documenta `includeFields` como uma _allowlist_ explícita ("If provided, only changes to these fields are logged") e `trackSnapshot` com `@defaultValue false`. Contudo:

1. `after-change.ts` (`create`) e `after-delete.ts` (`delete`) gravam `snapshot` completo **por omissão** (`trackSnapshot !== false`) e passam `doc` inteiro a `sanitizeData(doc, snapshotExcludeFields)`, ignorando por completo `includeFields`.
2. Em `after-change-global.ts:26, 64`, `isTrackSnapshot` já tem o valor por omissão `false` (`Boolean(globalOptions.trackSnapshot)`), mas quando `trackSnapshot: true` é ativado, a linha 64 também chama `sanitizeData(doc, snapshotExcludeFields)` ignorando `globalOptions.includeFields`.

#### Impacto

Um programador que configure `includeFields: ["title", "status"]` para evitar registar PII ou segredos específicos da aplicação (ex.: NIF, IBAN, códigos de recuperação) em `audit-logs` acaba por persistir todo o documento no campo `snapshot` em cada `create`, `delete` ou atualização global com `trackSnapshot: true`.

#### Remediação Recomendada

Quando `includeFields` estiver configurado, filtrar o `snapshot` pela mesma _allowlist_ (além da redação de `excludeFields`), e alinhar o comportamento por omissão com o TSDoc/documentação.

---

### `SEC-13` — `[audit-logs]` _Stack overflow_ / travessia exponencial em `sanitizeValue`, expansão de `Buffer` e mutação via `"__proto__"`

- **Plugin**: `@payload-kit/audit-logs`
- **Estado**: Aberto (verificado)
- **Categoria**: CWE-674 (Recursão Não Controlada) / CWE-1321 (Manipulação de Protótipo)
- **Ficheiros**:
  - `packages/audit-logs/src/utils/sanitize.ts` (linhas 51–90)
  - `packages/audit-logs/src/utils/diff.ts` (linhas 60, 91–94)
  - `packages/audit-logs/src/hooks/after-change.ts` (linha 57)
  - `packages/audit-logs/src/hooks/after-change-global.ts` (linha 55)

#### Explicação Técnica

1. **Sem limite de profundidade**: `sanitizeValue` faz recursão ilimitada sobre objetos/arrays. Um campo `json` com ~10 000 níveis de aninhamento dispara `RangeError: Maximum call stack size exceeded`, que é engolido pelo `catch` do hook — permitindo a operação **sem gerar registo de auditoria**.
2. **Travessia exponencial em DAGs**: como `seen.delete(value)` corre no `finally` (`sanitize.ts:88`), grafos de objetos em memória com referências partilhadas em diamante sofrem complexidade $O(2^d)$.
3. **Expansão de buffers binários**: instâncias de `Buffer` / `Uint8Array` / `ArrayBuffer.isView` caem em `Object.entries(value)` (`sanitize.ts:79`) e são expandidas byte a byte num objeto JSON.
4. **Chave `"__proto__"`**: em `output[key] = ...` (`sanitize.ts:83`) e `diff[key] = ...` (`diff.ts:91`), se um campo JSON contiver uma chave própria `"__proto__"`, a atribuição invoca o _setter_ de `Object.prototype.__proto__` no objeto resultante. Se `"__proto__"` for a única chave alterada, `Object.keys(diff).length === 0` e o evento de auditoria é silenciosamente omitido (`after-change.ts:57`, `after-change-global.ts:55`).

#### Remediação Recomendada

1. Impor um limite `maxDepth` (ex.: 32–64, devolvendo `"[MaxDepth]"`) e tratar `ArrayBuffer.isView(value)` sem enumerar índices de bytes (ex.: `"[Binary]"`) e contar nós/chaves visitados se necessário.
2. Ignorar ou usar `Object.defineProperty` / `Object.create(null)` para chaves `"__proto__"`, `"constructor"` e `"prototype"` em `sanitizeValue` e `calculateDiff`.

---

### `SEC-22` — `[audit-logs]` Atualizações apenas a campos sensíveis (palavra-passe, API key, TOTP) são silenciosamente omitidas

- **Plugin**: `@payload-kit/audit-logs`
- **Estado**: **Novo**
- **Categoria**: CWE-778 (Registo Insuficiente de Eventos Críticos de Segurança)
- **Ficheiros**:
  - `packages/audit-logs/src/hooks/after-change.ts` (linhas 48–59)
  - `packages/audit-logs/src/hooks/after-change-global.ts` (linhas 47–57)
  - `packages/audit-logs/src/utils/diff.ts` (linhas 65–98)

#### Explicação Técnica

Quando `operation === "update"` e `trackDiff` está ativo (comportamento por omissão), `calculateDiff` ignora todas as chaves presentes em `DEFAULT_SENSITIVE_FIELDS` (`password`, `passwordHash`, `hash`, `salt`, `resetPasswordToken`, `apiKey`, `totpSecret`, etc.) e `DEFAULT_INTERNAL_FIELDS` (`updatedAt`).

Se uma operação `update` alterar **apenas** campos sensíveis (por exemplo, alteração ou redefinição de palavra-passe, rotação de `apiKey` ou configuração/alteração de segredo TOTP/MFA), `calculateDiff` devolve `{}`. De seguida, a guarda em `after-change.ts:57`:

```ts
if (operation === "update" && isTrackDiff && diff && Object.keys(diff).length === 0) {
  return doc;
}
```

aborta silenciosamente a criação do registo de auditoria.

#### Impacto

Alterações de conta críticas para a segurança (redefinição de palavra-passe, alteração de palavra-passe, rotação de chaves de API, alteração de MFA/TOTP) produzem **zero** registos no rasto de auditoria por omissão, a menos que um campo não sensível seja modificado no mesmo pedido.

#### Remediação Recomendada

Detetar quando campos sensíveis/excluídos sofreram alteração (sem registar os valores secretos — por exemplo, registando um marcador `"[REDACTED]"` no diff ou metadado `sensitiveFieldsChanged: true` / lista de nomes dos campos sensíveis alterados) e não suprimir o registo de auditoria nesses casos, continuando a suprimir apenas gravações no-op que só tocam em `updatedAt`.

---

### `SEC-23` — `[CI/CD]` GitHub Actions sem _pin_ por SHA, imagem `:latest` no Semgrep e `npx --yes wrangler@4` sem versão fixa

- **Área**: Infraestrutura / CI/CD
- **Estado**: **Novo**
- **Categoria**: CWE-829 (Inclusão de Funcionalidade de Esfera Não Confiável) / CWE-1357
- **Ficheiros**:
  - `.github/workflows/release.yml` (linhas 25, 29, 31 — job com `contents: write` e `id-token: write` para npm Trusted Publishing)
  - `.github/workflows/docs.yml` (linhas 24, 26, 28, 48 — `npx --yes wrangler@4 pages deploy` com `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`)
  - `.github/workflows/security.yml` (linhas 22, 24, 26, 36, 38 — `image: semgrep/semgrep:latest`)
  - `.github/workflows/ci.yml` (linhas 22, 24, 26, 59, 61, 63, 80, 97, 100)

#### Explicação Técnica

Embora `pnpm-workspace.yaml` e `renovate.json` imponham controlos rigorosos de cadeia de fornecimento nas dependências npm (`minimumReleaseAge: 4320`, `trustPolicy: no-downgrade`, `allowBuilds: { esbuild: true }`, e `helpers:pinGitHubActionDigests` em `renovate.json:6`):

1. Todos os workflows referenciam GitHub Actions por tags mutáveis (`@v7`, `@v6`), incluindo `release.yml` que detém permissões `id-token: write` e `contents: write`.
2. `security.yml:36` executa o container `semgrep/semgrep:latest` (tag mutável).
3. `docs.yml:48` executa `npx --yes wrangler@4 pages deploy ...` em tempo de deploy, contornando `pnpm-lock.yaml`, `minimumReleaseAge` e `trustPolicy` com acesso direto a `CLOUDFLARE_API_TOKEN`.

#### Impacto

O comprometimento de uma tag de GitHub Action, da imagem `semgrep/semgrep:latest` ou de uma release recente do pacote `wrangler` no npm permitiria execução arbitrária de código em CI com acesso a tokens OIDC de publicação npm (`release.yml`) ou credenciais de deploy Cloudflare (`docs.yml`).

#### Remediação Recomendada

1. Fixar todas as GitHub Actions ao SHA de commit completo (40 caracteres) com comentário da versão semântica.
2. Fixar `semgrep/semgrep` a uma versão/digest imutável em `security.yml`.
3. Declarar `wrangler` como `devDependency` fixa no repositório (gerida por `pnpm-lock.yaml` e pelas políticas de `pnpm-workspace.yaml`) e executar `pnpm exec wrangler ...` em vez de `npx --yes wrangler@4`.

---

## Achados de Severidade Baixa, Infraestrutura e Documentação

### `SEC-14` — `[audit-logs]` Spoofing de IP por omissão no 1.º elemento de `x-forwarded-for` e parsing permissivo de sufixos

- **Estado**: Aberto (verificado)
- **Ficheiro**: `packages/audit-logs/src/utils/client-ip.ts` (linhas 33–44, 85–93)
- **Detalhes**:
  1. Sem `resolveClientIp` configurado, `getClientIp` lê o elemento **mais à esquerda** de `x-forwarded-for` (controlável pelo cliente atrás de proxies padrão como Nginx/ALB/Caddy que fazem _append_ à direita).
  2. Em `unwrapIpCandidate`: as linhas 34–37 ignoram qualquer lixo após `]` em endereços IPv6 (ex.: `[2001:db8::1]garbage`), e as linhas 40–43 cortam tudo após `:` sem validar se o sufixo é uma porta numérica válida (ex.: `192.0.2.1:notaport`).
- **Recomendação**: Avaliar alterar o comportamento por omissão para `forwardedFor({ trustedHops: 1 })` (ou exigir opt-in explícito) e validar o formato `:porta` (`^\d{1,5}$`, `1..65535`) em both IPv4 e `[IPv6]:porta` em `unwrapIpCandidate`.

### `SEC-15` — `[internal/utils]` `isDefaultAdminUser` falha aberto sem `user.collection` e faz fallback a `role`/`roles`

- **Estado**: Aberto (verificado)
- **Ficheiro**: `internal/utils/src/admin-access.ts` (linhas 36–48)
- **Detalhes**:
  1. `if (expectedCollectionSlug && typeof record.collection === "string" && record.collection !== expectedCollectionSlug)`: se `req.user` vier sem propriedade `collection` (ou não-string), o filtro `expectedCollectionSlug` é ignorado (_fail-open_).
  2. Quando `rolesField` é explicitamente especificado (ex.: `"orgRole"`) mas está ausente no documento do utilizador, o ternário faz fallback silencioso para `record.role` / `record.roles`.
- **Recomendação**: Falhar fechado (`record.collection !== expectedCollectionSlug`) quando `expectedCollectionSlug` estiver definido (atualizando `internal/utils/__tests__/admin-access.test.ts:15` em conformidade), e não fazer fallback a `role`/`roles` quando `rolesField` for passado explicitamente.

### `SEC-16` — `[oidc]` Duplo `decodeURIComponent` em `returnTo`, comparação não constante em `savedState` e `oidcSub` sem `unique`

- **Estado**: Aberto (verificado)
- **Ficheiros**: `packages/oidc/src/endpoints/callback-validation.ts` (linhas 73–76, 97–105), `packages/oidc/src/collection.ts` (linhas 18–22)
- **Detalhes**:
  1. `parseCookies` do Payload já aplica `decodeURIComponent`; chamar `decodeURIComponent(rawReturnTo)` novamente descodifica duas vezes (corrompendo query params com `%25` e transformando `/%2Fevil.com` em `//evil.com`, atualmente mitigado pela segunda validação em `callback-session.ts:134`).
  2. `savedState !== state` na linha 76 não usa comparação em tempo constante (`crypto.timingSafeEqual`).
  3. O campo `oidcSub` tem `index: true`, mas não `unique: true` (defesa em profundidade contra condições de corrida).
- **Recomendação**: Remover o `decodeURIComponent` redundante e sanitizar `returnTo` diretamente em `validateCallbackRequest`; comparar `savedState` com `timingSafeEqual`; adicionar `unique: true` em `oidcSub`.

### `SEC-17` — `[rbac]` `user.capabilities` sem `Object.hasOwn`, `Array` como `Where`, `hasCapability(admin, "")`, matcher e docs `not()`

- **Estado**: Aberto (verificado)
- **Ficheiros**: `packages/rbac/src/capabilities/resolver.ts` (linha 112), `packages/rbac/src/access/combinators.ts` (linhas 43, 106, 144–148), `packages/rbac/src/access/field-combinators.ts` (linhas 95–101), `packages/rbac/src/capabilities/checker.ts` (linhas 35–37), `packages/rbac/src/capabilities/matcher.ts` (linhas 34–37)
- **Detalhes**:
  1. `Array.isArray(user.capabilities)` não verifica `Object.hasOwn(user, "capabilities")`.
  2. `and()` e `or()` aceitam `Array` como cláusula `Where` válida (falta `!Array.isArray(resultItem)`).
  3. `hasCapability(superAdminUser, "")` devolve `true` porque o atalho de `superAdminRole` corre antes da validação da string `capability`.
  4. `doesMatchCapability(":*", ":x")` e `doesMatchCapability("orders:*", "orders:")` devolvem `true`.
  5. Os exemplos TSDoc `delete: not(requireRole("customer"))` e `read: fieldNot(requireFieldRole("customer"))` concedem acesso a utilizadores **não autenticados** (`!false === true`); devem usar `and(requireAuth(), not(requireRole("customer")))`.

### `SEC-18` — `[audit-logs]` Control chars em `userEmail`/`summary`, C1/BiDi em `stripControlChars`, `/prune` sempre exposto e `prune-task`

- **Estado**: Aberto (verificado)
- **Ficheiros**: `internal/utils/src/sanitize.ts` (linhas 2–5), `packages/audit-logs/src/hooks/after-change.ts` (linhas 43–46, 62–67), `packages/audit-logs/src/hooks/after-change-global.ts` (linhas 42–45, 60–62), `packages/audit-logs/src/hooks/after-delete.ts` (linhas 41–46), `packages/audit-logs/src/hooks/after-login.ts` (linhas 34–36, 41), `packages/audit-logs/src/hooks/after-logout.ts` (linhas 39–40, 45), `packages/audit-logs/src/collections/audit-logs.ts` (linhas 50–56), `packages/audit-logs/src/tasks/prune-task.ts` (linhas 61–72), `packages/audit-logs/src/utils/prune.ts` (linhas 85–103)
- **Detalhes**:
  1. `userEmail` e `summary` não removem caracteres de controlo nem limitam comprimento; `after-login`/`after-logout` usam `userRecord.id ? ...` (falha para ID numérico `0`).
  2. `CONTROL_CHARS_STRIP_REGEX` remove C0+DEL, mas não C1 (`\u{0080}-\u{009F}`), separadores de linha Unicode (`\u{2028}-\u{2029}`) nem controlos BiDi.
  3. `POST /api/<collectionSlug>/prune` está registado mesmo quando `options.retention` não está configurado, permitindo a um admin comprometido eliminar o histórico com `{ "maxRecords": 1 }` sem registo persistente na coleção de auditoria.
  4. `prune-task.ts` e `pruneAuditLogs()` não validam se `days`/`maxRecords` são inteiros positivos (um `maxRecords` fracionário < 1 pode produzir `limit` truncado a `0` no adaptador de BD).

### `SEC-19` — `[password-policy]` Bypass de `rejectPersonalInfo` em emails com segmentos curtos e `hasRepeatedCharacters` sem `/s`

- **Estado**: Aberto (verificado)
- **Ficheiro**: `packages/password-policy/src/rules.ts` (linhas 120–131, 242–244)
- **Detalhes**:
  1. Em `extractPersonalTokens`, `if (field === "email") continue;` ignora a normalização do `localPart` completo; emails como `di.og@empresa.pt` ou `a.b.c.d@empresa.pt` produzem 0 tokens após divisão em segmentos `< 4` caracteres.
  2. `/(.)\1{2,}/u` sem a flag `/s` (`dotAll`) não deteta repetições de `\n`, `\r`, `\u2028` ou `\u2029`.

### `SEC-20` — `[language-pt-pt]` `deepMerge` não sanitiza nem clona recursivamente objetos novos inexistentes em `target`

- **Estado**: Aberto (verificado)
- **Ficheiro**: `packages/language-pt-pt/src/plugin.ts` (linhas 43–45, 135)
- **Detalhes**: Se `overrides` incluir uma chave de objeto inexistente em `target`, `sourceValue` é atribuído por referência (`output[key] = sourceValue`) sem passar recursivamente pelo filtro `FORBIDDEN_MERGE_KEYS`; `languageKey` também não valida contra `FORBIDDEN_MERGE_KEYS`.

### `SEC-21` — `[CI / Docs]` Semgrep omite `internal/` e `SECURITY.md` desatualizado

- **Estado**: Aberto (verificado)
- **Ficheiros**: `.github/workflows/security.yml` (linha 59), `SECURITY.md` (linha 54)
- **Detalhes**:
  1. `.github/workflows/security.yml` executa Semgrep sobre `packages apps/website/src`, deixando de fora `internal` (`internal/utils/src/`), apesar de `internal/*` estar explicitamente no âmbito em `SECURITY.md:36`.
  2. `SECURITY.md:54` afirma que `superAdminRole` tem o valor por omissão `"admin"`, quando na implementação atual (`packages/rbac/src/capabilities/checker.ts:29-32`) já foi endurecido para `null` (desativado por omissão).

### `SEC-24` — `[rbac]` `rolesFieldName: ""` contorna o isolamento de campo explícito em `resolveUserRoles`

- **Estado**: **Novo**
- **Ficheiro**: `packages/rbac/src/roles/checker.ts` (linhas 30–52)
- **Detalhes**: Se `rolesFieldName` (ou o argumento string `optionsOrFieldName`) for `""`, `explicitFieldName` é `""` (não `undefined`), `fieldName` fica `""`, e a guarda `if (explicitFieldName) { return []; }` avalia como `false` por falsiness, caindo para o fallback `user.roles` / `user.role` (linhas 55–65) e violando a garantia de isolamento.
- **Recomendação**: Verificar `if (explicitFieldName !== undefined)` e rejeitar/normalizar `rolesFieldName` vazio ou apenas com espaços.

### `SEC-25` — `[rbac]` `anonymousRole` não é normalizado com `.trim()` nem rejeita espaços em branco

- **Estado**: **Novo**
- **Ficheiros**: `packages/rbac/src/roles/checker.ts` (linhas 24–27), `packages/rbac/src/capabilities/resolver.ts` (linhas 87–92)
- **Detalhes**: Ao contrário das funções atribuídas a utilizadores (que passam por `.trim()` e filtro `.length > 0`), `anonymousRole` usa apenas `anonymousRole ? [anonymousRole] : []`. Uma string `"   "` devolve `["   "]` em `resolveUserRoles(null)`.
- **Recomendação**: Aplicar `.trim()` e tratar strings vazias como `null`.

### `SEC-26` — `[audit-logs]` Passagem de `req` partilhado envenena a transação PostgreSQL (`25P02`) e quebra a garantia _non-blocking_

- **Estado**: **Novo**
- **Ficheiros**: `packages/audit-logs/src/hooks/after-change.ts` (linhas 80, 97–103), `after-change-global.ts` (linhas 72, 89–94), `after-delete.ts` (linhas 55, 71–76), `after-login.ts` (linhas 46, 61–66), `after-logout.ts` (linhas 50, 65–70)
- **Detalhes**: Todos os hooks comentam `"Non-blocking fallback to guarantee primary business transactions succeed"` e envolvem `req.payload.create({ ..., req })` num `try/catch`. Contudo, ao passar `req`, o insert participa na transação DB do pedido (`req.transactionID`). Em PostgreSQL, qualquer erro SQL (violação de FK em `SEC-05`, byte nulo `\u0000` em texto/JSON `UTF8 0x00`, ou erro de restrição) coloca a transação em estado abortado (`25P02`), fazendo falhar o commit da operação principal mesmo após o `catch` em JavaScript.
- **Recomendação**: Sanitizar bytes nulos (`\u0000`) em textos/JSON e avaliar omitir `req` (ou isolar a transação) caso se pretenda que o registo de auditoria seja verdadeiramente não bloqueante, ou documentar explicitamente o acoplamento transacional.

### `SEC-27` — `[audit-logs]` `BigInt` falha na serialização e `Map`/`Set`/`RegExp` colapsam para `{}` em `sanitizeValue`

- **Estado**: **Novo**
- **Ficheiros**: `packages/audit-logs/src/utils/sanitize.ts` (linhas 60–86), `packages/audit-logs/src/utils/diff.ts` (linhas 35–41)
- **Detalhes**:
  1. `typeof value !== "object"` devolve `BigInt` intacto; `JSON.stringify` em `isEqual` (`diff.ts:37`) e a serialização JSON na inserção lançam `TypeError`, fazendo o `catch` do hook descartar o registo de auditoria.
  2. `Map`, `Set` e `RegExp` caem em `Object.entries(value)` (`sanitize.ts:79`) e colapsam silenciosamente para `{}`.
- **Recomendação**: Tratar explicitamente `typeof value === "bigint"` (`value.toString()`), `RegExp` (`value.toString()`), `Set` (`Array.from(...)`) e `Map` (`Object.fromEntries` com proteção de protótipo).

### `SEC-28` — `[audit-logs]` Fallback de `userEmail` atribui `user.id` numérico sem coerção `String(...)`

- **Estado**: **Novo**
- **Ficheiros**: `packages/audit-logs/src/hooks/after-change.ts` (linha 45), `after-change-global.ts` (linha 44), `after-delete.ts` (linha 43), `packages/audit-logs/src/collections/audit-logs.ts` (linhas 119–125)
- **Detalhes**: Quando `req.user` não tem `email` nem `name` (ex.: utilizador de serviço/API key) e `user.id` é numérico (SQLite/Postgres serial), `userEmail` recebe um `number` num campo `type: "text"` (ao contrário de `after-login.ts:35`, que usa `String(...)`).
- **Recomendação**: Coagir `user.id` com `String(user.id)`.

### `SEC-29` — `[CI/CD]` Interpolação direta de `${{ github.base_ref }}` em `ci.yml` e ausência de `permissions: {}` no topo de `release.yml`

- **Estado**: **Novo**
- **Ficheiros**: `.github/workflows/ci.yml` (linha 91), `.github/workflows/release.yml` (nível de topo)
- **Detalhes**:
  1. `.github/workflows/ci.yml:91` interpola `"origin/${{ github.base_ref }}...HEAD"` diretamente num bloco `run:` em vez de o passar via variável `env:`.
  2. `.github/workflows/release.yml` omite `permissions: {}` ao nível de topo (definindo apenas no job `release`), ao contrário de `ci.yml`, `docs.yml` e `security.yml`.
- **Recomendação**: Passar `BASE_REF: ${{ github.base_ref }}` via `env:` em `ci.yml` e adicionar `permissions: {}` no topo de `release.yml`.

---

## Controlos Positivos e Remediações Verificadas

Os seguintes controlos da arquitetura base e das remediações anteriores foram verificados como corretamente implementados:

- **`@payload-kit/oidc`**:
  - Revogação _fail-closed_ de funções quando um utilizador existente é removido de todos os grupos mapeados sem `defaultRole`; `findExistingUser` impede reatribuição de `oidcSub` diferente e bloqueia contas bloqueadas (`assertAccountNotLocked`).
  - `getOidcDiscovery`, `exchangeCodeForTokens` e `fetchUserInfo` com `redirect: "error"` e `AbortSignal.timeout`; `document.issuer` obrigatório e validado; endpoints HTTPS obrigatórios em produção.
  - _Kill-switch_ `sso-settings` _fail-closed_ em erro de base de dados; cookies temporários com prefixo `__Host-`, `HttpOnly`, `SameSite=Lax` e `Secure` derivado de `NODE_ENV === "production"` ou `serverUrl.startsWith("https://")`; `Cache-Control: no-store` nas respostas de autenticação.
  - PKCE `S256` (64 bytes), `nonce` obrigatório, assinatura HMAC-SHA256 do `state` com `timingSafeEqual`, allowlist estrita de algoritmos assimétricos no `id_token`, validação de `aud`/`iss`/`azp`/`nonce` e consistência de `sub`.
  - Proteção robusta contra _open redirects_ (`isSafeReturnToUrl`), códigos de erro em allowlist (`KNOWN_SSO_ERROR_CODES`) e fronteira RSC/Client limpa.
- **`@payload-kit/rbac`**:
  - `and()`, `fieldAnd()`, `or()`, `fieldOr()`, `hasAnyRole([])`, `hasAllRoles([])`, `hasAnyCapability(..., [])` e `hasAllCapabilities(..., [])` _fail-closed_; `not()` lança `TypeError` em valores não booleanos; `doesMatchCapability("", "")` devolve `false`.
  - `resolveRoleCapabilities` usa `Object.hasOwn` e deteta ciclos (`visitedRoles`).
  - `allowDirectUserCapabilities` desativado por omissão (`false`) e `superAdminRole` desativado por omissão (`null`).
  - `readOnlyField()` e `systemOnlyField()` usam `nobodyField` (`() => false`) para escrita (e leitura em `systemOnlyField`).
- **`@payload-kit/audit-logs`**:
  - Imutabilidade por omissão (`create: () => false`, `update: () => false`, `delete: () => false`), prevenção de recursão (`skipAudit: true`), e acesso `read` por omissão com `isDefaultAdminUser`.
  - Redação _case-insensitive_ alargada (`DEFAULT_SENSITIVE_FIELDS`: `apiKeyIndex`, tokens, hashes, segredos) aplicada **antes** de `isEqual` em `calculateDiff`.
  - Presets _opt-in_ de IP (`clientIpResolvers`), validação com `node:net` (`isIP`), `User-Agent` sanitizado e limitado a 512 caracteres.
  - Endpoint `POST /prune` autenticado, validado com Zod, com limites máximos (`36_500` dias, lotes de `1000`) e devolução de `400` em JSON malformado/inválido.
- **`@payload-kit/password-policy` & `@payload-kit/language-pt-pt`**:
  - Lookup seguro com `Object.hasOwn` em `failedRule.messages[locale]`; expressões regulares lineares sem ReDoS.
  - Guarda contra chaves de protótipo (`FORBIDDEN_MERGE_KEYS`) e `Object.hasOwn` em `deepMerge` para chaves existentes.
- **Cadeia de Fornecimento (`pnpm-workspace.yaml`, `renovate.json`)**:
  - `allowBuilds` restrito a `{ esbuild: true }`, `minimumReleaseAge: 4320` (3 dias) e `trustPolicy: no-downgrade` no `pnpm-workspace.yaml`; `osvVulnerabilityAlerts: true` no `renovate.json`.

---

## Adoção de Type Guards Partilhados (`@payload-kit/internal-utils/guards`)

Foi criado o módulo partilhado `internal/utils/src/guards.ts` (`@payload-kit/internal-utils/guards`), com zero dependências de runtime (incluído no bundle por `tsdown`), contendo: `isRecord`, `isNonEmptyString`, `isBoolean`, `isFiniteNumber`, `isPositiveInteger`, `isIdValue`, `getOwnProperty`, `getOwnString`, `getOwnNonEmptyString` e `getOwnStringArray`.

### Já migrados

- `internal/utils/src/admin-access.ts` (`isRecord`, `getOwnString`, `getOwnProperty`)
- `packages/audit-logs/src/utils/actor.ts` (`isRecord`, `isIdValue`, `getOwnProperty`, `getOwnNonEmptyString`)
- `packages/rbac/src/roles/checker.ts` (`isRecord`, `getOwnString`, `getOwnNonEmptyString`, `getOwnStringArray`)

### Locais ainda por atualizar para os guards partilhados

| Pacote            | Ficheiro e Linhas                                                     | Padrão Atual                                                                                                                             | Guard Recomendado                                                                                                                   | Relação `SEC-*` |
| ----------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `rbac`            | `packages/rbac/src/access/combinators.ts:43, 106, 154`                | `typeof resultItem === "object" && resultItem !== null`; `typeof result === "boolean"`                                                   | `isRecord(resultItem)` (rejeita `Array`); `isBoolean(result)`                                                                       | `SEC-17`        |
| `rbac`            | `packages/rbac/src/access/field-combinators.ts:108`                   | `!isResult` sem verificar booleano                                                                                                       | `isBoolean(isResult)`                                                                                                               | `SEC-08`        |
| `rbac`            | `packages/rbac/src/capabilities/resolver.ts:34, 86, 90, 119`          | `!user \|\| typeof user !== "object"`, `Object.hasOwn`, `typeof cap === "string" && cap.trim().length > 0`                               | `isRecord(user)`, `getOwnProperty`, `getOwnStringArray(user, "capabilities")`                                                       | `SEC-17`        |
| `oidc`            | `packages/oidc/src/lib/http.ts:222, 289, 292`                         | Helper duplicado `isRecord` (`Boolean(v) && typeof v === "object" && !Array.isArray(v)`); `typeof body.error === "string" && body.error` | Importar `isRecord` e `getOwnNonEmptyString` de `@payload-kit/internal-utils/guards`                                                | —               |
| `oidc`            | `packages/oidc/src/lib/id-token-verifier.ts:112-143`                  | `typeof payload.iss !== "string" \|\| !payload.iss`; falta check de `exp`                                                                | `isNonEmptyString(payload.iss)` e `isFiniteNumber(payload.exp)`                                                                     | `SEC-07`        |
| `oidc`            | `packages/oidc/src/lib/discovery.ts:141`                              | `typeof document.issuer !== "string" \|\| !document.issuer.trim()`                                                                       | `!isNonEmptyString(document.issuer)`                                                                                                | —               |
| `oidc`            | `packages/oidc/src/lib/token.ts:75, 164, 199`                         | `typeof data.access_token !== "string" \|\| !data.access_token`, `typeof claims.sub !== "string"`                                        | `isNonEmptyString(...)`                                                                                                             | —               |
| `oidc`            | `packages/oidc/src/lib/role-resolver.ts:20, 27, 113-121`              | `typeof current !== "object"`, `Object.hasOwn(current, segment)`, `Object.hasOwn(mappingTable, group)`                                   | `isRecord(current)`, `getOwnProperty(...)`                                                                                          | —               |
| `oidc`            | `packages/oidc/src/lib/settings.ts:104`                               | `typeof globalDocument?.autoCreateUser === "boolean"`                                                                                    | `isBoolean(globalDocument?.autoCreateUser)`                                                                                         | —               |
| `oidc`            | `packages/oidc/src/lib/crypto.ts:82, 137`                             | `!signedState \|\| typeof signedState !== "string"`, `typeof maxAge === "number"`                                                        | `isNonEmptyString(signedState)`, `isFiniteNumber(maxAge)`                                                                           | —               |
| `oidc`            | `packages/oidc/src/endpoints/callback-user-sync.ts:77, 208, 273, 347` | `typeof collectionAuth === "object"`, `typeof existingUser.loginAttempts === "number"`                                                   | `isRecord(collectionAuth)`, `isFiniteNumber(...)`, `isNonEmptyString(...)`                                                          | —               |
| `oidc`            | `packages/oidc/src/endpoints/callback-session.ts:44`                  | `typeof collectionConfig.auth === "object"`                                                                                              | `isRecord(collectionConfig.auth)`                                                                                                   | —               |
| `audit-logs`      | `packages/audit-logs/src/utils/prune.ts:62, 85`                       | `typeof days === "number" && Number.isFinite(days) && days > 0`                                                                          | `isPositiveInteger(days)` / `isPositiveInteger(maxRecords)`                                                                         | `SEC-18`        |
| `audit-logs`      | `packages/audit-logs/src/utils/client-ip.ts:56, 124`                  | `typeof rawIp !== "string"`, `typeof options.trustedHops === "number"`                                                                   | `isNonEmptyString(rawIp)`, `isPositiveInteger(options.trustedHops)`                                                                 | `SEC-14`        |
| `audit-logs`      | `packages/audit-logs/src/plugin.ts:36, 41, 76, 81, 236`               | `collections && typeof collections === "object"`, `typeof options === "object"`, `typeof retention?.job === "object"`                    | `isRecord(...)`                                                                                                                     | —               |
| `audit-logs`      | `packages/audit-logs/src/tasks/prune-task.ts:15`                      | `typeof retention?.job === "object"`                                                                                                     | `isRecord(retention?.job)`                                                                                                          | `SEC-18`        |
| `audit-logs`      | `packages/audit-logs/src/utils/diff.ts:35`                            | `typeof a === "object" && a !== null && typeof b === "object" && b !== null`                                                             | `isRecord(a) && isRecord(b)` (atenção a arrays/Date)                                                                                | `SEC-13`        |
| `password-policy` | `packages/password-policy/src/plugin.ts:23, 79, 88, 92, 158`          | `req?.user && typeof req.user === "object"`, `typeof value !== "string" \|\| value.length === 0`                                         | `isRecord(...)`, `isNonEmptyString(...)` _(adicionar `@payload-kit/internal-utils` em `devDependencies`)_                           | `SEC-10`        |
| `password-policy` | `packages/password-policy/src/validator.ts:27, 30`                    | `Object.hasOwn(failedRule.messages, locale)`                                                                                             | `getOwnString(failedRule.messages, locale)`                                                                                         | —               |
| `language-pt-pt`  | `packages/language-pt-pt/src/plugin.ts:29, 34-35`                     | `Object.hasOwn(target, key)`, `typeof sourceValue === "object" && typeof targetValue === "object"`                                       | `getOwnProperty`, `isRecord(sourceValue) && isRecord(targetValue)` _(adicionar `@payload-kit/internal-utils` em `devDependencies`)_ | `SEC-20`        |

---

## Plano de Remediação Priorizado

1. **P0 (Concluído — Severidade Alta)**:
   - ~~`SEC-01` e `SEC-02` (`rbac`)~~ — **Resolvido** (`d6994b5`).
   - ~~`SEC-03` (`oidc`)~~ — **Resolvido** (`d6994b5`, juntamente com `SEC-06`).
   - ~~`SEC-04` (`password-policy`)~~ — **Resolvido** (`d6994b5`).
   - ~~`SEC-05` (`audit-logs`)~~ — **Resolvido** (`d6994b5`, juntamente com `SEC-28`).
2. **P1 (Próximo — Severidade Média)**:
   - `SEC-07` (`oidc`): exigir `isFiniteNumber(payload.exp)` em `verifyIdToken`.
   - `SEC-08` e `SEC-09` (`rbac`): `fieldNot`/`fieldOr`/`fieldAnd` estritos com `isBoolean`; proteção de escrita por omissão e travessia recursiva em `syncUserRolesField`.
   - `SEC-10` e `SEC-11` (`password-policy`): restringir fallback de `req.user` ao próprio documento e percorrer campos de layout em `attachPasswordFieldValidator`.
   - `SEC-12`, `SEC-13` e `SEC-22` (`audit-logs`): respeitar `includeFields` em snapshots, limitar profundidade / tratar `Buffer` / proteger `"__proto__"` em `sanitizeValue`/`calculateDiff`, e registar alterações a campos sensíveis sem expor os segredos.
   - `SEC-23` (`CI/CD`): fixar GitHub Actions por SHA, fixar versão/digest do `semgrep/semgrep` e substituir `npx --yes wrangler@4` por dependência fixa em `pnpm-lock.yaml`.
3. **P2 (Endurecimento contínuo — Baixa / Infra / Docs)**:
   - `SEC-14` a `SEC-21`, `SEC-25`, `SEC-26`, `SEC-27` e `SEC-29`, incluindo `internal` no Semgrep em `.github/workflows/security.yml`, correção de `SECURITY.md` e conclusão da migração para `@payload-kit/internal-utils/guards`.
