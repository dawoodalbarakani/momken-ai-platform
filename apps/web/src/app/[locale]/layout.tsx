import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import { LocaleAttributes } from "@/components/locale-attributes";

const locales = ["ar", "en"] as const;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: Readonly<{
  children: ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  if (!locales.includes(locale as (typeof locales)[number])) notFound();

  return (
    <div lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <ThemeProvider><LocaleAttributes locale={locale as "ar" | "en"} />{children}</ThemeProvider>
    </div>
  );
}
