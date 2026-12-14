import { CandidateGuard } from "@/components/guards/candidate-guard";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <CandidateGuard>{children}</CandidateGuard>;
}
