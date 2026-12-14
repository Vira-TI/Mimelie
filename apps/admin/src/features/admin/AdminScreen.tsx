import { useState } from "react";
import {
  PageLayout,
  WorkspaceLoading,
  WorkspaceShell,
  type WorkspaceNavigationItem,
} from "@mimelie/design-system";
import { useLogout, useSession } from "../../api/hooks";
import { LoginScreen } from "../auth/LoginScreen";
import { LinksPanel, CategoriesPanel, PromoProductsPanel } from "../promotions/basic";
import { PromotionsPanel } from "../promotions/PromotionsPanel";
import { StorePanel } from "../store/StorePanel";
import { OrdersPanel } from "../store/OrdersPanel";
import { AdminToolbar, OverviewPanel } from "../dashboard/OverviewPanel";

type Tab = "Visão geral" | "Promoções" | "Produtos" | "Categorias" | "Links" | "Loja" | "Pedidos";

const tabs: Array<WorkspaceNavigationItem & { id: Tab }> = [
  { id: "Visão geral", label: "Visão geral", icon: "grid" },
  { id: "Promoções", label: "Promoções", icon: "tag" },
  { id: "Produtos", label: "Produtos", icon: "folder" },
  { id: "Categorias", label: "Categorias", icon: "folder" },
  { id: "Links", label: "Links", icon: "link" },
  { id: "Loja", label: "Loja", icon: "activity" },
  { id: "Pedidos", label: "Pedidos", icon: "send" },
];

export function AdminScreen() {
  const session = useSession();
  if (session.isLoading) return <WorkspaceLoading />;
  if (!session.data?.authenticated) return <LoginScreen />;
  return <AuthenticatedAdmin />;
}

function AuthenticatedAdmin() {
  const [tab, setTab] = useState<Tab>("Visão geral");
  const logout = useLogout();

  const content =
    tab === "Promoções" ? (
      <PromotionsPanel />
    ) : tab === "Produtos" ? (
      <PromoProductsPanel />
    ) : tab === "Categorias" ? (
      <CategoriesPanel />
    ) : tab === "Links" ? (
      <LinksPanel />
    ) : tab === "Loja" ? (
      <StorePanel />
    ) : tab === "Pedidos" ? (
      <OrdersPanel />
    ) : (
      <OverviewPanel />
    );

  return (
    <WorkspaceShell
      items={tabs}
      activeItem={tab}
      onNavigate={(id) => setTab(id as Tab)}
      toolbar={<AdminToolbar onSignOut={() => logout.mutate()} pending={logout.isPending} />}
    >
      <PageLayout as="section" width="fluid">
        {content}
      </PageLayout>
    </WorkspaceShell>
  );
}
