"use client";

import React from "react";

const PUBLIC_DOCS = [
  {
    title: "ШУТИС — Судалгааны ажлын ёс зүйн хорооны дүрэм (v1.0)",
    description: "Хорооны бүтэц, эрсдэлийн ангилал, судлаачийн эрх үүрэг, өгөгдөл хамгаалалт болон хариуцлагын үндсэн журам.",
    fileUrl: "/docs/MUST_IRB_Durem.pdf",
    fileName: "MUST_IRB_Durem.pdf",
    badge: "PDF • Дүрэм",
  },
  {
    title: "Хорооны үйл ажиллагааны үлгэрчилсэн журам (v1.0)",
    description: "Материал хүлээн авах, 3 хоногийн урьдчилсан шалгалт, 7/14/30 хоногийн үнэлгээний үе шат, хурлын дэг.",
    fileUrl: "/docs/MUST_IRB_SOP.pdf",
    fileName: "MUST_IRB_SOP.pdf",
    badge: "PDF • Заавар",
  },
  {
    title: "Судлаачийн товч гарын авлага (v1.0)",
    description: "Ёс зүйн зөвшөөрөл шаардах эсэх шалгуур, үнэлгээний 3 түвшин, бүртгүүлэх 6 алхам болон давж заалдах хугацааны лавлах.",
    fileUrl: "/docs/MUST_IRB_Researcher_Guide.pdf",
    fileName: "MUST_IRB_Researcher_Guide.pdf",
    badge: "PDF • Гарын авлага",
  },
  {
    title: "Маягт ба Загваруудын нэгдсэн багц (Маягт 1–6)",
    description:
      "Өргөдөл ба шалгах хуудас (Маягт 1), Мэдээлэлд суурилсан зөвшөөрөл (Маягт 2), Хянагчийн үнэлгээ (Маягт 3), Ашиг сонирхлын зөрчил (Маягт 4), Зөвшөөрлийн бичиг (Маягт 5), Явцын/48 цагийн мэдэгдэл (Маягт 6).",
    fileUrl: "/docs/MUST_IRB_Forms%26Templates.docx",
    fileName: "MUST_IRB_Forms&Templates.docx",
    badge: "DOCX • Бүх маягт",
  },
];

export default function PublicDocuments() {
  return (
    <div className="max-w-6xl mx-auto bg-white rounded-2xl border border-gray-200 shadow-sm p-6 md:p-8">
      <div className="mb-6">
        <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md">
          Баримт бичиг ба Маягт
        </span>
        <h2 className="text-xl md:text-2xl font-bold text-gray-900 mt-2">Албан ёсны дүрэм, заавар болон бөглөх маягтууд</h2>
        <p className="text-sm text-gray-600 mt-1">
          Судалгааны ёс зүйн зөвшөөрөл хүсэхээс өмнө доорх дүрэм, гарын авлагатай танилцаж, нэгдсэн маягтын багцыг татаж авна уу.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {PUBLIC_DOCS.map((doc) => (
          <div
            key={doc.fileName}
            className="flex flex-col justify-between rounded-xl border border-gray-200 p-5 hover:border-blue-300 hover:shadow-md transition-all bg-gray-50/50"
          >
            <div>
              <span className="inline-block text-[11px] font-semibold text-blue-900 bg-blue-100 px-2.5 py-0.5 rounded-full">
                {doc.badge}
              </span>
              <h3 className="text-base font-bold text-gray-900 mt-3 leading-snug">{doc.title}</h3>
              <p className="text-xs text-gray-600 mt-2 leading-relaxed">{doc.description}</p>
            </div>

            <div className="mt-5 pt-3 border-t border-gray-200">
              <a
                href={doc.fileUrl}
                download={doc.fileName}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors"
              >
                ⬇ Файл татах ({doc.fileName.split(".").pop()?.toUpperCase()})
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
