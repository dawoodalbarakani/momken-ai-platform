import Link from "next/link";
import { notFound } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";

const content = {
  ar: {
    title: "ذكاء اصطناعي يعمل مع أعمالك، بضوابطك.",
    description: "منصة مؤسسية لبناء الوكلاء الذكيين وربطهم بأنظمة العمل وأتمتة الإجراءات مع الصلاحيات والموافقات وسجل تدقيق واضح.",
    capabilities: ["إدارة الوكلاء وإصداراتهم", "تكاملات MCP والأنظمة المؤسسية", "سير العمل والموافقات البشرية", "الحوكمة والصلاحيات وسجل التدقيق"],
    status: "النسخة التأسيسية — قيد التطوير",
    language: "English",
    themeLabel: "تبديل المظهر",
  },
  en: {
    title: "AI that works with your business, under your control.",
    description: "An enterprise platform to build agents, connect business systems, and automate workflows with clear permissions, human approvals, and audit trails.",
    capabilities: ["Agent lifecycle and version management", "MCP and enterprise integrations", "Workflows and human approvals", "Governance, permissions, and audit trails"],
    status: "Foundation release — in development",
    language: "العربية",
    themeLabel: "Toggle theme",
  },
} as const;

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale !== "ar" && locale !== "en") notFound();
  const copy = content[locale];

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-10 px-6 py-20">
      <header className="flex items-center justify-between">
        <span className="font-semibold tracking-wide">Momken AI</span>
        <div className="flex items-center gap-2">
          <ThemeToggle label={copy.themeLabel} />
          <Link href={locale === "ar" ? "/en" : "/ar"} className="rounded-lg border border-gray-200 px-4 py-2 text-sm hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800">
            {copy.language}
          </Link>
        </div>
      </header>
      <section className="max-w-3xl space-y-5">
        <p className="text-sm font-semibold tracking-wide text-blue-600">MOMKEN AI PLATFORM</p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">{copy.title}</h1>
        <p className="text-lg leading-8 text-gray-600 dark:text-gray-300">{copy.description}</p>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        {copy.capabilities.map((item) => (
          <div key={item} className="rounded-xl border border-gray-200 p-5 dark:border-gray-800">
            <p className="font-medium">{item}</p>
          </div>
        ))}
      </section>
      <p className="text-sm text-gray-500">{copy.status}</p>
    </main>
  );
}
