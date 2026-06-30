import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Suspense, lazy, useEffect } from "react";
import { warmCommonRoutes } from "./lib/routePrefetch";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import { SearchModal } from "./components/SearchModal";
import { useScrollRestoration } from "./hooks/useScrollRestoration";
import { NewsletterPopup } from "./components/NewsletterPopup";

// Lazy-load all non-Home routes to reduce initial JS bundle size
const Stablecoins = lazy(() => import("./pages/Stablecoins"));
const Safety = lazy(() => import("./pages/Safety"));
const SafetyMethodology = lazy(() => import("./pages/SafetyMethodology"));
const Chains = lazy(() => import("./pages/Chains"));
const ChainDetail = lazy(() => import("./pages/ChainDetail"));
const Currencies = lazy(() => import("./pages/Currencies"));
const CurrencyDetail = lazy(() => import("./pages/CurrencyDetail"));
const Yield = lazy(() => import("./pages/Yield"));
const Backing = lazy(() => import("./pages/Backing"));
const BackingDetail = lazy(() => import("./pages/BackingDetail"));
const Ramps = lazy(() => import("./pages/Ramps"));
const News = lazy(() => import("./pages/News"));
const ArticleDetail = lazy(() => import("./pages/ArticleDetail"));
const StablecoinDetail = lazy(() => import("./pages/StablecoinDetailNew"));
const RegionDetail = lazy(() => import("./pages/RegionDetail"));
const Compare = lazy(() => import("./pages/Compare"));
const Market = lazy(() => import("./pages/Market"));
const Flow = lazy(() => import("./pages/Flow"));
const Developers = lazy(() => import("./pages/Developers"));
const AdminArticles = lazy(() => import("./pages/admin/Articles"));
const KnowledgeCenter = lazy(() => import("./pages/KnowledgeCenter"));
const Glossary = lazy(() => import("./pages/Glossary"));
const GlossaryTerm = lazy(() => import("./pages/GlossaryTerm"));
const Databank = lazy(() => import("./pages/Databank"));
const DatabankArticle = lazy(() => import("./pages/DatabankArticle"));
const Research = lazy(() => import("./pages/Research"));
const ResearchReport = lazy(() => import("./pages/ResearchReport"));
const About = lazy(() => import("./pages/About"));
const FxDirectory = lazy(() => import("./pages/FxDirectory"));
const DollarMap = lazy(() => import("./pages/DollarMap"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Minimal page-level loading fallback — avoids layout shift
function PageLoader() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function Router() {
  useScrollRestoration();

  // Warm the most-visited route chunks during idle so the first navigation to
  // them feels instant (routes are lazy-loaded; without this the first click
  // waits on a chunk fetch). Idle-gated → never competes with first paint, and
  // skipped under data-saver.
  useEffect(() => {
    const w = window as any;
    if (w.navigator?.connection?.saveData) return;
    const prefetch = () => warmCommonRoutes();
    const id = w.requestIdleCallback
      ? w.requestIdleCallback(prefetch, { timeout: 4000 })
      : w.setTimeout(prefetch, 2500);
    return () => {
      if (w.cancelIdleCallback) w.cancelIdleCallback(id);
      else w.clearTimeout(id);
    };
  }, []);

  return (
    <Suspense fallback={<PageLoader />}>
      <Switch>
        <Route path={"/"} component={Home} />
        <Route path={"/stablecoins"} component={Stablecoins} />
        <Route path={"/market"} component={Market} />
        <Route path={"/flow"} component={Flow} />
        <Route path={"/developers"} component={Developers} />
        <Route path={"/safety/methodology"} component={SafetyMethodology} />
        <Route path={"/safety"} component={Safety} />
        <Route path={"/chains"} component={Chains} />
        <Route path={"/chains/:chain"} component={ChainDetail} />
        <Route path={"/currencies"} component={Currencies} />
        <Route path={"/currencies/:currency"} component={CurrencyDetail} />
        <Route path={"/yield"} component={Yield} />
        <Route path={"/backing"} component={Backing} />
        <Route path={"/backing/:slug"} component={BackingDetail} />
        <Route path={"/ramps"} component={Ramps} />
        <Route path={"/stablecoins/region/:slug"} component={RegionDetail} />
        <Route path={"/stablecoins/:ticker"} component={StablecoinDetail} />
        <Route path={"/vs/:tickers"} component={Compare} />
        <Route path={"/news"} component={News} />
        <Route path={"/news/:slug"} component={ArticleDetail} />
        <Route path={"/knowledge"} component={KnowledgeCenter} />
        <Route path={"/knowledge/glossary"} component={Glossary} />
        <Route path={"/knowledge/glossary/:slug"} component={GlossaryTerm} />
        <Route path={"/knowledge/databank"} component={Databank} />
        <Route path={"/knowledge/databank/:slug"} component={DatabankArticle} />
        <Route path={"/knowledge/research"} component={Research} />
        <Route path={"/knowledge/research/:slug"} component={ResearchReport} />
        <Route path={"/about"} component={About} />
        <Route path={"/fx-directory"} component={FxDirectory} />
        <Route path={"/dollar-map"} component={DollarMap} />
        <Route path={"/admin/articles"} component={AdminArticles} />
        <Route path={"/404"} component={NotFound} />
        {/* Final fallback route */}
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook
function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
          <SearchModal />
          <NewsletterPopup />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
// Thu Apr 30 11:37:20 EDT 2026
