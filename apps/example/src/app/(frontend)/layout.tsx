import type React from "react";

export const metadata = {
  title: "Payload Kit Example",
  description: "Reference Payload CMS application wired with all @payload-kit/* plugins.",
};

export default function FrontendLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: "3rem auto", maxWidth: "42rem" }}>
        {children}
      </body>
    </html>
  );
}
