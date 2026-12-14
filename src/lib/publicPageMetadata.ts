export const siteOrigin = "https://pdfnest.com.ng";

export const homeMetadata = {
  title: "PDFNest – Organize Your Academic PDFs",
  description: "Browse AFIT lecture notes, past questions, and final year projects, and organize your academic PDFs in one place with PDFNest.",
};

export const publicPages: Record<string, { title: string; description: string }> = {
  "/afit-pdfs": {
    title: "AFIT Faculties & Departments | PDFNest",
    description: "Browse PDFNest’s AFIT digital library by faculty, department, and level to find shared lecture notes and course materials.",
  },
  "/past-questions": {
    title: "AFIT Past Questions | PDFNest",
    description: "Find AFIT past exam questions by academic level, semester, and course on PDFNest.",
  },
  "/projects": {
    title: "Final Year Projects | PDFNest",
    description: "Browse approved final year projects shared by AFIT students on PDFNest.",
  },
};
