import { useState } from "react";
import {
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  StatusPill,
  useToast,
} from "@mimelie/design-system";
import type { StoreCategory, StoreProduct, StoreVariant } from "../../types";
import {
  ADMIN_KEYS,
  useDeleteResource,
  useResource,
  useSaveResource,
} from "../../api/hooks";
import { centsToReais, money, reaisToCents } from "../../api/client";
import { DataTable, RowActions, Section } from "../../components/shared";
import { FormModal, type FormValues } from "../../components/FormModal";

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Não foi possível concluir.";

type VariantDraft = {
  id?: string;
  name: string;
  sku: string;
  price: string;
  compareAt: string;
  stock: string;
  active: boolean;
};

type ProductDraft = {
  id?: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  categoryId: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  imageKey: string;
  imageAlt: string;
  variants: VariantDraft[];
};

const blankVariant = (): VariantDraft => ({ name: "Padrão", sku: "", price: "", compareAt: "", stock: "0", active: true });

const blankProduct = (categoryId = ""): ProductDraft => ({
  name: "",
  slug: "",
  shortDescription: "",
  description: "",
  categoryId,
  status: "DRAFT",
  imageKey: "",
  imageAlt: "",
  variants: [blankVariant()],
});

function toDraft(product: StoreProduct): ProductDraft {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    shortDescription: product.shortDescription,
    description: product.description ?? "",
    categoryId: product.categoryId,
    status: product.status,
    imageKey: product.images[0]?.key ?? "",
    imageAlt: product.images[0]?.alt ?? "",
    variants: product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      sku: variant.sku,
      price: centsToReais(variant.priceCents),
      compareAt: centsToReais(variant.compareAtCents),
      stock: String(variant.stock),
      active: variant.active,
    })),
  };
}

