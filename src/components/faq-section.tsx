import Link from "next/link";

import { ArrowRight } from "lucide-react";

import { FaqAccordion } from "@/components/landing/faq-accordion";
import { Reveal } from "@/components/landing/motion/reveal";
import { FAQ } from "@/lib/pricing-data";

/* Les questions les plus posées, une à deux par public ; le reste est sur /tarifs. */
const TOP_QUESTIONS = [
  "Les candidats doivent-ils payer quoi que ce soit ?",
  "Comment réserver une formation ?",
  "Que faut-il pour publier ma première offre ?",
  "Comment fonctionnent les annonces Last Minute ?",
  "Je suis un centre de formation ou un formateur, comment rejoindre WeSafe ?",
  "WeSafe prend-il une commission sur les réservations ?",
];

const ITEMS = TOP_QUESTIONS.map((q) => FAQ.find((f) => f.q === q)).filter((f): f is (typeof FAQ)[number] => !!f);

export function FaqSection() {
  return (
    <section id="faq" className="relative scroll-mt-20 border-border/60 border-t bg-secondary/30 py-20 md:py-32">
      <div className="mx-auto max-w-3xl px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-eyebrow text-primary">FAQ</p>
          <h2 className="mt-4 text-title text-foreground">Questions fréquentes</h2>
        </Reveal>

        <Reveal index={1} className="mt-12 rounded-[24px] border border-border/70 bg-card px-6 md:px-8">
          <FaqAccordion items={ITEMS} />
        </Reveal>

        <div className="mt-8 text-center">
          <Link
            href="/tarifs#faq-heading"
            className="inline-flex items-center gap-1.5 font-semibold text-primary text-sm hover:underline hover:underline-offset-4"
          >
            Toutes les questions
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
