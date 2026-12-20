import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Momken AI",
  description: "منصة ممكن للذكاء الاصطناعي المؤسسي والوكلاء الذكيين",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
