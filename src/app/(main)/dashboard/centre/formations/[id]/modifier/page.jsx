"use client";

import { useParams } from "next/navigation";

import { TrainingForm } from "../../_components/training-form";

export default function EditTrainingPage() {
  const { id } = useParams();
  return <TrainingForm trainingId={id} />;
}
