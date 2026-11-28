// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import type { Payload } from "payload";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OidcLoginButton } from "../src/components/login-button";
import { OidcLoginButtonServer } from "../src/components/login-button/server";
import { ENDPOINT_AUTHORIZE_PATH, SSO_SETTINGS_GLOBAL_SLUG } from "../src/constants";

const { navigationMock, translationMock } = vi.hoisted(() => ({
  navigationMock: {
    search: "",
  },
  translationMock: {
    language: "pt",
  },
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigationMock.search),
}));

vi.mock("@payloadcms/ui", () => ({
  Banner: ({ children }: { children: ReactNode }) => <div role="alert">{children}</div>,
  Button: ({
    children,
    url,
    disabled,
    icon,
    "aria-label": ariaLabel,
  }: {
    children: ReactNode;
    url?: string;
    disabled?: boolean;
    icon?: ReactNode;
    "aria-label"?: string;
  }) => (
    <a href={disabled ? undefined : url} aria-disabled={disabled} aria-label={ariaLabel}>
      {icon}
      {children}
    </a>
  ),
  useTranslation: () => ({
    i18n: {
      language: translationMock.language,
    },
  }),
}));

vi.mock("@payloadcms/ui/icons/Lock", () => ({
  LockIcon: () => <span data-testid="payload-lock-icon" />,
}));

vi.mock("@payloadcms/ui/icons/People", () => ({
  PeopleIcon: () => <span data-testid="payload-user-icon" />,
}));

describe("OIDC Login Button Components", () => {
  afterEach(() => {
    navigationMock.search = "";
    translationMock.language = "pt";
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("OidcLoginButton (Client)", () => {
    it("should render default Portuguese SSO label and safe authorize URL", () => {
      translationMock.language = "pt";
      render(<OidcLoginButton />);

      const link = screen.getByRole("link", { name: "Login com SSO" });
      expect(link).toHaveAttribute("href", "/api/sso/authorize");
      expect(screen.getByText("ou")).toBeInTheDocument();
    });

    it("should sanitize unsafe javascript: authorizeUrl back to /api/sso/authorize", () => {
      render(<OidcLoginButton authorizeUrl="javascript:alert(1)" />);
      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("href", "/api/sso/authorize");
    });

    it("should render localized error banner for known error codes and safe fallback for unknown codes", () => {
      translationMock.language = "en";
      navigationMock.search = "?error=sso_unverified_email";

      const { rerender } = render(<OidcLoginButton />);
      expect(screen.getByRole("alert")).toHaveTextContent("email is not verified");

      navigationMock.search = "?error=spoofed_text";
      rerender(<OidcLoginButton />);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The identity provider returned an error",
      );
      expect(screen.getByRole("alert")).not.toHaveTextContent("spoofed_text");
    });
  });

  describe("OidcLoginButtonServer (RSC Wrapper)", () => {
    it("should render empty when OIDC authorize endpoint is not registered", async () => {
      const mockPayload = {
        config: { endpoints: [] },
      } as unknown as Payload;

      const element = await OidcLoginButtonServer({ payload: mockPayload });
      const { container } = render(element);
      expect(container).toBeEmptyDOMElement();
    });

    it("should render empty when sso-settings global disables SSO", async () => {
      const mockPayload = {
        config: {
          endpoints: [{ path: ENDPOINT_AUTHORIZE_PATH }],
          globals: [{ slug: SSO_SETTINGS_GLOBAL_SLUG }],
        },
        findGlobal: vi.fn().mockResolvedValue({ enabled: false }),
      } as unknown as Payload;

      const element = await OidcLoginButtonServer({ payload: mockPayload });
      const { container } = render(element);
      expect(container).toBeEmptyDOMElement();
    });

    it("should render OidcLoginButton with dynamic labels from sso-settings global", async () => {
      const mockPayload = {
        config: {
          endpoints: [{ path: ENDPOINT_AUTHORIZE_PATH }],
          globals: [{ slug: SSO_SETTINGS_GLOBAL_SLUG }],
        },
        findGlobal: vi.fn().mockResolvedValue({
          enabled: true,
          buttonLabelPt: "Entrar com DP ID",
          buttonLabelEn: "Sign in with DP ID",
        }),
      } as unknown as Payload;

      translationMock.language = "pt";
      const element = await OidcLoginButtonServer({
        payload: mockPayload,
        buttonLabel: { pt: "Default PT", en: "Default EN" },
        providerIcon: "fingerprint",
      });

      render(element);
      expect(screen.getByRole("link", { name: "Entrar com DP ID" })).toBeInTheDocument();
    });

    it("should strip non-serializable Payload serverProps before passing props to OidcLoginButton", async () => {
      const mockPayload = {
        config: {
          endpoints: [{ path: ENDPOINT_AUTHORIZE_PATH }],
          globals: [],
        },
      } as unknown as Payload;

      const element = await OidcLoginButtonServer({
        payload: mockPayload,
        authorizeUrl: "/api/sso/authorize",
        buttonLabel: "Sign in",
        i18n: { t: () => "translated", dateFNS: { era: () => "AD" } },
        locale: { code: "pt", toString: () => "pt" },
        permissions: { canAccessAdmin: true },
        params: Promise.resolve({}),
        searchParams: Promise.resolve({}),
        user: { id: "1" },
      });

      const elementProperties = element.props as Record<string, unknown>;
      expect(elementProperties.i18n).toBeUndefined();
      expect(elementProperties.locale).toBeUndefined();
      expect(elementProperties.permissions).toBeUndefined();
      expect(elementProperties.params).toBeUndefined();
      expect(elementProperties.searchParams).toBeUndefined();
      expect(elementProperties.user).toBeUndefined();
      expect(elementProperties.payload).toBeUndefined();
      for (const value of Object.values(elementProperties)) {
        expect(typeof value).not.toBe("function");
      }
      expect(elementProperties.authorizeUrl).toBe("/api/sso/authorize");
      expect(elementProperties.buttonLabel).toBe("Sign in");
    });

    it("should fall back safely when error query matches Object.prototype keys", () => {
      navigationMock.search = "?error=constructor";
      translationMock.language = "en";
      render(<OidcLoginButton />);

      expect(
        screen.getByText("The identity provider returned an error during authentication."),
      ).toBeInTheDocument();
    });
  });
});
