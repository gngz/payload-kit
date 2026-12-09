import type { Language } from "@payloadcms/translations";
import type { Plugin } from "payload";
import { describe, expectTypeOf, it } from "vitest";

import { languagePtPtPlugin, payloadPluginPtPt, ptPT, ptPtPlugin } from "../src";
import type { DeepPartial } from "../src";

describe("@payload-kit/language-pt-pt types", () => {
  it("returns a Payload Plugin from all plugin aliases", () => {
    expectTypeOf(languagePtPtPlugin()).toEqualTypeOf<Plugin>();
    expectTypeOf(ptPtPlugin()).toEqualTypeOf<Plugin>();
    expectTypeOf(payloadPluginPtPt()).toEqualTypeOf<Plugin>();
  });

  it("exports ptPT conforming to Payload Language and DeepPartial utility", () => {
    expectTypeOf(ptPT).toExtend<Language>();
    expectTypeOf<{ nested?: { label?: string } }>().toExtend<
      DeepPartial<{ nested: { label: string } }>
    >();
    expectTypeOf<{ format?: (count: number) => string }>().toExtend<
      DeepPartial<{ format: (count: number) => string }>
    >();
  });
});
