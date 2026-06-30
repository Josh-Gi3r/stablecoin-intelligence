import { AlertCircle, Home } from "lucide-react";
import Header from "@/components/Header";

// On-brand 404: renders the site Header (so users aren't stranded without nav)
// and uses the black/white + #00D26A neobrutalist styling like the rest of the
// app (the old page was a blue/slate card with no header).
export default function NotFound() {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Header />
      <main
        id="main"
        className="flex-1 flex items-center justify-center px-4 py-16"
      >
        <div className="w-full max-w-lg text-center">
          <AlertCircle className="mx-auto h-14 w-14 text-[#00D26A] mb-6" />
          <h1 className="text-5xl font-extrabold text-black mb-2">404</h1>
          <h2 className="text-xl font-bold text-black mb-4">Page not found</h2>
          <p className="text-gray-600 mb-8 leading-relaxed">
            The page you're looking for doesn't exist — it may have been moved
            or removed.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href="/"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold uppercase tracking-widest border-2 border-black bg-black text-white hover:bg-[#00D26A] hover:border-[#00D26A] transition"
            >
              <Home className="w-4 h-4" /> Home
            </a>
            <a
              href="/stablecoins"
              className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-bold uppercase tracking-widest border-2 border-black bg-white hover:bg-gray-50 transition"
            >
              Stablecoins
            </a>
            <a
              href="/news"
              className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-bold uppercase tracking-widest border-2 border-black bg-white hover:bg-gray-50 transition"
            >
              News
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