export function StorePanel() {
  const categories = useResource<StoreCategory>(ADMIN_KEYS.storeCategories, "/v1/admin/store/categories");
  const products = useResource<StoreProduct>(ADMIN_KEYS.storeProducts, "/v1/admin/store/products");
  const saveCategory = useSaveResource("/v1/admin/store/categories", ADMIN_KEYS.storeCategories);
  const removeCategory = useDeleteResource("/v1/admin/store/categories", ADMIN_KEYS.storeCategories);
  const saveProduct = useSaveResource("/v1/admin/store/products", ADMIN_KEYS.storeProducts);
  const removeProduct = useDeleteResource("/v1/admin/store/products", ADMIN_KEYS.storeProducts);
  const { showToast } = useToast();

  const [categoryOpen, setCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<StoreCategory | null>(null);
  const [productOpen, setProductOpen] = useState(false);
  const [draft, setDraft] = useState<ProductDraft>(blankProduct());
  const [formError, setFormError] = useState("");

  const submitCategory = (values: FormValues) => {
    saveCategory.mutate(
      {
        id: editingCategory?.id,
        body: { name: values.name, position: Number(values.position || 0) },
      },
      {
        onSuccess: () => {
          setCategoryOpen(false);
          setEditingCategory(null);
          showToast({ title: editingCategory ? "Categoria atualizada." : "Categoria criada.", tone: "success" });
        },
        onError: (cause) => showToast({ title: "Falha ao salvar", description: errorMessage(cause), tone: "error" }),
      },
    );
  };

  const patchDraft = (patch: Partial<ProductDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const patchVariant = (index: number, patch: Partial<VariantDraft>) =>
    setDraft((current) => ({
      ...current,
      variants: current.variants.map((variant, position) => (position === index ? { ...variant, ...patch } : variant)),
    }));

  const submitProduct = () => {
    setFormError("");
    if (!draft.name.trim() || !draft.shortDescription.trim() || !draft.categoryId) {
      setFormError("Preencha nome, descrição curta e categoria.");
      return;
    }
    if (draft.variants.some((variant) => !variant.name.trim() || !variant.sku.trim() || !variant.price)) {
      setFormError("Cada variação precisa de nome, SKU e preço.");
      return;
    }
    saveProduct.mutate(
      {
        id: draft.id,
        body: {
          name: draft.name,
          shortDescription: draft.shortDescription,
          description: draft.description || undefined,
          categoryId: draft.categoryId,
          status: draft.status,
          images: draft.imageKey
            ? [{ key: draft.imageKey, alt: draft.imageAlt || draft.name }]
            : [],
          variants: draft.variants.map((variant) => ({
            id: variant.id,
            name: variant.name,
            sku: variant.sku,
            priceCents: reaisToCents(variant.price),
            compareAtCents: variant.compareAt ? reaisToCents(variant.compareAt) : undefined,
            stock: Number(variant.stock || 0),
            active: variant.active,
          })),
          ...(draft.id ? {} : { slug: draft.slug || undefined }),
        },
      },
      {
        onSuccess: () => {
          setProductOpen(false);
          setDraft(blankProduct());
          showToast({ title: draft.id ? "Produto atualizado." : "Produto criado.", tone: "success" });
        },
        onError: (cause) => setFormError(errorMessage(cause)),
      },
    );
  };

  const categoryData = categories.data ?? [];
  const productData = products.data ?? [];

  return (
    <div className="grid gap-5">
      <Section
        eyebrow="Loja própria"
        title="Categorias da loja"
        description="Organizam a vitrine e o catálogo de vendas."
        action={
          <Button size="sm" onClick={() => { setEditingCategory(null); setCategoryOpen(true); }}>
            Nova categoria
          </Button>
        }
      >
        {categoryData.length ? (
          <DataTable head={["Nome", "Slug", "Ordem", "Ações"]}>
            {categoryData.map((category) => (
              <tr key={category.id}>
                <td className="px-2 py-3 font-medium">{category.name}</td>
                <td className="px-2 py-3 font-mono text-xs text-ink/55">{category.slug}</td>
                <td className="px-2 py-3 text-xs">{category.position}</td>
                <td className="px-2 py-3">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => { setEditingCategory(category); setCategoryOpen(true); }}>
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!window.confirm(`Excluir a categoria “${category.name}”?`)) return;
                        removeCategory.mutate(category.id, {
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
          <EmptyState title="Nenhuma categoria da loja" description="Crie uma categoria para cadastrar produtos de venda." />
        )}
      </Section>

      <Section
        eyebrow="Loja própria"
        title="Produtos da loja"
        description="Produtos vendidos pela Mimelie, com variações, estoque e preço em reais."
        action={
          <Button
            size="sm"
            onClick={() => {
              setDraft(blankProduct(categoryData[0]?.id ?? ""));
              setFormError("");
              setProductOpen(true);
            }}
          >
            Novo produto
          </Button>
        }
      >
        {productData.length ? (
          <DataTable head={["Produto", "Categoria", "Status", "Variações", "Preço", "Ações"]}>
            {productData.map((product) => {
              const first = product.variants[0];
              return (
                <tr key={product.id}>
                  <td className="max-w-[300px] px-2 py-3">
                    <strong className="block text-sm">{product.name}</strong>
                    <span className="font-mono text-[10px] text-ink/45">{product.slug}</span>
                  </td>
                  <td className="px-2 py-3 text-xs">{product.category}</td>
                  <td className="px-2 py-3">
                    <StatusPill tone={product.status === "ACTIVE" ? "green" : product.status === "DRAFT" ? "neutral" : "orange"}>
                      {product.status === "ACTIVE" ? "Ativo" : product.status === "DRAFT" ? "Rascunho" : "Arquivado"}
                    </StatusPill>
                  </td>
                  <td className="px-2 py-3 text-xs">{product.variants.length}</td>
                  <td className="px-2 py-3 text-xs font-semibold">{first ? money(first.priceCents) : "—"}</td>
                  <td className="px-2 py-3">
                    <RowActions>
                      <Button size="sm" variant="secondary" onClick={() => { setDraft(toDraft(product)); setFormError(""); setProductOpen(true); }}>
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (!window.confirm(`Excluir o produto “${product.name}”?`)) return;
                          removeProduct.mutate(product.id, {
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
              );
            })}
          </DataTable>
        ) : (
          <EmptyState title="Nenhum produto na loja" description="Cadastre o primeiro produto vendido pela Mimelie." />
        )}
      </Section>

      <FormModal
        open={categoryOpen}
        title={editingCategory ? "Editar categoria da loja" : "Nova categoria da loja"}
        fields={[
          { name: "name", label: "Nome", required: true },
          { name: "position", label: "Ordem", kind: "number", placeholder: "0" },
        ]}
        initial={editingCategory ?? undefined}
        onClose={() => setCategoryOpen(false)}
        onSubmit={submitCategory}
        pending={saveCategory.isPending}
      />

      <Modal
        open={productOpen}
        onClose={() => setProductOpen(false)}
        title={draft.id ? "Editar produto da loja" : "Novo produto da loja"}
        description="Preços em reais. O checkout usa a primeira variação ativa."
        className="max-w-3xl"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setProductOpen(false)} disabled={saveProduct.isPending}>
              Cancelar
            </Button>
            <Button type="button" onClick={submitProduct} disabled={saveProduct.isPending}>
              {saveProduct.isPending ? "Salvando…" : "Salvar produto"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome">
            <Input onChange={(event) => patchDraft({ name: event.target.value })} value={draft.name} />
          </Field>
          <Field label="Slug (opcional)">
            <Input onChange={(event) => patchDraft({ slug: event.target.value })} placeholder="nuvem-de-cacau" value={draft.slug} />
          </Field>
          <Field className="sm:col-span-2" label="Descrição curta">
            <Input onChange={(event) => patchDraft({ shortDescription: event.target.value })} value={draft.shortDescription} />
          </Field>
          <Field className="sm:col-span-2" label="Descrição completa (opcional)">
            <Input onChange={(event) => patchDraft({ description: event.target.value })} value={draft.description} />
          </Field>
          <Field label="Categoria">
            <Select onChange={(event) => patchDraft({ categoryId: event.target.value })} value={draft.categoryId}>
              <option value="">Selecione…</option>
              {categoryData.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select onChange={(event) => patchDraft({ status: event.target.value as ProductDraft["status"] })} value={draft.status}>
              <option value="DRAFT">Rascunho</option>
              <option value="ACTIVE">Ativo</option>
              <option value="ARCHIVED">Arquivado</option>
            </Select>
          </Field>
          <Field label="URL da imagem (opcional)">
            <Input onChange={(event) => patchDraft({ imageKey: event.target.value })} placeholder="https://…" value={draft.imageKey} />
          </Field>
          <Field label="Texto alternativo da imagem">
            <Input onChange={(event) => patchDraft({ imageAlt: event.target.value })} value={draft.imageAlt} />
          </Field>
        </div>

        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Variações</h3>
            <Button size="sm" variant="secondary" type="button" onClick={() => patchDraft({ variants: [...draft.variants, blankVariant()] })}>
              Adicionar variação
            </Button>
          </div>
          <div className="grid gap-3">
            {draft.variants.map((variant, index) => (
              <div className="grid gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[1.2fr_1fr_.8fr_.8fr_.6fr_auto]" key={index}>
                <Input placeholder="Nome" value={variant.name} onChange={(event) => patchVariant(index, { name: event.target.value })} />
                <Input placeholder="SKU" value={variant.sku} onChange={(event) => patchVariant(index, { sku: event.target.value })} />
                <Input placeholder="Preço R$" value={variant.price} onChange={(event) => patchVariant(index, { price: event.target.value })} />
                <Input placeholder="De R$" value={variant.compareAt} onChange={(event) => patchVariant(index, { compareAt: event.target.value })} />
                <Input placeholder="Estoque" value={variant.stock} onChange={(event) => patchVariant(index, { stock: event.target.value })} />
                <Button
                  size="sm"
                  variant="ghost"
                  type="button"
                  disabled={draft.variants.length === 1}
                  onClick={() => patchDraft({ variants: draft.variants.filter((_, position) => position !== index) })}
                >
                  Remover
                </Button>
              </div>
            ))}
          </div>
        </div>
        {formError ? <p className="mt-4 rounded-[14px] border border-danger/15 bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">{formError}</p> : null}
      </Modal>
    </div>
  );
}
