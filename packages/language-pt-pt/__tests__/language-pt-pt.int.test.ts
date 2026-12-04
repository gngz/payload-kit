import { afterEach, describe, expect, it } from "vitest";

import {
  createTestPayload,
  type TestPayloadContext,
} from "../../../internal/test-utils/src/index.js";
import { languagePtPtPlugin } from "../src/index.js";

describe("@payload-kit/language-pt-pt integration", () => {
  const contexts: TestPayloadContext[] = [];

  afterEach(async () => {
    while (contexts.length > 0) {
      const ctx = contexts.pop();
      if (ctx) {
        await ctx.cleanup();
      }
    }
  });

  it("registers European Portuguese translations in Payload i18n config", async () => {
    const ctx = await createTestPayload({
      plugins: [languagePtPtPlugin()],
    });
    contexts.push(ctx);

    const ptLanguage = ctx.payload.config.i18n.supportedLanguages.pt;
    expect(ptLanguage).toBeDefined();
    expect(ptLanguage?.translations?.general?.save).toBe("Guardar");
    expect(ptLanguage?.translations?.general?.delete).toBe("Eliminar");
  });

  it("merges custom overrides without dropping base PT-PT translations", async () => {
    const ctx = await createTestPayload({
      plugins: [
        languagePtPtPlugin({
          overrides: {
            general: {
              save: "Gravar alterações",
            },
          },
        }),
      ],
    });
    contexts.push(ctx);

    const ptLanguage = ctx.payload.config.i18n.supportedLanguages.pt;
    expect(ptLanguage?.translations?.general?.save).toBe("Gravar alterações");
    expect(ptLanguage?.translations?.general?.delete).toBe("Eliminar");
  });
});
