import { Outlet } from "react-router";
import Sidebar from "./Sidebar";
import Header from "./Header";
import NotificationDrawer from "./NotificationDrawer";

export default function Layout() {
  return (
    <div className="flex flex-col md:flex-row h-[100dvh] bg-[#0a0e1a] text-gray-100 overflow-hidden">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <Header />
        <div role="status" className="shrink-0 bg-amber-500/10 border-b border-amber-500/30 text-amber-300 px-4 py-2 text-xs font-medium">Simulation only: fictional market data and virtual funds. No live AI, brokerage, payments, or external integrations. Not financial advice.</div>
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6">
          <Outlet />
        </main>
      </div>
      <NotificationDrawer />
    </div>
  );
}
