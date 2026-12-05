"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Pencil,
  X,
  Check,
  Search,
  UtensilsCrossed,
  AlertTriangle,
  Sun,
  Moon,
} from "lucide-react";

interface SessionData {
  restaurantId: string;
  restaurantName: string;
  city: string;
  totalTables: number;
  role: "owner" | "staff";
}

interface MenuItem {
  id: string;
  category: string;
  name: string;
  description: string | null;
  price: number;
  is_veg: boolean;
  is_available: boolean;
}

type UiThemeMode = "dark" | "light";

const THEME_STORAGE_KEY = "restrosync_ui_theme";

const CATEGORIES = [
  "Starters",
  "Fast Food",
  "Main Course",
  "Breads & Rice",
  "Beverages",
  "Desserts",
];

export default function MenuManagerPage() {
  const router = useRouter();
  const [uiTheme, setUiTheme] = useState<UiThemeMode>("dark");
  const [session, setSession] = useState<SessionData | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Custom category states
  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const [showCategoryInput, setShowCategoryInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  // Add New Dish Form States
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("Fast Food");
  const [description, setDescription] = useState("");
  const [isVeg, setIsVeg] = useState(true);
  const [adding, setAdding] = useState(false);

  // Edit Dish Modal States
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editIsVeg, setEditIsVeg] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Custom Delete Confirmation Modal States
  const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "light" || savedTheme === "dark") {
        setUiTheme(savedTheme);
      }
    } catch {
      // Ignore storage read error
    }
  }, []);

  const handleToggleTheme = (nextTheme?: UiThemeMode) => {
    setUiTheme((prev) => {
      const target: UiThemeMode =
        nextTheme ?? (prev === "dark" ? "light" : "dark");
      try {
        localStorage.setItem(THEME_STORAGE_KEY, target);
      } catch {
        // Ignore storage write error
      }
      return target;
    });
  };

  const isDark = uiTheme === "dark";

  useEffect(() => {
    const saved = localStorage.getItem("restro_session");
    if (!saved) {
      router.push("/");
      return;
    }
    const parsed: SessionData = JSON.parse(saved);
    if (parsed.role !== "owner") {
      router.push("/dashboard");
      return;
    }
    setSession(parsed);
  }, [router]);

  const fetchMenu = useCallback(async (restaurantId: string) => {
    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("category", { ascending: true });

    if (!error && data) {
      setItems(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (session) {
      fetchMenu(session.restaurantId);
    }
  }, [session, fetchMenu]);

  const availableCategories = useMemo(() => {
    const merged = new Set<string>(CATEGORIES);
    extraCategories.forEach((cat) => {
      const trimmed = cat.trim();
      if (trimmed) merged.add(trimmed);
    });
    items.forEach((item) => {
      const trimmed = item.category?.trim();
      if (trimmed) merged.add(trimmed);
    });
    return Array.from(merged);
  }, [items, extraCategories]);

  const handleCreateCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;

    const existingMatch = availableCategories.find(
      (c) => c.toLowerCase() === trimmed.toLowerCase(),
    );
    const finalCat = existingMatch || trimmed;

    setExtraCategories((prev) =>
      prev.some((c) => c.toLowerCase() === finalCat.toLowerCase())
        ? prev
        : [...prev, finalCat],
    );
    setCategory(finalCat);
    setNewCategoryName("");
    setShowCategoryInput(false);
  };

  // Add New Dish
  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || session.role !== "owner" || !name.trim() || !price) return;

    setAdding(true);
    const { error } = await supabase.from("menu_items").insert([
      {
        restaurant_id: session.restaurantId,
        name: name.trim(),
        price: Number(price),
        category: category.trim(),
        description: description.trim() || null,
        is_veg: isVeg,
        is_available: true,
      },
    ]);

    setAdding(false);
    if (!error) {
      setName("");
      setPrice("");
      setDescription("");
      fetchMenu(session.restaurantId);
    }
  };

  // Open Edit Modal
  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditPrice(String(item.price));
    setEditCategory(item.category);
    setEditDescription(item.description || "");
    setEditIsVeg(item.is_veg);
  };

  // Save Edited Dish
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !session ||
      session.role !== "owner" ||
      !editingItem ||
      !editName.trim() ||
      !editPrice
    )
      return;

    setSavingEdit(true);
    const { error } = await supabase
      .from("menu_items")
      .update({
        name: editName.trim(),
        price: Number(editPrice),
        category: editCategory,
        description: editDescription.trim() || null,
        is_veg: editIsVeg,
      })
      .eq("id", editingItem.id);

    setSavingEdit(false);
    if (!error) {
      setEditingItem(null);
      fetchMenu(session.restaurantId);
    }
  };

  // Toggle Availability (In Stock / Sold Out)
  const handleToggleStock = async (item: MenuItem) => {
    if (!session || session.role !== "owner") return;
    const { error } = await supabase
      .from("menu_items")
      .update({ is_available: !item.is_available })
      .eq("id", item.id);

    if (!error) {
      fetchMenu(session.restaurantId);
    }
  };

  // Confirm & Execute Delete (Safely detaches past order history reference first)
  const confirmDeleteDish = async () => {
    if (!session || session.role !== "owner" || !deletingItem) return;
    setIsDeleting(true);

    // 1. Detach foreign key from past order_items so historical bills stay intact
    await supabase
      .from("order_items")
      .update({ menu_item_id: null })
      .eq("menu_item_id", deletingItem.id);

    // 2. Delete the dish from menu_items
    const { error } = await supabase
      .from("menu_items")
      .delete()
      .eq("id", deletingItem.id);

    setIsDeleting(false);

    if (!error) {
      setItems((prev) => prev.filter((i) => i.id !== deletingItem.id));
      setDeletingItem(null);
    }
  };

  if (!session || loading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${
          isDark ? "bg-[#0d1322] text-slate-300" : "bg-slate-50 text-slate-500"
        }`}
      >
        <p className="font-medium text-sm lg:text-base">
          Loading Menu Manager...
        </p>
      </div>
    );
  }

  const filteredItems = items.filter(
    (i) =>
      i.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      i.category.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div
      className={`min-h-screen w-full pb-5 text-sm lg:text-[15px] transition-colors ${
        isDark ? "bg-[#0d1322] text-slate-100" : "bg-slate-50 text-slate-900"
      }`}
    >
      <style jsx>{`
        .rs-menu-input,
        .rs-menu-input:-webkit-autofill,
        .rs-menu-input:-webkit-autofill:hover,
        .rs-menu-input:-webkit-autofill:focus {
          background: transparent !important;
          background-color: transparent !important;
          -webkit-box-shadow: 0 0 0 1000px transparent inset !important;
          -webkit-text-fill-color: ${isDark ? "#ffffff" : "#0f172a"} !important;
          color: ${isDark ? "#ffffff" : "#0f172a"} !important;
          caret-color: ${isDark ? "#ffffff" : "#0f172a"} !important;
          transition: background-color 5000s ease-in-out 0s;
        }
        .rs-menu-input::placeholder {
          color: ${isDark ? "#64748b" : "#94a3b8"} !important;
          -webkit-text-fill-color: ${isDark ? "#64748b" : "#94a3b8"} !important;
          opacity: 1;
        }
        select.rs-menu-select {
          background-color: ${isDark ? "#11192c" : "#ffffff"} !important;
          color: ${isDark ? "#f1f5f9" : "#0f172a"} !important;
        }
        select.rs-menu-select option {
          background-color: ${isDark ? "#11192c" : "#ffffff"};
          color: ${isDark ? "#f1f5f9" : "#0f172a"};
        }
      `}</style>

      {/* Full-Width Sticky Header with Search Bar */}
      <header
        className={`w-full border-b sticky top-0 z-30 backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#121a2e]/95 border-slate-800/90"
            : "bg-white/95 border-slate-200"
        }`}
      >
        <div className="w-full px-3 sm:px-6 min-h-16 lg:min-h-[68px] py-2 flex items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
            <Link
              href="/dashboard"
              className={`p-2 rounded-xl transition shrink-0 ${
                isDark
                  ? "hover:bg-[#18223a] text-slate-300 hover:text-white"
                  : "hover:bg-slate-100 text-slate-600"
              }`}
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg lg:text-xl font-extrabold truncate">
                Menu &amp; Prices Manager
              </h1>
              <p
                className={`text-xs lg:text-[13px] truncate ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {session.restaurantName} • {items.length} Total Dishes
              </p>
            </div>
          </div>

          {/* Center/Right Search Bar in Header */}
          <div className="flex-1 max-w-md mx-1 sm:mx-2 hidden md:block">
            <div
              className={`relative rounded-xl border transition ${
                isDark
                  ? "bg-[#11192c]/90 border-slate-700/80 focus-within:border-orange-500"
                  : "bg-slate-50 border-slate-200 focus-within:border-orange-500"
              }`}
            >
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes by name or category..."
                className="rs-menu-input appearance-none bg-transparent w-full pl-10 pr-8 py-2 rounded-xl text-xs sm:text-sm outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-orange-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Theme Switcher"
              className={`inline-flex items-center p-1 rounded-xl border shrink-0 ${
                isDark
                  ? "bg-[#18223a] border-slate-700/80"
                  : "bg-slate-100 border-slate-200"
              }`}
            >
              <button
                type="button"
                onClick={() => handleToggleTheme("dark")}
                title="Dark Theme"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  isDark
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Dark</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleTheme("light")}
                title="Light Theme"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  !isDark
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="hidden sm:inline">Light</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="md:hidden px-3 pb-2.5">
          <div
            className={`relative rounded-xl border transition ${
              isDark
                ? "bg-[#11192c]/90 border-slate-700/80 focus-within:border-orange-500"
                : "bg-slate-50 border-slate-200 focus-within:border-orange-500"
            }`}
          >
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes by name or category..."
              className="rs-menu-input appearance-none bg-transparent w-full pl-10 pr-8 py-2 rounded-xl text-xs outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-orange-400"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Full-Width Workspace */}
      <main className="w-full px-3 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sticky Left Column: Add New Dish Form */}
        <div className="lg:col-span-4 xl:col-span-4 lg:sticky lg:top-[84px] z-20">
          <section
            className={`border rounded-2xl p-5 sm:p-6 shadow-sm transition-colors ${
              isDark
                ? "bg-[#162038]/95 border-slate-800/90"
                : "bg-white border-slate-200"
            }`}
          >
            <h2 className="text-base lg:text-lg font-extrabold mb-4 flex items-center gap-2">
              <Plus className="w-4 h-4 text-orange-500" /> Add New Dish
            </h2>

            <form onSubmit={handleAddDish} className="space-y-3.5">
              <div>
                <label
                  className={`block text-xs lg:text-[13px] font-bold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Dish Name *
                </label>
                <div
                  className={`rounded-xl border transition ${
                    isDark
                      ? "bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500"
                      : "bg-transparent border-slate-300 focus-within:border-orange-500"
                  }`}
                >
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Paneer Tikka Masala"
                    className="rs-menu-input appearance-none bg-transparent w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    className={`block text-xs lg:text-[13px] font-bold mb-1 ${
                      isDark ? "text-slate-300" : "text-slate-700"
                    }`}
                  >
                    Price (₹) *
                  </label>
                  <div
                    className={`rounded-xl border transition ${
                      isDark
                        ? "bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500"
                        : "bg-transparent border-slate-300 focus-within:border-orange-500"
                    }`}
                  >
                    <input
                      type="number"
                      required
                      min="1"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="180"
                      className="rs-menu-input appearance-none bg-transparent w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      className={`block text-xs lg:text-[13px] font-bold mb-1 ${
                        isDark ? "text-slate-300" : "text-slate-700"
                      }`}
                    >
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCategoryInput((prev) => !prev);
                        setNewCategoryName("");
                      }}
                      title="Add Category"
                      className={`shrink-0 text-xs font-bold flex items-center gap-1 transition mb-1 cursor-pointer ${
                        isDark
                          ? "text-orange-400 hover:text-orange-300"
                          : "text-orange-700"
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Category</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className={`rs-menu-select w-full min-w-0 px-3 py-2.5 border rounded-xl text-sm font-semibold outline-none focus:border-orange-500 ${
                        isDark
                          ? "border-slate-700 text-white [-webkit-text-fill-color:#ffffff]"
                          : "border-slate-300 text-slate-900 [-webkit-text-fill-color:#0f172a]"
                      }`}
                    >
                      {availableCategories.map((cat) => (
                        <option
                          key={cat}
                          value={cat}
                          className={
                            isDark
                              ? "bg-[#11192c] text-white [-webkit-text-fill-color:#ffffff]"
                              : "bg-white text-slate-900 [-webkit-text-fill-color:#0f172a]"
                          }
                        >
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label
                  className={`block text-xs lg:text-[13px] font-bold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Short Description (Optional)
                </label>
                <div
                  className={`rounded-xl border transition ${
                    isDark
                      ? "bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500"
                      : "bg-transparent border-slate-300 focus-within:border-orange-500"
                  }`}
                >
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g., Served with green chutney & onions"
                    className="rs-menu-input appearance-none bg-transparent w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                  />
                </div>
              </div>

              {/* Veg / Non-Veg Selector */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsVeg(true)}
                  className={`py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isVeg
                      ? isDark
                        ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                        : "bg-emerald-50 border-emerald-600 text-emerald-700"
                      : isDark
                        ? "bg-[#11192c] border-slate-700 text-slate-300"
                        : "bg-white border-slate-200 text-slate-600"
                  }`}
                >
                  <span className="w-3 h-3 border border-emerald-600 flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                  </span>
                  Pure Veg
                </button>

                <button
                  type="button"
                  onClick={() => setIsVeg(false)}
                  className={`py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    !isVeg
                      ? isDark
                        ? "bg-red-500/20 border-red-500 text-red-300"
                        : "bg-red-50 border-red-600 text-red-700"
                      : isDark
                        ? "bg-[#11192c] border-slate-700 text-slate-300"
                        : "bg-white border-slate-200 text-slate-600"
                  }`}
                >
                  <span className="w-3 h-3 border border-red-600 flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-600"></span>
                  </span>
                  Non-Veg
                </button>
              </div>

              <button
                type="submit"
                disabled={adding}
                className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-xl text-sm shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {adding ? "Adding Dish..." : "+ Add to Menu"}
              </button>

              {showCategoryInput && (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleCreateCategory();
                      } else if (e.key === "Escape") {
                        setShowCategoryInput(false);
                        setNewCategoryName("");
                      }
                    }}
                    placeholder="Category name & press Enter..."
                    className={`rs-menu-input appearance-none bg-transparent w-full px-3 py-2 border rounded-xl text-xs sm:text-sm outline-none ${
                      isDark
                        ? "bg-[#11192c]/80 border-orange-500/60 focus:border-orange-500"
                        : "border-orange-400 focus:border-orange-600"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleCreateCategory}
                    title="Save Category"
                    className="p-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white transition shrink-0 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              )}
            </form>
          </section>
        </div>

        {/* Right Column: Existing Menu Items List */}
        <section className="lg:col-span-8 xl:col-span-8 space-y-3">
          {filteredItems.length === 0 ? (
            <div
              className={`border rounded-2xl p-12 text-center ${
                isDark
                  ? "bg-[#162038]/90 border-slate-800/90"
                  : "bg-white border-slate-200"
              }`}
            >
              <UtensilsCrossed className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <p className="text-sm lg:text-base font-semibold text-slate-400">
                No dishes found.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className={`border rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm transition-colors ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`w-3.5 h-3.5 border flex items-center justify-center shrink-0 ${
                          item.is_veg ? "border-emerald-600" : "border-red-600"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.is_veg ? "bg-emerald-600" : "bg-red-600"
                          }`}
                        ></span>
                      </span>
                      <span className="text-xs font-bold uppercase text-slate-400">
                        {item.category}
                      </span>
                    </div>

                    <h3 className="font-bold text-base lg:text-lg">
                      {item.name}
                    </h3>
                    <p className="font-extrabold text-orange-500 text-sm lg:text-base">
                      ₹{item.price}
                    </p>
                    {item.description && (
                      <p className="text-xs lg:text-sm text-slate-400 mt-0.5">
                        {item.description}
                      </p>
                    )}
                  </div>

                  {/* Actions: Stock Toggle + Edit + Delete */}
                  <div
                    className={`flex items-center gap-2 border-t sm:border-t-0 pt-3 sm:pt-0 ${
                      isDark ? "border-slate-800" : "border-slate-100"
                    }`}
                  >
                    <button
                      onClick={() => handleToggleStock(item)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        item.is_available
                          ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                          : isDark
                            ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                      }`}
                    >
                      {item.is_available ? "In Stock" : "Sold Out"}
                    </button>

                    <button
                      onClick={() => openEditModal(item)}
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        isDark
                          ? "bg-blue-500/15 hover:bg-blue-500/25 text-blue-300"
                          : "bg-blue-50 hover:bg-blue-100 text-blue-600"
                      }`}
                      title="Edit Dish"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => setDeletingItem(item)}
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        isDark
                          ? "bg-red-500/15 hover:bg-red-500/25 text-red-300"
                          : "bg-red-50 hover:bg-red-100 text-red-600"
                      }`}
                      title="Delete Dish"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* EDIT DISH MODAL */}
      {editingItem && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div
            className={`rounded-2xl max-w-md w-full p-6 shadow-2xl relative border transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-slate-700/80"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <button
              onClick={() => setEditingItem(null)}
              className={`absolute right-4 top-4 p-1.5 rounded-lg transition ${
                isDark
                  ? "text-slate-400 hover:bg-slate-800 hover:text-white"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-extrabold mb-4 flex items-center gap-2">
              <Pencil className="w-4 h-4 text-blue-500" /> Edit Dish
            </h3>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label
                  className={`block text-xs font-bold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Dish Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className={`rs-menu-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                    isDark
                      ? "bg-[#11192c]/80 border-slate-700 focus:border-blue-500"
                      : "border-slate-300 focus:border-blue-500"
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    className={`block text-xs font-bold mb-1 ${
                      isDark ? "text-slate-300" : "text-slate-700"
                    }`}
                  >
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className={`rs-menu-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      isDark
                        ? "bg-[#11192c]/80 border-slate-700 focus:border-blue-500"
                        : "border-slate-300 focus:border-blue-500"
                    }`}
                  />
                </div>

                <div>
                  <label
                    className={`block text-xs font-bold mb-1 ${
                      isDark ? "text-slate-300" : "text-slate-700"
                    }`}
                  >
                    Category
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className={`rs-menu-select w-full px-3 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 ${
                      isDark ? "border-slate-700" : "border-slate-300"
                    }`}
                  >
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  className={`block text-xs font-bold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Description
                </label>
                <input
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className={`rs-menu-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                    isDark
                      ? "bg-[#11192c]/80 border-slate-700 focus:border-blue-500"
                      : "border-slate-300 focus:border-blue-500"
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditIsVeg(true)}
                  className={`py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    editIsVeg
                      ? isDark
                        ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                        : "bg-emerald-50 border-emerald-600 text-emerald-700"
                      : isDark
                        ? "bg-[#11192c] border-slate-700 text-slate-300"
                        : "bg-white border-slate-200 text-slate-600"
                  }`}
                >
                  Pure Veg
                </button>

                <button
                  type="button"
                  onClick={() => setEditIsVeg(false)}
                  className={`py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    !editIsVeg
                      ? isDark
                        ? "bg-red-500/20 border-red-500 text-red-300"
                        : "bg-red-50 border-red-600 text-red-700"
                      : isDark
                        ? "bg-[#11192c] border-slate-700 text-slate-300"
                        : "bg-white border-slate-200 text-slate-600"
                  }`}
                >
                  Non-Veg
                </button>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className={`flex-1 py-2.5 rounded-xl border font-bold text-sm transition cursor-pointer ${
                    isDark
                      ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                      : "border-slate-300 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-xl text-sm flex items-center justify-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CUSTOM DELETE CONFIRMATION MODAL */}
      {deletingItem && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div
            className={`rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center border transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-slate-700/80"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div className="w-12 h-12 rounded-full bg-red-500/15 text-red-400 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold">Delete Dish?</h3>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 mb-5">
              Are you sure you want to remove{" "}
              <strong>{deletingItem.name}</strong> from the menu?
            </p>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                disabled={isDeleting}
                className={`flex-1 py-2.5 rounded-xl border font-bold text-sm transition cursor-pointer ${
                  isDark
                    ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                    : "border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteDish}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
