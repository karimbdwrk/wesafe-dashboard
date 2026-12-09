"use client";

import { useParams } from "next/navigation";

import { OfferForm } from "../../_components/offer-form";

export default function EditOfferPage() {
  const { id } = useParams();
  return <OfferForm offerId={id} />;
}
