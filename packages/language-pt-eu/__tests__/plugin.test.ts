import type { Config } from "payload";
import { describe, expect, it } from "vitest";

import { languagePtEuPlugin, payloadPluginPtPt, ptPtPlugin } from "../src/plugin";
import { ptPT } from "../src/translations/pt-pt";

describe("payload-plugin-language-pt-eu", () => {
  describe("Translations dictionary (ptPT)", () => {
    it("should define European Portuguese terminology for general actions", () => {
      expect(ptPT.translations.general.delete).toBe("Eliminar");
      expect(ptPT.translations.general.save).toBe("Guardar");
      expect(ptPT.translations.general.saving).toBe("A guardar…");
      expect(ptPT.translations.general.deleting).toBe("A eliminar…");
      expect(ptPT.translations.general.loading).toBe("A carregar…");
      expect(ptPT.translations.general.user).toBe("utilizador");
      expect(ptPT.translations.general.users).toBe("utilizadores");
      expect(ptPT.translations.general.emptyTrash).toBe("Esvaziar o lixo");
    });

    it("should define European Portuguese terminology for authentication", () => {
      expect(ptPT.translations.authentication.accountOfCurrentUser).toBe(
        "Conta do utilizador ativo",
      );
      expect(ptPT.translations.authentication.changePassword).toBe("Alterar palavra-passe");
      expect(ptPT.translations.authentication.confirmPassword).toBe("Confirmar palavra-passe");
      expect(ptPT.translations.authentication.createFirstUser).toBe("Criar primeiro utilizador");
      expect(ptPT.translations.authentication.login).toBe("Iniciar sessão");
      expect(ptPT.translations.authentication.logOut).toBe("Terminar sessão");
      expect(ptPT.translations.authentication.forgotPasswordQuestion).toBe(
        "Esqueceu-se da palavra-passe?",
      );
    });

    it("should define European Portuguese terminology for uploads", () => {
      expect(ptPT.translations.upload.addFile).toBe("Adicionar ficheiro");
      expect(ptPT.translations.upload.fileName).toBe("Nome do ficheiro");
      expect(ptPT.translations.upload.dragAndDrop).toBe("Arraste e largue um ficheiro");
    });

    it("should fix the prompt leak in general.restoring from original payload translation", () => {
      expect(ptPT.translations.general.restoring).toBe("A restaurar…");
      expect(ptPT.translations.general.restoring).not.toContain("Respeite o significado");
    });
  });

  describe("Plugin config transformation", () => {
    it("should register pt translation into i18n.supportedLanguages by default", async () => {
      const initialConfig = {
        collections: [],
      } as unknown as Config;

      const plugin = languagePtEuPlugin();
      const updatedConfig = await plugin(initialConfig);

      expect(updatedConfig.i18n?.supportedLanguages).toBeDefined();
      expect(updatedConfig.i18n?.supportedLanguages?.pt).toEqual(ptPT);
    });

    it("should support a custom language key such as 'pt-PT'", async () => {
      const initialConfig = {
        collections: [],
      } as unknown as Config;

      const plugin = languagePtEuPlugin({ languageKey: "pt-PT" });
      const updatedConfig = await plugin(initialConfig);

      const languages = updatedConfig.i18n?.supportedLanguages as
        Record<string, unknown> | undefined;
      expect(languages?.["pt-PT"]).toEqual(ptPT);
    });

    it("should respect enabled: false", async () => {
      const initialConfig = {
        collections: [],
      } as unknown as Config;

      const plugin = languagePtEuPlugin({ enabled: false });
      const updatedConfig = await plugin(initialConfig);

      expect(updatedConfig.i18n?.supportedLanguages).toBeUndefined();
    });

    it("should apply custom overrides cleanly", async () => {
      const initialConfig = {
        collections: [],
      } as unknown as Config;

      const plugin = languagePtEuPlugin({
        overrides: {
          general: {
            dashboard: "Painel Principal",
          },
        },
      });
      const updatedConfig = await plugin(initialConfig);

      const registeredPt = updatedConfig.i18n?.supportedLanguages?.pt;
      expect(registeredPt?.translations.general.dashboard).toBe("Painel Principal");
      // Other keys should still be ptPT defaults
      expect(registeredPt?.translations.general.save).toBe("Guardar");
    });

    it("should export aliases for backwards compatibility", () => {
      expect(payloadPluginPtPt).toBe(languagePtEuPlugin);
      expect(ptPtPlugin).toBe(languagePtEuPlugin);
    });
  });
});
