import { useState } from "react";
import { Button, EmptyState, StatusPill, useToast } from "@mimelie/design-system";
import type { AffiliateLink, PromoCategory, PromoProduct } from "../../types";
import { ADMIN_KEYS, useDeleteResource, useResource, useSaveResource } from "../../api/hooks";
import { DataTable, EmptyRow, RowActions, Section } from "../../components/shared";
import { FormModal, type FormValues } from "../../components/FormModal";

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Não foi possível concluir.";

export function LinksPanel() {
  const links = useResource<AffiliateLink>(ADMIN_KEYS.links, "/v1/admin/affiliate-links");
  const save = useSaveResource("/v1/admin/affiliate-links", ADMIN_KEYS.links);
  const remove = useDeleteResource("/v1/admin/affiliate-links", ADMIN_KEYS.links);
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AffiliateLink | null>(null);

  const submit = (values: FormValues) => {
    save.mutate(
      {
        id: editing?.id,
        body: {
          label: values.label,
          url: values.url,
          network: values.network || undefined,
        },
      },
      {
        onSuccess: () => {
          setOpen(false);
          setEditing(null);
          showToast({ title: editing ? "Link atualizado." : "Link criado.", tone: "success" });
        },
        onError: (cause) => showToast({ title: "Falha ao salvar", description: errorMessage(cause), tone: "error" }),
      },
    );
  };

  const data = links.data ?? [];
  return (
    <Section
      eyebrow="Afiliados"
      title="Links"
      description="Destinos de compra das promoções. Cada produto promocional aponta para um link."
      action={
        <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}>
          Novo link
        </Button>
      }
    >
      {links.error ? <p className="mb-4 text-sm text-danger">{errorMessage(links.error)}</p> : null}
      {data.length ? (
        <DataTable head={["Rótulo", "URL", "Rede", "Ações"]}>
          {data.map((link) => (
            <tr key={link.id}>
              <td className="px-2 py-3 font-medium">{link.label}</td>
              <td className="max-w-[320px] truncate px-2 py-3 text-xs text-ink/60">{link.url}</td>
              <td className="px-2 py-3 text-xs">{link.network || "—"}</td>
              <td className="px-2 py-3">
                <RowActions>
                  <Button size="sm" variant="secondary" onClick={() => { setEditing(link); setOpen(true); }}>
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (!window.confirm(`Excluir o link “${link.label}”?`)) return;
                      remove.mutate(link.id, {
                        onSuccess: () => showToast({ title: "Link excluído.", tone: "success" }),
                        onError: (cause) => showToast({ title: "Falha ao excluir", description: errorMessage(cause), tone: "error" }),
                      });
                    }}
                  >
                    Excluir
                  </Button>
                </RowActions>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState title="Nenhum link cadastrado" description="Comece cadastrando o link de afiliado da loja parceira." />
      )}
      <FormModal
        open={open}
        title={editing ? "Editar link" : "Novo link de afiliado"}
        description="A URL precisa ser o link completo que recebe a comissão."
        fields={[
          { name: "label", label: "Rótulo", required: true, placeholder: "Loja da Beleza" },
          { name: "network", label: "Rede (opcional)", placeholder: "Amazon, Shopee…" },
          { name: "url", label: "URL do link", kind: "url", required: true, full: true, placeholder: "https://…" },
        ]}
        initial={editing ?? undefined}
        onClose={() => setOpen(false)}
        onSubmit={submit}
        pending={save.isPending}
      />
    </Section>
  );
}

export function CategoriesPanel() {
  const categories = useResource<PromoCategory>(ADMIN_KEYS.categories, "/v1/admin/categories");
  const save = useSaveResource("/v1/admin/categories", ADMIN_KEYS.categories);
  const remove = useDeleteResource("/v1/admin/categories", ADMIN_KEYS.categories);
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PromoCategory | null>(null);

  const submit = (values: FormValues) => {
    save.mutate(
      {
        id: editing?.id,
        body: {
          name: values.name,
          description: values.description || undefined,
          ...(editing ? {} : { slug: values.slug || undefined }),
        },
      },
      {
        onSuccess: () => {
          setOpen(false);
          setEditing(null);
          showToast({ title: editing ? "Categoria atualizada." : "Categoria criada.", tone: "success" });
        },
        onError: (cause) => showToast({ title: "Falha ao salvar", description: errorMessage(cause), tone: "error" }),
      },
    );
  };

  const data = categories.data ?? [];
  return (
    <Section
      eyebrow="Curadoria"
      title="Categorias"
      description="Agrupam produtos e alimentam o filtro do site público."
      action={
        <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}>
          Nova categoria
        </Button>
      }
    >
      {data.length ? (
        <DataTable head={["Nome", "Slug", "Descrição", "Ações"]}>
          {data.map((category) => (
            <tr key={category.id}>
              <td className="px-2 py-3 font-medium">{category.name}</td>
              <td className="px-2 py-3 font-mono text-xs text-ink/55">{category.slug}</td>
              <td className="max-w-[360px] truncate px-2 py-3 text-xs text-ink/60">{category.description || "—"}</td>
              <td className="px-2 py-3">
                <RowActions>
                  <Button size="sm" variant="secondary" onClick={() => { setEditing(category); setOpen(true); }}>
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (!window.confirm(`Excluir a categoria “${category.name}”?`)) return;
                      remove.mutate(category.id, {
                        onSuccess: () => showToast({ title: "Categoria excluída.", tone: "success" }),
                        onError: (cause) => showToast({ title: "Falha ao excluir", description: errorMessage(cause), tone: "error" }),
                      });
                    }}
                  >
                    Excluir
                  </Button>
                </RowActions>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState title="Nenhuma categoria" description="Crie a primeira categoria de promoções." />
      )}
      <FormModal
        open={open}
        title={editing ? "Editar categoria" : "Nova categoria"}
        fields={[
          { name: "name", label: "Nome", required: true },
          { name: "slug", label: editing ? "Slug (imutável aqui)" : "Slug (opcional)", placeholder: "cilios" },
          { name: "description", label: "Descrição", kind: "textarea", full: true },
        ]}
        initial={editing ?? undefined}
        onClose={() => setOpen(false)}
        onSubmit={submit}
        pending={save.isPending}
      />
    </Section>
  );
}

