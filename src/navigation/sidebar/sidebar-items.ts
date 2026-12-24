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

export const companySidebarItems: NavGroup[] = [
  {
    id: 1,
    items: [
      {
        title: "Mon entreprise",
        url: "/dashboard/company",
        icon: Building2,
      },
      {
        title: "Offres d'emploi",
        url: "/dashboard/my-jobs",
        icon: Briefcase,
      },
      {
        title: "Candidatures",
        url: "/dashboard/my-applications",
        icon: ClipboardList,
      },
      {
        title: "Messagerie",
        url: "/dashboard/messagerie",
        icon: MessageSquare,
      },
      {
        title: "Mes contacts",
        url: "/dashboard/contacts",
        icon: BookUser,
      },
      {
        title: "Statistiques",
        url: "/dashboard/analytics",
        icon: ChartColumn,
      },
      {
        title: "Facturation",
        url: "/dashboard/billing",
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

export const centerSidebarItems: NavGroup[] = [
  {
    id: 1,
    items: [
      {
        title: "Accueil",
        url: "/dashboard/centre",
        icon: House,
      },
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
    ],
  },
  {
    id: 2,
    label: "Activité",
    items: [
      {
        title: "Formations",
        url: "/dashboard/centre/formations",
        icon: BookOpen,
      },
      {
        title: "Réservations",
        url: "/dashboard/centre/reservations",
        icon: Inbox,
      },
      {
        title: "Formateurs",
        url: "/dashboard/centre/formateurs",
        icon: Users,
      },
      {
        title: "Recrutement",
        url: "/dashboard/centre/recrutement",
        icon: Briefcase,
      },
      {
        title: "Abonnement",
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
        title: "Mes candidatures",
        url: "/dashboard/candidat/candidatures",
        icon: ClipboardList,
      },
      {
        title: "Messages",
        url: "/dashboard/candidat/messages",
        icon: MessageSquare,
      },
      {
        title: "Mes documents",
        url: "/dashboard/candidat/documents",
        icon: FileText,
      },
      {
        title: "Mes formations",
        url: "/dashboard/candidat/formations",
        icon: GraduationCap,
      },
      {
        title: "Espace formateur",
        url: "/dashboard/candidat/formateur",
        icon: Presentation,
      },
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
        title: "Réglages",
        url: "/dashboard/reglages",
        icon: Settings,
      },
    ],
  },
  {
    id: 2,
    label: "Explorer",
    items: [
      {
        title: "Offres pour vous",
        url: "/dashboard/candidat/offres",
        icon: Sparkles,
      },
      {
        title: "Mes favoris",
        url: "/dashboard/candidat/favoris",
        icon: Bookmark,
      },
      {
        title: "Offres d'emploi",
        url: "/jobs",
        icon: Briefcase,
      },
      {
        title: "Formations",
        url: "/formations",
        icon: BookOpen,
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
