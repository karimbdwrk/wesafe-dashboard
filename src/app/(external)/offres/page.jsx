import { permanentRedirect } from "next/navigation";

/** /offres seul : la liste des offres est /jobs. */
export default function OffresIndex() {
  permanentRedirect("/jobs");
}
