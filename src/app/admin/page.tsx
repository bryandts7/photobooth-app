import type { Metadata } from "next";
import AdminLoader from "@/components/admin/AdminLoader";

export const metadata: Metadata = {
  title: "Booth settings",
};

export default function AdminPage() {
  return (
    <main className="app">
      <AdminLoader />
    </main>
  );
}
