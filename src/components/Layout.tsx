import { Outlet } from "react-router";
import Sidebar from "./Sidebar";
import Header from "./Header";
import NotificationDrawer from "./NotificationDrawer";

export default function Layout() {
  return (
    <div className="flex h-screen bg-[#0a0e1a] text-gray-100 overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
      <NotificationDrawer />
    </div>
  );
}
