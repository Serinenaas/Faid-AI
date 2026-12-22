import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/misc";
import { MetaProvider } from "@/hooks/useMeta";
import MobileLayout from "@/layouts/MobileLayout";
import PhoneStage from "@/layouts/PhoneStage";
import Analytics from "@/pages/Analytics";
import Home from "@/pages/Home";
import Inventory from "@/pages/Inventory";
import Marketplace from "@/pages/Marketplace";
import MaterialDetails from "@/pages/MaterialDetails";
import Matching from "@/pages/Matching";
import Scanner from "@/pages/Scanner";
import Settings from "@/pages/Settings";
import Welcome from "@/pages/Welcome";
import "./index.css";

const App = (): ReactNode => (
  <TooltipProvider>
    <MetaProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/app/scan" element={<Scanner />} />
          <Route path="/app" element={<MobileLayout />}>
            <Route index element={<Home />} />
            <Route path="stock" element={<Inventory />} />
            <Route path="stock/:id" element={<MaterialDetails />} />
            <Route path="matches" element={<Matching />} />
            <Route path="market/:id?" element={<Marketplace />} />
            <Route path="impact" element={<Analytics />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-center" offset={12} mobileOffset={12} toastOptions={{ style: { fontFamily: "var(--font-sans)", fontSize: 15, borderRadius: 18, background: "#12291f", color: "#fff", border: "1px solid rgb(255 255 255 / .12)" }, classNames: { description: "!text-[#dfe7d8]" } }} />
    </MetaProvider>
  </TooltipProvider>
);

// On a wide screen the app runs inside a phone frame. The frame is an iframe, so
// everything in it behaves exactly as on a real phone of that width.
const framed = window.self !== window.top;
createRoot(document.getElementById("root")!).render(<StrictMode>{!framed && window.innerWidth >= 640 ? <PhoneStage /> : <App />}</StrictMode>);
