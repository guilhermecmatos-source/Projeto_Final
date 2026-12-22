export interface NavItem {
  href: string;
  label: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Painel", icon: "dashboard" },
  { href: "/travels", label: "Viagens", icon: "route" },
  { href: "/users", label: "Usuários", icon: "manage_accounts" },
  { href: "/vehicles", label: "Veículos", icon: "directions_car" },
  { href: "/drivers", label: "Motoristas", icon: "person" },
  { href: "/logistics", label: "Logística", icon: "alt_route" },
  { href: "/maintenance", label: "Manutenção", icon: "build" },
  { href: "/fuel", label: "Abastecimento", icon: "local_gas_station" },
  { href: "/inspection", label: "Inspeções", icon: "fact_check" },
  { href: "/reports", label: "Relatórios", icon: "bar_chart" },
  { href: "/bi", label: "BI", icon: "insights" },
  { href: "/intelligence", label: "Inteligência", icon: "psychology" },
  { href: "/comercial", label: "Comercial / Financeiro", icon: "payments" },
  { href: "/documents", label: "Documentos", icon: "folder" },
  { href: "/copilot", label: "Copilot IA", icon: "smart_toy" },
  { href: "/notifications", label: "Notificações", icon: "notifications" },
  { href: "/chat", label: "Chat Corporativo", icon: "chat" },
  { href: "/partners", label: "Rede Credenciada", icon: "handshake" },
  { href: "/settings", label: "Configurações", icon: "settings" },
];

export const AUTH_ROUTES = ["/login", "/forgot-password"];
