import { AuthProvider } from "./context/authContext";
import { SyncProvider } from "./context/syncContext";
import { ThemeProvider } from "./context/themeContext";
import AuthenticatedUI from "./components/AuthenticatedUI";
import { ThemeToggle } from "./components/ThemeToggle";
import { TooltipProvider } from "./components/ui/tooltip";

function App() {
  return (
    <ThemeProvider defaultTheme="system" storageKey="yt-playlist-theme">
      <AuthProvider>
        <SyncProvider>
          <TooltipProvider>
            <div className="h-screen bg-gradient-to-b from-background to-muted/20 p-2 overflow-hidden">
              <div className="max-w-4xl mx-auto h-full flex flex-col">
                <div className="absolute top-2 right-2 z-10">
                  <ThemeToggle />
                </div>

                <div className="flex-1 overflow-auto overlay-scroll">
                  <AuthenticatedUI />
                </div>
              </div>
            </div>
          </TooltipProvider>
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
