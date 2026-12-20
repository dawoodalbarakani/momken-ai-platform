const capabilities = [
  "إدارة الوكلاء وإصداراتهم",
  "تكاملات MCP والأنظمة المؤسسية",
  "سير العمل والموافقات البشرية",
  "الحوكمة والصلاحيات وسجل التدقيق",
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-10 px-6 py-20">
      <section className="max-w-3xl space-y-5">
        <p className="text-sm font-semibold tracking-wide text-blue-600">MOMKEN AI PLATFORM</p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">ذكاء اصطناعي يعمل مع أعمالك، بضوابطك.</h1>
        <p className="text-lg leading-8 text-gray-600 dark:text-gray-300">
          منصة مؤسسية لبناء الوكلاء الذكيين وربطهم بأنظمة العمل وأتمتة الإجراءات مع الصلاحيات والموافقات وسجل تدقيق واضح.
        </p>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        {capabilities.map((item) => (
          <div key={item} className="rounded-xl border border-gray-200 p-5 dark:border-gray-800">
            <p className="font-medium">{item}</p>
          </div>
        ))}
      </section>
      <p className="text-sm text-gray-500">النسخة التأسيسية — قيد التطوير</p>
    </main>
  );
}
