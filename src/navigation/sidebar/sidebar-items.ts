import {
  Banknote,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  BookUser,
  Briefcase,
  Building2,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  House,
  Inbox,
  type LucideIcon,
  Mail,
  Megaphone,
  MessageSquare,
  Newspaper,
  Presentation,
  ReceiptText,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  TestTubeDiagonal,
  UserCheck,
  UserCircle,
  Users,
} from "lucide-react";

export interface NavSubItem {
  title: string;
  url: string;
  icon?: LucideIcon;
  comingSoon?: boolean;
  newTab?: boolean;
  isNew?: boolean;
}

export interface NavMainItem {
  title: string;
  url: string;
  icon?: LucideIcon;
  subItems?: NavSubItem[];
  comingSoon?: boolean;
  newTab?: boolean;
  isNew?: boolean;
}

export interface NavGroup {
  id: number;
  label?: string;
  items: NavMainItem[];
}

/*
 * Menu entreprise, rangé par usage comme celui du candidat : accès rapide,
 * puis Recrutement, Suivi, et le compte en dernier. Pastilles (messages non
 * lus, candidatures nouvelles ou mises à jour) : useNavCounts dans nav-main.
 */
export const companySidebarItems: NavGroup[] = [
  {
    id: 1,
    items: [
      {
        title: "Accueil",
        url: "/dashboard/default",
        icon: House,
      },
      {
        title: "Messagerie",
        url: "/dashboard/messagerie",
        icon: MessageSquare,
      },
    ],
  },
  {
    id: 2,
    label: "Recrutement",
    items: [
      {
        title: "Mes offres",
        url: "/dashboard/my-jobs",
        icon: Briefcase,
      },
      {
        title: "Candidatures",
        url: "/dashboard/my-applications",
        icon: ClipboardList,
      },
      {
        title: "Mes contacts",
        url: "/dashboard/contacts",
        icon: BookUser,
      },
    ],
  },
  {
    id: 3,
    label: "Suivi",
    items: [
      {
        title: "Statistiques",
        url: "/dashboard/analytics",
        icon: ChartColumn,
      },
      {
        title: "Abonnement et factures",
        url: "/dashboard/billing",
        icon: CreditCard,
      },
    ],
  },
  {
    id: 4,
    label: "Mon compte",
    items: [
      {
        title: "Mon entreprise",
        url: "/dashboard/company",
        icon: Building2,
      },
      {
        title: "Mes documents",
        url: "/dashboard/company/documents",
        icon: FileText,
      },
      {
        title: "Réglages",
        url: "/dashboard/reglages",
        icon: Settings,
      },
    ],
  },
];

/** Back-office de la feature formation (admins et super admins). */
export const trainingAdminSidebarGroup: NavGroup = {
  id: 10,
  label: "Formation",
  items: [
    {
      title: "Validation",
      url: "/dashboard/formation/validation",
      icon: ClipboardCheck,
    },
    {
      title: "Centres de formation",
      url: "/dashboard/formation/centres",
      icon: BookOpenCheck,
    },
    {
      title: "Formateurs",
      url: "/dashboard/formation/formateurs",
      icon: UserCheck,
    },
    {
      title: "Statistiques",
      url: "/dashboard/formation/statistiques",
      icon: ChartColumn,
    },
  ],
};

/*
 * Menu centre de formation, rangé par usage comme ceux du candidat et de
 * l'entreprise : accueil, Formations (catalogue, inscrits), Équipe
 * pédagogique (formateurs, recrutement), puis le compte. Pastilles
 * (réservations en attente et messages non lus, candidatures de formateurs à
 * examiner) : useNavCounts dans nav-main. Centre non validé : rubriques
 * grisées par isCenterPathLocked.
 */
export const centerSidebarItems: NavGroup[] = [
  {
    id: 1,
    items: [
      {
        title: "Accueil",
        url: "/dashboard/centre",
        icon: House,
      },
    ],
  },
  {
    id: 2,
    label: "Formations",
    items: [
      {
        title: "Mes formations",
        url: "/dashboard/centre/formations",
        icon: BookOpen,
      },
      {
        title: "Réservations",
        url: "/dashboard/centre/reservations",
        icon: Inbox,
      },
    ],
  },
  {
    id: 3,
    label: "Équipe pédagogique",
    items: [
      {
        title: "Mes formateurs",
        url: "/dashboard/centre/formateurs",
        icon: Users,
      },
      {
        title: "Recrutement",
        url: "/dashboard/centre/recrutement",
        icon: Briefcase,
      },
    ],
  },
  {
    id: 4,
    label: "Mon compte",
    items: [
      {
        title: "Mon centre",
        url: "/dashboard/centre/profil",
        icon: Building2,
      },
      {
        title: "Documents légaux",
        url: "/dashboard/centre/documents",
        icon: FileText,
      },
      {
        title: "Abonnement et factures",
        url: "/dashboard/abonnement-centre",
        icon: CreditCard,
      },
      {
        title: "Réglages",
        url: "/dashboard/reglages",
        icon: Settings,
      },
    ],
  },
];

