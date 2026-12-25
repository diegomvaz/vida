import {
  BookHeart,
  CalendarDays,
  GraduationCap,
  HeartPulse,
  ListChecks,
  type LucideIcon,
  Map,
  MapPin,
  Search,
  Sun,
  UsersRound,
} from "lucide-react";

type ItemMenu = { rota: string; nome: string; icone: LucideIcon; soCelular?: boolean };

export const NAVEGACAO: { titulo?: string; itens: ItemMenu[] }[] = [
  {
    itens: [
      { rota: "/", nome: "Hoje", icone: Sun },
      { rota: "/agenda", nome: "Agenda", icone: CalendarDays },
      { rota: "/busca", nome: "Busca", icone: Search, soCelular: true },
    ],
  },
  {
    titulo: "Módulos",
    itens: [
      { rota: "/tarefas", nome: "Tarefas", icone: ListChecks },
      { rota: "/saude", nome: "Saúde", icone: HeartPulse },
      { rota: "/recordacoes", nome: "Recordações", icone: BookHeart },
      { rota: "/estudos", nome: "Estudos", icone: GraduationCap },
    ],
  },
  {
    titulo: "Cadastros",
    itens: [
      { rota: "/pessoas", nome: "Pessoas", icone: UsersRound },
      { rota: "/locais", nome: "Locais", icone: MapPin },
      { rota: "/mapa", nome: "Mapa", icone: Map },
    ],
  },
];
