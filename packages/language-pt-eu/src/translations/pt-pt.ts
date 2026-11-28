import type { Language } from "@payloadcms/translations";
import { pt as defaultPt } from "@payloadcms/translations/languages/pt";

/**
Complete European Portuguese (`pt-PT` / `pt-EU`) translation dictionary for Payload CMS v3.

@remarks
Built upon the base structure of `@payloadcms/translations/languages/pt` (Brazilian Portuguese),
systematically localized to European Portuguese syntax, terminology, and orthography:

- **Key Terminology**:
  - "utilizador" instead of "usuário"
  - "palavra-passe" instead of "senha"
  - "ficheiro" instead of "arquivo"
  - "guardar" instead of "salvar"
  - "eliminar" instead of "excluir" / "deletar"
  - "lixo" instead of "lixeira"
  - "iniciar sessão" / "terminar sessão" instead of "login" / "log out"
  - "separador" instead of "aba"
  - "ecrã" instead of "tela"

- **Verbal Aspects**:
  - Continuous actions use the European Portuguese periphrastic infinitive ("A guardar…", "A carregar…", "A eliminar…")
    rather than the Brazilian Portuguese gerund ("Salvando...", "Carregando...", "Deletando...").

- **Bug Fixes**:
  - Resolves the leaked system prompt text present in the official Payload `general.restoring` entry.

@see {@link https://payloadcms.com/docs/admin/localization} Payload CMS i18n Documentation
@public
*/
export const ptPT: Language = {
  ...defaultPt,
  dateFNSKey: "pt",
  translations: {
    ...defaultPt.translations,
    authentication: {
      ...defaultPt.translations.authentication,
      emailSent: "Email enviado",
      emailVerified: "Email verificado com sucesso.",
      loginUser: "Iniciar sessão",
      accountOfCurrentUser: "Conta do utilizador ativo",
      alreadyLoggedIn: "Sessão já iniciada",
      backToLogin: "Voltar ao início de sessão",
      beginCreateFirstUser: "Para começar, crie o seu primeiro utilizador.",
      changePassword: "Alterar palavra-passe",
      checkYourEmailForPasswordReset:
        "Se o endereço de email estiver associado a uma conta, receberá instruções para redefinir a sua palavra-passe em breve. Por favor, verifique a sua pasta de spam ou lixo eletrónico se não encontrar o email na caixa de entrada.",
      confirmPassword: "Confirmar palavra-passe",
      createFirstUser: "Criar primeiro utilizador",
      emailOrUsername: "Email ou nome de utilizador",
      enableAPIKey: "Ativar chave de API",
      forgotPassword: "Esqueci-me da palavra-passe",
      forgotPasswordEmailInstructions:
        "Por favor, introduza o seu email abaixo. Receberá um email com instruções para gerar uma nova palavra-passe.",
      forgotPasswordQuestion: "Esqueceu-se da palavra-passe?",
      forgotPasswordUsernameInstructions:
        "Introduza o seu nome de utilizador abaixo. As instruções para redefinir a sua palavra-passe serão enviadas para o endereço de email associado ao seu nome de utilizador.",
      generateNewAPIKey: "Gerar nova chave de API",
      generatingNewAPIKeyWillInvalidate:
        "Gerar uma nova chave de API <1>invalidará</1> a chave anterior. Tem a certeza de que deseja continuar?",
      logBackIn: "Iniciar sessão novamente",
      loggedIn: "Para iniciar sessão como outro utilizador, deve terminar a sessão primeiro.",
      loggedInChangePassword:
        "Para alterar a sua palavra-passe, aceda à sua <0>conta</0> e edite a palavra-passe aí.",
      loggedOutInactivity: "A sua sessão foi terminada por inatividade.",
      loggedOutSuccessfully: "Sessão terminada com sucesso.",
      loggingOut: "A terminar sessão…",
      login: "Iniciar sessão",
      loginAttempts: "Tentativas de início de sessão",
      loginWithAnotherUser:
        "Para iniciar sessão como outro utilizador, deve terminar a sessão primeiro.",
      logOut: "Terminar sessão",
      logout: "Terminar sessão",
      logoutSuccessful: "Sessão terminada com sucesso.",
      logoutUser: "Terminar sessão",
      newAccountCreated:
        'Uma nova conta acaba de ser criada para que possa aceder a <a href="{{serverURL}}">{{serverURL}}</a>. Por favor, clique na hiperligação a seguir ou cole o URL abaixo no seu navegador para verificar o seu email: <a href="{{verificationURL}}">{{verificationURL}}</a><br> Após a verificação do email, poderá iniciar sessão.',
      newPassword: "Nova palavra-passe",
      passwordResetSuccessfully: "Redefinição de palavra-passe realizada com sucesso.",
      resetPassword: "Redefinir palavra-passe",
      resetPasswordExpiration: "Tempo limite para redefinição de palavra-passe",
      resetPasswordToken: "Token para redefinição de palavra-passe",
      resetYourPassword: "Redefinir a sua palavra-passe",
      successfullyRegisteredFirstUser: "Primeiro utilizador registado com sucesso.",
      username: "Nome de utilizador",
      usernameNotValid: "O nome de utilizador fornecido não é válido",
      verifyUser: "Verificar utilizador",
      verifyYourEmail: "Verifique o seu email",
      youAreInactive:
        "Não está ativo há algum tempo e a sua sessão será automaticamente terminada em breve, para sua própria segurança. Deseja manter a sessão ativa?",
      youAreReceivingResetPassword:
        "Está a receber esta mensagem porque você (ou outra pessoa) solicitou a redefinição da palavra-passe da sua conta. Por favor, clique na hiperligação a seguir ou cole-a no seu navegador para concluir o processo:",
      youDidNotRequestPassword:
        "Se não fez este pedido, por favor ignore este email e a sua palavra-passe permanecerá inalterada.",
    },
    dashboard: {
      ...defaultPt.translations.dashboard,
      editDashboard: "Editar painel",
      editingDashboard: "A editar o painel",
      resetLayout: "Repor disposição",
      deleteWidget: "Eliminar widget {{id}}",
      discardMessage:
        "Tem alterações não guardadas no esquema do seu painel. Tem a certeza de que as deseja descartar?",
      noItems:
        'Não existem widgets no seu painel. Pode adicioná-los a partir do menu "Painel", localizado na barra superior.',
    },
    error: {
      ...defaultPt.translations.error,
      insufficientClipboardPermissions:
        "Acesso à área de transferência negado. Verifique as permissões da área de transferência.",
      logoutFailed: "Falha ao terminar sessão.",
      previewing: "Ocorreu um problema ao pré-visualizar este documento.",
      unverifiedEmail: "Por favor, verifique o seu email antes de iniciar sessão.",
      followingFieldsInvalid_one: "O seguinte campo é inválido:",
      followingFieldsInvalid_other: "Os seguintes campos são inválidos:",
      autosaving: "Ocorreu um problema ao guardar automaticamente este documento.",
      correctInvalidFields: "Por favor, corrija os campos inválidos antes de avançar.",
      deletingFile: "Ocorreu um erro ao eliminar o ficheiro.",
      deletingTitle:
        "Ocorreu um erro ao eliminar {{title}}. Por favor, verifique a sua ligação e tente novamente.",
      documentNotFound:
        "O documento com o ID {{id}} não pôde ser encontrado. Pode ter sido eliminado ou nunca ter existido, ou poderá não ter acesso ao mesmo.",
      emailOrPasswordIncorrect: "O email ou palavra-passe fornecido está incorreto.",
      failedToResetLayout: "Falha ao redefinir o esquema.",
      failedToSaveLayout: "Falha ao guardar o esquema.",
      invalidFileType: "Tipo de ficheiro inválido",
      invalidFileTypeValue: "Tipo de ficheiro inválido: {{value}}",
      localesNotSaved_one: "A seguinte configuração regional não pôde ser guardada:",
      localesNotSaved_other: "As seguintes configurações regionais não puderam ser guardadas:",
      noFilesUploaded: "Nenhum ficheiro foi carregado.",
      notAllowedToAccessPage: "Não tem permissão para aceder a esta página.",
      notAllowedToPerformAction: "Não tem permissão para realizar esta ação.",
      noUser: "Nenhum utilizador",
      problemUploadingFile: "Ocorreu um problema ao carregar o ficheiro.",
      restoringTitle:
        "Ocorreu um erro ao restaurar {{title}}. Por favor, verifique a sua ligação e tente novamente.",
      unableToDeleteCount: "Não é possível eliminar {{count}} de {{total}} {{label}}.",
      unableToUpdateCount: "Não foi possível atualizar {{count}} de {{total}} {{label}}.",
      unauthorized: "Não autorizado. Tem de ter sessão iniciada para fazer este pedido.",
      unauthorizedAdmin:
        "Não autorizado. Este utilizador não tem acesso ao painel de administração.",
      unPublishingDocument: "Ocorreu um problema ao despublicar este documento.",
      userEmailAlreadyRegistered: "Já existe um utilizador registado com o email fornecido.",
      userLocked:
        "Este utilizador está bloqueado devido a demasiadas tentativas falhadas de início de sessão.",
      usernameAlreadyRegistered:
        "Já existe um utilizador registado com o nome de utilizador fornecido.",
      usernameOrPasswordIncorrect:
        "O nome de utilizador ou palavra-passe fornecidos estão incorretos.",
    },
    fields: {
      ...defaultPt.translations.fields,
      enterURL: "Introduza um URL",
      searchForLanguage: "Pesquisar um idioma",
      showAll: "Mostrar tudo",
      swapUpload: "Substituir carregamento",
      addUpload: "Adicionar carregamento",
      removeUpload: "Remover carregamento",
      addLink: "Adicionar ligação",
      editLink: "Editar ligação",
      internalLink: "Ligação interna",
      linkType: "Tipo de ligação",
      chooseBetweenCustomTextOrDocument:
        "Escolha entre introduzir um URL de texto personalizado ou ligar a outro documento.",
      chooseDocumentToLink: "Escolha um documento para ligar",
      openInNewTab: "Abrir num novo separador",
      passwordsDoNotMatch: "As palavras-passe não coincidem.",
      saveChanges: "Guardar alterações",
      toggleBlock: "Alternar bloco",
    },
    folder: {
      ...defaultPt.translations.folder,
      browseByFolder: "Navegar por pasta",
      movingFromFolder: "A mover {{title}} de {{fromFolder}}",
      renameFolder: "Renomear pasta",
      deleteFolder: "Eliminar pasta",
      moveItemsToFolderConfirmation:
        "Está prestes a mover <1>{{count}} {{label}}</1> para <2>{{toFolder}}</2>. Tem a certeza?",
      moveItemsToRootConfirmation:
        "Está prestes a mover <1>{{count}} {{label}}</1> para a pasta raiz. Tem a certeza?",
      moveItemToFolderConfirmation:
        "Está prestes a mover <1>{{title}}</1> para <2>{{toFolder}}</2>. Tem a certeza?",
      moveItemToRootConfirmation:
        "Está prestes a mover <1>{{title}}</1> para a pasta raiz. Tem a certeza?",
    },
    general: {
      ...defaultPt.translations.general,
      clear: "Limpar",
      copying: "A copiar",
      creating: "A criar",
      creatingNewLabel: "A criar novo(a) {{label}}",
      enterAValue: "Introduza um valor",
      isEditing: "está a editar",
      reindexingAll: "A reindexar todas as {{collections}}.",
      allLocales: "Todos os idiomas",
      locale: "Idioma do conteúdo",
      locales: "Idiomas do conteúdo",
      payloadSettings: "Definições do Payload",
      viewing: "A visualizar",
      viewReadOnly: "Visualizar em modo de leitura",
      export: "Exportar",
      time: "Hora",
      aboutToDelete: "Está prestes a eliminar o/a {{label}} <1>{{title}}</1>. Tem a certeza?",
      aboutToDeleteCount_many: "Está prestes a eliminar {{count}} {{label}}",
      aboutToDeleteCount_one: "Está prestes a eliminar {{count}} {{label}}",
      aboutToDeleteCount_other: "Está prestes a eliminar {{count}} {{label}}",
      aboutToPermanentlyDelete:
        "Está prestes a eliminar permanentemente o/a {{label}} <1>{{title}}</1>. Tem a certeza?",
      aboutToPermanentlyDeleteTrash:
        "Está prestes a eliminar permanentemente <0>{{count}}</0> <1>{{label}}</1> do lixo. Tem a certeza?",
      aboutToRestore: "Está prestes a restaurar o/a {{label}} <1>{{title}}</1>. Tem a certeza?",
      aboutToRestoreAsDraft:
        "Está prestes a restaurar o/a {{label}} <1>{{title}}</1> como rascunho. Tem a certeza?",
      aboutToRestoreAsDraftCount: "Está prestes a restaurar {{count}} {{label}} como rascunho",
      aboutToRestoreCount: "Está prestes a restaurar {{count}} {{label}}",
      aboutToTrash:
        "Está prestes a mover o/a {{label}} <1>{{title}}</1> para o lixo. Tem a certeza?",
      aboutToTrashCount: "Está prestes a mover {{count}} {{label}} para o lixo",
      anotherUser: "Outro utilizador",
      anotherUserTakenOver: "Outro utilizador assumiu a edição deste documento.",
      backToDashboard: "Voltar ao Painel de Controlo",
      changesNotSaved:
        "As suas alterações não foram guardadas. Se sair agora, estas alterações serão perdidas.",
      confirmCopy: "Confirmar cópia",
      confirmDeletion: "Confirmar eliminação",
      confirmMove: "Confirmar movimento",
      confirmRestoration: "Confirmar restauração",
      copyWarning:
        "Está prestes a sobrescrever {{to}} com {{from}} para {{label}} {{title}}. Tem a certeza?",
      createdAt: "Criado em",
      currentlyEditing:
        "está a editar este documento neste momento. Se assumir a edição, o outro utilizador será impedido de continuar a editar e poderá perder alterações não guardadas.",
      dashboard: "Painel de Controlo",
      delete: "Eliminar",
      deleted: "Eliminado",
      deletedAt: "Eliminado em",
      deletedCountSuccessfully: "Eliminado {{count}} {{label}} com sucesso.",
      deletedSuccessfully: "Eliminado com sucesso.",
      deleteLabel: "Eliminar {{label}}",
      deletePermanently: "Saltar o lixo e eliminar permanentemente",
      deleting: "A eliminar…",
      documentIsTrashed: "Este/a {{label}} está no lixo e é apenas de leitura.",
      documentOutOfDate:
        "Este documento foi recentemente atualizado por outro utilizador. A sua visualização está desatualizada.",
      duplicateWithoutSaving: "Duplicar sem guardar alterações",
      editing: "A editar",
      editingLabel_many: "A editar {{count}} {{label}}",
      editingLabel_one: "A editar {{count}} {{label}}",
      editingLabel_other: "A editar {{count}} {{label}}",
      emptyTrash: "Esvaziar o lixo",
      emptyTrashLabel: "Esvaziar o lixo de {{label}}",
      exitLivePreview: "Sair da pré-visualização ao vivo",
      fallbackToDefaultLocale: "Recorrer ao idioma predefinido",
      leaveAnyway: "Sair de qualquer forma",
      leaveWithoutSaving: "Sair sem guardar",
      loading: "A carregar…",
      menu: "Menu",
      move: "Mover",
      moveConfirm:
        "Está prestes a mover {{count}} {{label}} para <1>{{destination}}</1>. Tem a certeza?",
      moveCount: "Mover {{count}} {{label}}",
      moving: "A mover…",
      movingCount: "A mover {{count}} {{label}}…",
      newPassword: "Nova palavra-passe",
      noResults:
        "Nenhum/a {{label}} encontrado/a. Ou não existe nenhum/a {{label}} ainda, ou nenhum/a corresponde aos filtros especificados acima.",
      noResultsDescription:
        "Ou não existe nenhum/a ou nenhum/a corresponde aos filtros especificados acima.",
      noTrashResults: "Não existem {{label}} no lixo.",
      overwriteExistingData: "Substituir dados de campos existentes",
      password: "Palavra-passe",
      permanentlyDelete: "Eliminar permanentemente",
      permanentlyDeletedCountSuccessfully:
        "Eliminado permanentemente {{count}} {{label}} com sucesso.",
      resetPreferencesDescription:
        "Isto redefinirá todas as suas preferências para as configurações predefinidas.",
      resettingPreferences: "A redefinir as preferências…",
      restoredCountSuccessfully: "Restaurado {{count}} {{label}} com sucesso.",
      restoring: "A restaurar…",
      save: "Guardar",
      saveChanges: "Guardar alterações",
      saving: "A guardar…",
      selectAll: "Selecionar todos os {{count}} {{label}}",
      selectedCount: "{{count}} {{label}} selecionado(s)",
      sorryNotFound: "Lamentamos, mas não há nada que corresponda ao seu pedido.",
      stayOnThisPage: "Permanecer nesta página",
      submitting: "A enviar…",
      successfullyReindexed:
        "Reindexação com sucesso de {{count}} de {{total}} documentos de {{collections}}, tendo sido ignorados {{skips}} rascunhos.",
      titleDeleted: "{{label}} {{title}} eliminado com sucesso.",
      titleRestored: '{{label}} "{{title}}" restaurado com sucesso.',
      titleTrashed: '{{label}} "{{title}}" movido para o lixo.',
      trashedCountSuccessfully: "{{count}} {{label}} movido para o lixo.",
      unsavedChanges: "Tem alterações não guardadas. Guarde ou descarte antes de continuar.",
      unsavedChangesDuplicate: "Tem alterações não guardadas. Gostaria de continuar a duplicar?",
      updatedAt: "Atualizado em",
      updatedCountSuccessfully: "Atualizado {{count}} {{label}} com sucesso.",
      updatedLabelSuccessfully: "{{label}} atualizado com sucesso.",
      updating: "A atualizar…",
      uploading: "A carregar…",
      uploadingBulk: "A carregar {{current}} de {{total}}…",
      user: "utilizador",
      username: "Nome de utilizador",
      users: "utilizadores",
      welcome: "Bem-vindo",
    },
    localization: {
      ...defaultPt.translations.localization,
      cannotCopySameLocale: "Não é possível copiar para o mesmo idioma",
      copyFromTo: "A copiar de {{from}} para {{to}}",
      copyToLocale: "Copiar para idioma",
      selectedLocales: "Idiomas selecionados",
      selectLocaleToCopy: "Selecione o idioma para copiar",
      selectLocaleToDuplicate: "Selecione os idiomas a duplicar",
      localeToPublish: "Idioma a publicar",
    },
    upload: {
      ...defaultPt.translations.upload,
      bulkUpload: "Carregamento em massa",
      download: "Transferir",
      lessInfo: "Ver menos",
      moreInfo: "Ver mais",
      addFile: "Adicionar ficheiro",
      addFiles: "Adicionar ficheiros",
      crop: "Recortar",
      cropToolDescription:
        "Arraste as extremidades da área selecionada, desenhe uma nova área ou ajuste os valores abaixo.",
      dragAndDrop: "Arraste e largue um ficheiro",
      dragAndDropHere: "ou arraste um ficheiro para aqui",
      fileName: "Nome do ficheiro",
      fileSize: "Tamanho do ficheiro",
      filesToUpload: "Ficheiros para carregar",
      fileToUpload: "Ficheiro para carregar",
      noFile: "Sem ficheiro",
      selectFile: "Selecione um ficheiro",
    },
    validation: {
      ...defaultPt.translations.validation,
      requiresAtLeast: "Este campo requer pelo menos {{count}} {{label}}.",
      requiresNoMoreThan: "Este campo requer no máximo {{count}} {{label}}.",
      validUploadID: "Este campo não é um ID de carregamento válido.",
      emailAddress: "Introduza um endereço de email válido.",
      enterNumber: "Introduza um número válido.",
      greaterThanMax: "{{value}} é superior ao máximo permitido para {{label}}, que é {{max}}.",
      longerThanMin: "Este valor deve ter pelo menos {{minLength}} carateres.",
      shorterThanMax: "Este valor deve ter no máximo {{maxLength}} carateres.",
      username:
        "Introduza um nome de utilizador válido. Pode conter letras, números, hífenes, pontos e sublinhados.",
    },
    version: {
      ...defaultPt.translations.version,
      aboutToUnpublishIn: "Está prestes a despublicar este documento em {{locale}}. Tem a certeza?",
      comparingAgainst: "A comparar com",
      currentlyViewing: "A visualizar atualmente",
      publishAllLocales: "Publicar em todos os idiomas",
      selectLocales: "Selecione os idiomas a apresentar",
      showingVersionsFor: "A mostrar versões para:",
      showLocales: "Mostrar idiomas:",
      unpublishing: "A despublicar…",
      currentDocumentStatus: "Estado atual do documento: {{docStatus}}",
      aboutToPublishSelection:
        "Está prestes a publicar todos os {{label}} da seleção. Tem a certeza?",
      aboutToRestore:
        "Está prestes a restaurar o documento {{label}} para o estado em que se encontrava em {{versionDate}}.",
      aboutToRestoreGlobal:
        "Está prestes a restaurar o Global {{label}} para o estado em que se encontrava em {{versionDate}}.",
      aboutToRevertToPublished:
        "Está prestes a reverter as alterações deste documento para o seu estado publicado. Tem a certeza?",
      aboutToUnpublish: "Está prestes a despublicar este documento. Tem a certeza?",
      aboutToUnpublishSelection:
        "Está prestes a despublicar todos os {{label}} da seleção. Tem a certeza?",
      autosave: "Gravação automática",
      autosavedSuccessfully: "Guardado automaticamente com sucesso.",
      autosavedVersion: "Versão guardada automaticamente",
      confirmRevertToSaved: "Confirmar reversão para a versão guardada",
      draftSavedSuccessfully: "Rascunho guardado com sucesso.",
      noRowsSelected: "Nenhum/a {{label}} selecionado/a",
      problemRestoringVersion: "Ocorreu um problema ao restaurar esta versão.",
      restoredSuccessfully: "Restaurado com sucesso.",
      restoring: "A restaurar…",
      reverting: "A reverter…",
      saveDraft: "Guardar rascunho",
      viewingVersionGlobal: "A visualizar a versão para o global {{entityLabel}}",
      viewingVersionsGlobal: "A visualizar as versões para o global {{entityLabel}}",
      viewingVersion: "A visualizar a versão para o/a {{entityLabel}} {{documentTitle}}",
      viewingVersions: "A visualizar as versões para o/a {{entityLabel}} {{documentTitle}}",
    },
  },
};
