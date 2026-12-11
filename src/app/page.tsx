import Link from "next/link";
import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import IrbWizard from "@/components/landing/IrbWizard";
import PublicDocuments from "@/components/landing/PublicDocuments";
import AboutSection from "@/components/landing/AboutSection";
import CurrentYear from "@/components/landing/CurrentYear";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gray-100 font-sans flex flex-col">
      <Navbar />

      <main className="flex-1 px-4 space-y-8 pb-16">
        <Hero />

        {/* Шуурхай үйлдлийн товчлуурууд */}
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-sm text-gray-700">
            <span className="font-semibold text-blue-950">Судалгааны хүсэлт илгээх үү?</span> Эхлээд доорх шалгуураар судалгааныхаа
            эрсдэлийн түвшинг тодорхойлно уу.
          </div>
          <div className="flex items-center gap-3">
            <a
              href="#wizard"
              className="px-4 py-2 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition"
            >
              🔍 Эрсдэл шалгах
            </a>
            <Link href="/login" className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition">
              📝 Хүсэлт илгээх (Нэвтрэх)
            </Link>
          </div>
        </div>

        <section id="wizard" className="scroll-mt-20">
          <IrbWizard />
        </section>

        <section id="documents" className="scroll-mt-20">
          <PublicDocuments />
        </section>

        <section id="about" className="scroll-mt-20">
          <AboutSection />
        </section>
      </main>

      <footer className="bg-slate-900 text-slate-300 py-8 px-6 border-t border-slate-800">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-xs">
          <div>
            <p className="font-bold text-white text-sm">ШУТИС — Судалгааны Ёс Зүйн Хяналтын Хороо (IRB)</p>
            <p className="text-slate-400 mt-1">Улаанбаатар хот, Сүхбаатар дүүрэг, 8-р хороо, Бага тойруу-34, ШУТИС-ийн Төв байр</p>
          </div>
          <div className="text-slate-400 md:text-right">
            <p>Цахим шуудан: irb@must.edu.mn</p>
            <p className="mt-1">
              © <CurrentYear /> Шинжлэх Ухаан, Технологийн Их Сургууль
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
