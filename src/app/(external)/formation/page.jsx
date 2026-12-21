import { permanentRedirect } from "next/navigation";

/** /formation seul : le catalogue est /formations. */
export default function FormationIndex() {
  permanentRedirect("/formations");
}
