import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/misc";
import { MetaProvider } from "@/hooks/useMeta";
import AppLayout from "@/layouts/AppLayout";
import Landing from "@/pages/Landing";
import "./index.css";

const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Scanner = lazy(() => import("@/pages/Scanner"));
const Inventory = lazy(() => import("@/pages/Inventory"));
const MaterialDetails = lazy(() => import("@/pages/MaterialDetails"));
const Matching = lazy(() => import("@/pages/Matching"));
const Marketplace = lazy(() => import("@/pages/Marketplace"));
const Recommendations = lazy(() => import("@/pages/Recommendations"));
const Analytics = lazy(() => import("@/pages/Analytics"));
const Settings = lazy(() => import("@/pages/Settings"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <MetaProvider>
        <BrowserRouter>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/app" element={<AppLayout />}>
                <Route index element={<Dashboard />} />
                <Route path="scanner" element={<Scanner />} />
                <Route path="inventory" element={<Inventory />} />
                <Route path="inventory/:id" element={<MaterialDetails />} />
                <Route path="matching" element={<Matching />} />
                <Route path="marketplace/:id?" element={<Marketplace />} />
                <Route path="recommendations" element={<Recommendations />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="settings" element={<Settings />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster position="bottom-right" toastOptions={{ style: { fontFamily: "var(--font-sans)", fontSize: 15, borderRadius: 16, background: "#12291f", color: "#fff", border: "1px solid rgb(255 255 255 / .12)" }, classNames: { description: "!text-[#dfe7d8]" } }} />
      </MetaProvider>
    </TooltipProvider>
  </StrictMode>,
);