export function PromoProductsPanel() {
  const products = useResource<PromoProduct>(ADMIN_KEYS.products, "/v1/admin/products");
  const categories = useResource<PromoCategory>(ADMIN_KEYS.categories, "/v1/admin/categories");
  const links = useResource<AffiliateLink>(ADMIN_KEYS.links, "/v1/admin/affiliate-links");
  const save = useSaveResource("/v1/admin/products", ADMIN_KEYS.products);
  const remove = useDeleteResource("/v1/admin/products", ADMIN_KEYS.products);
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PromoProduct | null>(null);

  const categoryName = (id: string) => categories.data?.find((item) => item.id === id)?.name ?? "—";
  const linkName = (id: string) => links.data?.find((item) => item.id === id)?.label ?? "—";

  const submit = (values: FormValues) => {
    save.mutate(
      {
        id: editing?.id,
        body: {
          name: values.name,
          categoryId: values.categoryId,
          affiliateLinkId: values.affiliateLinkId,
          imageUrl: values.imageUrl || undefined,
          description: values.description || undefined,
          ...(editing ? {} : { slug: values.slug || undefined }),
        },
      },
      {
        onSuccess: () => {
          setOpen(false);
          setEditing(null);
          showToast({ title: editing ? "Produto atualizado." : "Produto criado.", tone: "success" });
        },
        onError: (cause) => showToast({ title: "Falha ao salvar", description: errorMessage(cause), tone: "error" }),
      },
    );
  };

  const data = products.data ?? [];
  return (
    <Section
      eyebrow="Catálogo promocional"
      title="Produtos"
      description="Produtos de lojas parceiras que recebem promoções. Não são os produtos da loja própria."
      action={
        <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}>
          Novo produto
        </Button>
      }
    >
      {data.length ? (
        <DataTable head={["Produto", "Categoria", "Link", "Ações"]}>
          {data.map((product) => (
            <tr key={product.id}>
              <td className="px-2 py-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-subtle text-xs font-bold text-ink/40">
                    {product.imageUrl ? <img alt="" className="h-full w-full object-cover" src={product.imageUrl} /> : product.name.slice(0, 1)}
                  </span>
                  <div>
                    <strong className="block text-sm">{product.name}</strong>
                    <span className="font-mono text-[10px] text-ink/45">{product.slug}</span>
                  </div>
                </div>
              </td>
              <td className="px-2 py-3 text-xs">{categoryName(product.categoryId)}</td>
              <td className="px-2 py-3 text-xs">{linkName(product.affiliateLinkId)}</td>
              <td className="px-2 py-3">
                <RowActions>
                  <Button size="sm" variant="secondary" onClick={() => { setEditing(product); setOpen(true); }}>
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (!window.confirm(`Excluir “${product.name}”?`)) return;
                      remove.mutate(product.id, {
                        onSuccess: () => showToast({ title: "Produto excluído.", tone: "success" }),
                        onError: (cause) => showToast({ title: "Falha ao excluir", description: errorMessage(cause), tone: "error" }),
                      });
                    }}
                  >
                    Excluir
                  </Button>
                </RowActions>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState title="Nenhum produto promocional" description="Cadastre o produto antes de criar a promoção." />
      )}
      <FormModal
        open={open}
        title={editing ? "Editar produto" : "Novo produto promocional"}
        fields={[
          { name: "name", label: "Nome", required: true },
          { name: "slug", label: "Slug (opcional)", placeholder: "curva-de-caramelo" },
          {
            name: "categoryId",
            label: "Categoria",
            kind: "select",
            required: true,
            options: (categories.data ?? []).map((item) => ({ value: item.id, label: item.name })),
          },
          {
            name: "affiliateLinkId",
            label: "Link de afiliado",
            kind: "select",
            required: true,
            options: (links.data ?? []).map((item) => ({ value: item.id, label: item.label })),
          },
          { name: "imageUrl", label: "URL da imagem", kind: "url", full: true, placeholder: "https://…" },
          { name: "description", label: "Descrição", kind: "textarea", full: true },
        ]}
        initial={editing ?? undefined}
        onClose={() => setOpen(false)}
        onSubmit={submit}
        pending={save.isPending}
      />
      {!categories.data?.length || !links.data?.length ? (
        <p className="mt-4 text-xs text-amber">
          Cadastre ao menos uma categoria e um link de afiliado para criar produtos.
        </p>
      ) : null}
      {products.data?.length ? (
        <div className="mt-4">
          <StatusPill tone="neutral">{products.data.length} produto(s)</StatusPill>
        </div>
      ) : null}
    </Section>
  );
}
