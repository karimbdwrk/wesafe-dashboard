import { CenterGuard } from "@/components/guards/center-guard";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <CenterGuard>{children}</CenterGuard>;
}
