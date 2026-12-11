"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { formatPHP } from "@/lib/utils";
import { PRODUCT_CATEGORIES } from "@/lib/constants/catalog";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { deleteProductAction, saveProductAction } from "@/lib/actions/products";
import { AdminTableScrollContainer } from "./AdminTableScrollContainer";
import { AdminPagination } from "./AdminPagination";
import { usePagination } from "@/hooks/use-pagination";

interface AdminProductsTabProps {
  productsList: any[];
  setProductsList: React.Dispatch<React.SetStateAction<any[]>>;
}

const INITIAL_PRODUCT_FORM = {
  id: "",
  name: "",
  categoryId: "drinkware",
  basePrice: 250,
  minQty: 25,
  stock: 100,
  description: "",
  colors: [] as { name: string; hex: string }[],
  imageUrls: [] as string[],
};

export function AdminProductsTab({ productsList, setProductsList }: AdminProductsTabProps) {
  const [activeProductDialog, setActiveProductDialog] = useState(false);
  const [productForm, setProductForm] = useState(INITIAL_PRODUCT_FORM);
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#1e3a8a");
  const [uploadingProductImages, setUploadingProductImages] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const pagination = usePagination(productsList);
  const deletingProductRef = useRef(false);

  useEffect(() => {
    if (!confirmDeleteOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deletingProductRef.current) {
        setConfirmDeleteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmDeleteOpen]);

  const handleConfirmDeleteProduct = async () => {
    const targetId = productForm.id;
    if (!targetId || deletingProductRef.current) return;

    deletingProductRef.current = true;
    setDeletingProduct(true);
    try {
      const res = await deleteProductAction(targetId);
      if (res.success) {
        setProductsList((prev) => prev.filter((p) => p.id !== targetId));
        setConfirmDeleteOpen(false);
        setActiveProductDialog(false);
        if (res.alreadyDeleted) {
          toast.info(res.message || "This product was already deleted.");
        } else {
          toast.success("Product deleted.");
        }
      } else {
        toast.error(res.error || "Failed to delete product.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete product.");
    } finally {
      deletingProductRef.current = false;
      setDeletingProduct(false);
    }
  };

  const handleAddProductColor = () => {
    const name = newColorName.trim();
    if (!name) {
      toast.error("Please enter a color name (e.g. Matte Black).");
      return;
    }
    setProductForm((prev) => ({
      ...prev,
      colors: [...prev.colors, { name, hex: newColorHex }],
    }));
    setNewColorName("");
  };

  const handleRemoveProductColor = (idx: number) => {
    setProductForm((prev) => ({
      ...prev,
      colors: prev.colors.filter((_, i) => i !== idx),
    }));
  };

  const handleUploadProductImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingProductImages(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));
      const res = await fetch("/api/admin/product-images", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to upload product images.");
        return;
      }
      setProductForm((prev) => ({
        ...prev,
        imageUrls: [...prev.imageUrls, ...(data.urls || [])],
      }));
      toast.success(`${(data.urls || []).length} sample image(s) uploaded!`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload images.");
    } finally {
      setUploadingProductImages(false);
      e.target.value = "";
    }
  };

  const handleSaveProduct = async () => {
    if (!productForm.name) {
      toast.error("Product name is required");
      return;
    }
    const res = await saveProductAction(productForm);
    if (res.success) {
      toast.success(productForm.id ? "Product updated!" : "New product created!");
      const saved = (res as any).product;
      if (productForm.id) {
        setProductsList((prev) =>
          prev.map((p) =>
            p.id === productForm.id
              ? {
                  ...p,
                  ...productForm,
                  options: saved?.options || { ...(p.options || {}), colors: productForm.colors },
                  imageUrls: saved?.imageUrls || productForm.imageUrls,
                }
              : p
          )
        );
      } else {
        setProductsList((prev) => [
          ...prev,
          {
            ...productForm,
            id: saved?.id || `prod-${Date.now()}`,
            options: saved?.options || { colors: productForm.colors },
            imageUrls: saved?.imageUrls || productForm.imageUrls,
            slug: productForm.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          },
        ]);
      }
      setActiveProductDialog(false);
    } else {
      toast.error(res.error || "Failed to save product");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">Products Catalog Management</h1>
          <p className="text-sm text-neutral-500">
            Manage product specifications, minimum order quantities, base prices, and descriptions.
          </p>
        </div>
        <button
          onClick={() => {
            setProductForm(INITIAL_PRODUCT_FORM);
            setNewColorName("");
            setNewColorHex("#1e3a8a");
            setActiveProductDialog(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" /> New Product
        </button>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden">
        <AdminTableScrollContainer ariaLabel="Scroll products table horizontally">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="bg-neutral-50 text-neutral-500 font-medium border-b border-neutral-100">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Base Price</th>
                <th className="px-4 py-3">MOQ</th>
                <th className="px-4 py-3">Colors</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {pagination.pageItems.map((p) => (
                <tr key={p.id} className="hover:bg-neutral-50/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0 p-1">
                        <ProductSvg
                          productId={p.id}
                          imageUrls={p.imageUrls}
                          className="w-full h-full"
                        />
                      </div>
                      <div>
                        <div className="font-semibold text-neutral-900">{p.name}</div>
                        <div className="text-[11px] text-neutral-400 font-mono">{p.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 capitalize text-neutral-600">
                    {p.categorySlug || p.categoryId || p.category}
                  </td>
                  <td className="px-4 py-3 font-semibold text-neutral-900">
                    {formatPHP(p.basePrice)}
                  </td>
                  <td className="px-4 py-3 text-neutral-600">{p.minQty} pcs</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {(p.options?.colors || []).slice(0, 5).map((c: any, idx: number) => (
                        <span
                          key={idx}
                          title={c.name}
                          className="w-4 h-4 rounded-full border border-neutral-300 inline-block"
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                      {(p.options?.colors || []).length > 5 && (
                        <span className="text-[10px] text-neutral-500 ml-0.5">
                          +{p.options.colors.length - 5}
                        </span>
                      )}
                      {(!p.options?.colors || p.options.colors.length === 0) && (
                        <span className="text-neutral-400">—</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => {
                        setProductForm({
                          id: p.id,
                          name: p.name,
                          categoryId: p.categorySlug || p.categoryId || "drinkware",
                          basePrice: Number(p.basePrice),
                          minQty: p.minQty,
                          stock: p.stock,
                          description: p.description,
                          colors: Array.isArray(p.options?.colors) ? p.options.colors : [],
                          imageUrls: Array.isArray(p.imageUrls) ? p.imageUrls : [],
                        });
                        setNewColorName("");
                        setNewColorHex("#1e3a8a");
                        setActiveProductDialog(true);
                      }}
                      className="px-2.5 py-1 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </AdminTableScrollContainer>
        <AdminPagination pagination={pagination} noun="products" />
      </div>

      {/* Modal: Product Edit/Create */}
      {activeProductDialog && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-neutral-900">
                {productForm.id ? "Edit Product" : "New Product"}
              </h3>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => setActiveProductDialog(false)}
                className="text-neutral-400 hover:text-neutral-600 font-bold text-lg disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-600 font-medium mb-1">Product Name</label>
                <input
                  type="text"
                  value={productForm.name}
                  onChange={(e) => setProductForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full p-2 border border-neutral-300 rounded text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-600 font-medium mb-1">Category</label>
                  <select
                    value={productForm.categoryId}
                    onChange={(e) =>
                      setProductForm((prev) => ({ ...prev, categoryId: e.target.value }))
                    }
                    className="w-full p-2 border border-neutral-300 rounded text-xs bg-white"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat.slug} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-600 font-medium mb-1">Base Price (₱)</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.basePrice}
                    onChange={(e) =>
                      setProductForm((prev) => ({ ...prev, basePrice: Number(e.target.value) }))
                    }
                    className="w-full p-2 border border-neutral-300 rounded text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-600 font-medium mb-1">MOQ (pcs)</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.minQty}
                    onChange={(e) =>
                      setProductForm((prev) => ({ ...prev, minQty: Number(e.target.value) }))
                    }
                    className="w-full p-2 border border-neutral-300 rounded text-xs"
                  />
                </div>
              </div>

              {/* Available Colors */}
              <div className="space-y-2 pt-1">
                <label className="block text-neutral-600 font-medium">Available Colors</label>
                {productForm.colors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {productForm.colors.map((c, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-neutral-100 border border-neutral-200 text-[11px] font-medium text-neutral-800"
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-neutral-300"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                        <button
                          type="button"
                          onClick={() => handleRemoveProductColor(idx)}
                          className="text-neutral-400 hover:text-destructive ml-0.5 font-bold"
                          aria-label={`Remove ${c.name}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="color"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className="w-9 h-8 p-0.5 border border-neutral-300 rounded cursor-pointer bg-white shrink-0"
                    title="Pick color"
                  />
                  <input
                    type="text"
                    placeholder="Color name (e.g. Matte Black)"
                    value={newColorName}
                    onChange={(e) => setNewColorName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddProductColor();
                      }
                    }}
                    className="flex-1 min-w-0 p-2 border border-neutral-300 rounded text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddProductColor}
                    className="px-3 py-2 text-xs font-semibold text-neutral-900 bg-white hover:bg-neutral-900 hover:text-white rounded border border-neutral-900 shrink-0"
                  >
                    + Add
                  </button>
                </div>
              </div>

              {/* Sample Product Pictures */}
              <div className="space-y-2 pt-1">
                <label className="block text-neutral-600 font-medium">Sample Product Pictures</label>
                {productForm.imageUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {productForm.imageUrls.map((url, idx) => (
                      <div
                        key={idx}
                        className="relative w-14 h-14 rounded-lg border border-neutral-200 overflow-hidden bg-neutral-50"
                      >
                        <img src={url} alt={`Sample ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setProductForm((prev) => ({
                              ...prev,
                              imageUrls: prev.imageUrls.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-neutral-900/75 text-white text-[10px] flex items-center justify-center hover:bg-destructive/90"
                          aria-label="Remove image"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  disabled={uploadingProductImages}
                  onChange={handleUploadProductImages}
                  className="w-full text-xs text-neutral-600 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-neutral-100 file:text-neutral-700 hover:file:bg-neutral-200"
                />
                {uploadingProductImages && (
                  <p className="text-[11px] text-neutral-900">Uploading sample images...</p>
                )}
              </div>

              <div>
                <label className="block text-neutral-600 font-medium mb-1">Description</label>
                <textarea
                  rows={3}
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full p-2 border border-neutral-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
              <div>
                {productForm.id && (
                  <button
                    type="button"
                    disabled={deletingProduct || uploadingProductImages}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="px-3 py-2 text-xs font-semibold text-destructive hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                  >
                    Delete Product
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={deletingProduct}
                  onClick={() => setActiveProductDialog(false)}
                  className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingProduct || uploadingProductImages}
                  onClick={handleSaveProduct}
                  className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm disabled:opacity-50"
                >
                  Save Product
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Product */}
      {confirmDeleteOpen && productForm.id && (
        <div
          className="fixed inset-0 z-[60] bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-delete-product-modal-title"
          onClick={() => {
            if (!deletingProduct) setConfirmDeleteOpen(false);
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-neutral-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3
                id="admin-delete-product-modal-title"
                className="text-base font-bold text-neutral-900"
              >
                Delete this product?
              </h3>
              <p className="text-xs font-semibold text-neutral-800">
                {productForm.name || productForm.id}
              </p>
              <p className="text-xs text-neutral-500 leading-relaxed">
                This removes it from the catalog and from the customer-facing Products page. This
                can&apos;t be undone.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={handleConfirmDeleteProduct}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-destructive hover:bg-red-700 rounded-lg shadow-sm transition-colors disabled:opacity-60"
              >
                {deletingProduct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {deletingProduct ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