/*
 * Menu candidat, rangé par usage (comme les onglets de l'app) : accès rapide,
 * puis Emploi, Formation, et le compte en dernier. Pastilles (messages non lus,
 * contrats à signer) : useNavCounts dans nav-main.
 */
export const candidateSidebarItems: NavGroup[] = [
  {
    id: 1,
    items: [
      {
        title: "Accueil",
        url: "/dashboard/candidat",
        icon: House,
      },
      {
        title: "Messages",
        url: "/dashboard/candidat/messages",
        icon: MessageSquare,
      },
    ],
  },
  {
    id: 2,
    label: "Emploi",
    items: [
      {
        title: "Offres pour vous",
        url: "/dashboard/candidat/offres",
        icon: Sparkles,
      },
      {
        title: "Mes candidatures",
        url: "/dashboard/candidat/candidatures",
        icon: ClipboardList,
      },
      {
        title: "Mes favoris",
        url: "/dashboard/candidat/favoris",
        icon: Bookmark,
      },
      {
        title: "Toutes les offres",
        url: "/jobs",
        icon: Briefcase,
      },
    ],
  },
  {
    id: 3,
    label: "Formation",
    items: [
      {
        title: "Mes formations",
        url: "/dashboard/candidat/formations",
        icon: GraduationCap,
      },
      {
        title: "Trouver une formation",
        url: "/formations",
        icon: BookOpen,
      },
      {
        title: "Espace formateur",
        url: "/dashboard/candidat/formateur",
        icon: Presentation,
      },
    ],
  },
  {
    id: 4,
    label: "Mon compte",
    items: [
      {
        title: "Mon profil",
        url: "/dashboard/candidat/profil",
        icon: UserCircle,
      },
      {
        title: "Mon CV",
        url: "/dashboard/candidat/cv",
        icon: ScrollText,
      },
      {
        title: "Mes documents",
        url: "/dashboard/candidat/documents",
        icon: FileText,
      },
      {
        title: "Réglages",
        url: "/dashboard/reglages",
        icon: Settings,
      },
    ],
  },
];

export const sidebarItems: NavGroup[] = [
  {
    id: 1,
    label: "Plateforme",
    items: [
      {
        title: "Utilisateurs",
        url: "/dashboard/users",
        icon: Users,
      },
      {
        title: "Offres d'emploi",
        url: "/dashboard/jobs",
        icon: Briefcase,
      },
      {
        title: "Messagerie",
        url: "/dashboard/messages",
        icon: MessageSquare,
        // comingSoon: true,
      },
      {
        title: "Blog",
        url: "/dashboard/blog",
        icon: Newspaper,
      },
      {
        title: "Newsletter",
        url: "/dashboard/newsletter",
        icon: Mail,
      },
      {
        title: "Publicités",
        url: "/dashboard/publicites",
        icon: Megaphone,
      },
      {
        title: "Démo",
        url: "/dashboard/demo",
        icon: TestTubeDiagonal,
      },
      {
        title: "Administrateurs",
        url: "/dashboard/administrateurs",
        icon: ShieldCheck,
      },
      // {
      //   title: "Analytics",
      //   url: "/dashboard/coming-soon",
      //   icon: Gauge,
      //   comingSoon: true,
      // },
      // {
      //   title: "E-commerce",
      //   url: "/dashboard/coming-soon",
      //   icon: ShoppingBag,
      //   comingSoon: true,
      // },
      // {
      //   title: "Academy",
      //   url: "/dashboard/coming-soon",
      //   icon: GraduationCap,
      //   comingSoon: true,
      // },
      // {
      //   title: "Logistics",
      //   url: "/dashboard/coming-soon",
      //   icon: Forklift,
      //   comingSoon: true,
      // },
    ],
  },
  {
    id: 2,
    label: "Suivi",
    items: [
      // {
      //   title: "Email",
      //   url: "/dashboard/coming-soon",
      //   icon: Mail,
      //   comingSoon: true,
      // },
      {
        title: "Finance",
        url: "/dashboard/finance",
        icon: Banknote,
      },
      {
        title: "Contrats",
        url: "/dashboard/contracts",
        icon: ReceiptText,
      },
      // {
      //   title: "Calendar",
      //   url: "/dashboard/coming-soon",
      //   icon: Calendar,
      //   comingSoon: true,
      // },
      // {
      //   title: "Kanban",
      //   url: "/dashboard/coming-soon",
      //   icon: Kanban,
      //   comingSoon: true,
      // },
      // {
      //   title: "Invoice",
      //   url: "/dashboard/coming-soon",
      //   icon: ReceiptText,
      //   comingSoon: true,
      // },
      // {
      //   title: "Users",
      //   url: "/dashboard/coming-soon",
      //   icon: Users,
      //   comingSoon: true,
      // },
      // {
      //   title: "Roles",
      //   url: "/dashboard/coming-soon",
      //   icon: Lock,
      //   comingSoon: true,
      // },
    ],
  },
  // {
  //   id: 3,
  //   label: "Misc",
  //   items: [
  //     {
  //       title: "Others",
  //       url: "/dashboard/coming-soon",
  //       icon: SquareArrowUpRight,
  //       comingSoon: true,
  //     },
  //   ],
  // },
];
