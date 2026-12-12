import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import Tracker from "./pages/Tracker";
import { AIJudge } from "./pages/AIJudge";
import { useState } from "react";

function Router() {
  const [currentView, setCurrentView] = useState<'home' | 'judge'>('home');

  if (currentView === 'judge') {
    return <AIJudge onBack={() => setCurrentView('home')} />;
  }

  return (
    <Switch>
      <Route path={"/"} component={() => <Home onNavigateToJudge={() => setCurrentView('judge')} />} />
      <Route path={"/tracker"} component={() => <Tracker />} />
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="dark"
        // switchable
      >
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
