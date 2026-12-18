import { AdminGuard } from "@/components/guards/admin-guard";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminGuard>{children}</AdminGuard>;
}
