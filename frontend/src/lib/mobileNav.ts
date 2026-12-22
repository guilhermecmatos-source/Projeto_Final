export interface MobileNavItem {
  href: string;
  label: string;
  icon: string;
}

/** Atalhos principais na barra inferior (mobile). Filtrados por papel no componente. */
export const MOBILE_BOTTOM_NAV: MobileNavItem[] = [
  { href: "/dashboard", label: "Início", icon: "dashboard" },
  { href: "/travels", label: "Viagens", icon: "alt_route" },
  { href: "/fuel", label: "Abastecer", icon: "local_gas_station" },
  { href: "/inspection", label: "Inspeções", icon: "fact_check" },
];
