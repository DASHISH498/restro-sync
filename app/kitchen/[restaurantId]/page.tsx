"use client";

import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ChefHat,
  Volume2,
  VolumeX,
  PackageCheck,
  RefreshCw,
  LogOut,
  CheckCircle2,
  Clock,
  Utensils,
  X,
  Sun,
  Moon,
} from "lucide-react";

interface RestaurantInfo {
  id: string;
  name: string;
  city?: string | null;
  outlet_mode?: string | null;
  outlet_label?: string | null;
}

interface OrderItemRow {
  id: string;
  item_name: string;
  quantity: number;
  price: number;
  notes?: string | null;
}

interface KitchenOrder {
  id: string;
  table_number: number;
  status: "pending" | "preparing" | "ready" | "served" | "completed";
  customer_name?: string | null;
  invoice_number?: string | null;
  created_at: string;
  order_items: OrderItemRow[];
}

interface MenuStockItem {
  id: string;
  name: string;
  category: string;
  is_veg?: boolean | null;
  is_available: boolean;
}

type UiThemeMode = "dark" | "light";

const THEME_STORAGE_KEY = "restrosync_ui_theme";

function KitchenDisplayContent() {
  const params = useParams();
  const router = useRouter();
  const restaurantId = (params?.restaurantId || params?.id) as string;

  const [uiTheme, setUiTheme] = useState<UiThemeMode>("dark");
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Stock Modal
  const [showStockModal, setShowStockModal] = useState(false);
  const [stockItems, setStockItems] = useState<MenuStockItem[]>([]);
  const [loadingStock, setLoadingStock] = useState(false);

  const prevPendingIdsRef = useRef<Set<string>>(new Set());
  const isFirstLoadRef = useRef(true);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "light" || savedTheme === "dark") {
        setUiTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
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
        document.documentElement.setAttribute("data-theme", target);
      } catch {
        // Ignore storage write error
      }
      return target;
    });
  };

  const isDark = uiTheme === "dark";

  const isOwnerOrManager = React.useMemo(() => {
    if (typeof window === "undefined") return false;
    try {
      const raw = localStorage.getItem("restro_session");
      if (!raw) return false;
      const parsed = JSON.parse(raw) as { role?: string };
      return parsed.role === "owner";
    } catch {
      return false;
    }
  }, []);

  const playOrderChime = useCallback(() => {
    if (!soundEnabled || typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(
        587.33,
        ctx.currentTime + 0.25
      );

      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // Ignore audio autoplay restriction
    }
  }, [soundEnabled]);

  const fetchKitchenData = useCallback(
    async (isManual = false) => {
      if (!restaurantId) {
        setLoading(false);
        return;
      }

      if (isManual) setRefreshing(true);

      const [{ data: restData }, { data: ordersData }] = await Promise.all([
        supabase
          .from("restaurants")
          .select("id, name, city, outlet_mode, outlet_label")
          .eq("id", restaurantId)
          .single(),
        supabase
          .from("orders")
          .select(
            "id, table_number, status, customer_name, invoice_number, created_at, order_items(id, item_name, quantity, price, notes)"
          )
          .eq("restaurant_id", restaurantId)
          .in("status", ["pending", "preparing", "ready"])
          .order("created_at", { ascending: true }),
      ]);

      if (restData) {
        setRestaurant(restData as RestaurantInfo);
      }

      const activeList = (ordersData || []) as KitchenOrder[];
      const currentPendingIds = new Set(
        activeList.filter((o) => o.status === "pending").map((o) => o.id)
      );

      if (!isFirstLoadRef.current) {
        const hasNewPending = Array.from(currentPendingIds).some(
          (id) => !prevPendingIdsRef.current.has(id)
        );
        if (hasNewPending) {
          playOrderChime();
        }
      } else {
        isFirstLoadRef.current = false;
      }

      prevPendingIdsRef.current = currentPendingIds;
      setOrders(activeList);
      setLoading(false);
      if (isManual) setRefreshing(false);
    },
    [restaurantId, playOrderChime]
  );

  useEffect(() => {
    fetchKitchenData();

    if (!restaurantId) return;

    const channel = supabase
      .channel(`kds-orders-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          fetchKitchenData(false);
        }
      )
      .subscribe();

    const interval = setInterval(() => {
      fetchKitchenData(false);
    }, 5000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [restaurantId, fetchKitchenData]);

  const handleStatusChange = async (
    orderId: string,
    nextStatus: "preparing" | "ready"
  ) => {
    setUpdatingOrderId(orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );

    await supabase
      .from("orders")
      .update({ status: nextStatus })
      .eq("id", orderId);

    setUpdatingOrderId(null);
    fetchKitchenData(false);
  };

  const handleOpenStockModal = async () => {
    if (!restaurantId) return;
    setShowStockModal(true);
    setLoadingStock(true);

    const { data } = await supabase
      .from("menu_items")
      .select("id, name, category, is_veg, is_available")
      .eq("restaurant_id", restaurantId)
      .order("category", { ascending: true });

    if (data) {
      setStockItems(data as MenuStockItem[]);
    }
    setLoadingStock(false);
  };

  const handleToggleStock = async (item: MenuStockItem) => {
    const nextVal = !item.is_available;
    setStockItems((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, is_available: nextVal } : m))
    );

    await supabase
      .from("menu_items")
      .update({ is_available: nextVal })
      .eq("id", item.id);
  };

  const handleLogout = () => {
    localStorage.removeItem("restro_session");
    localStorage.removeItem("restro_staff_mode");
    sessionStorage.removeItem("restro_staff_mode");
    router.push("/");
  };

  const cleanLabel = restaurant?.outlet_label?.trim() || "";
  const kdsTitle =
    restaurant?.outlet_mode === "multiple" && cleanLabel
      ? `${restaurant.name} — ${cleanLabel}`
      : restaurant?.name || "Kitchen Display";

  if (loading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${
          isDark ? "bg-[#0d1322] text-slate-300" : "bg-slate-50 text-slate-500"
        }`}
      >
        <p className="text-sm lg:text-base font-semibold">
          Loading Kitchen Display...
        </p>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen w-full pb-14 text-sm lg:text-[15px] overflow-x-clip transition-colors ${
        isDark
          ? "bg-[#0d1322] text-slate-100"
          : "bg-slate-50 text-slate-900"
      }`}
    >
      {/* Full-Width Sticky Header */}
      <header
        className={`w-full border-b sticky top-0 z-30 backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#121a2e]/95 border-slate-800/90"
            : "bg-white/95 border-slate-200"
        }`}
      >
        <div className="w-full px-3 sm:px-6 min-h-16 lg:min-h-[68px] py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2.5 rounded-2xl shrink-0 border ${
                isDark
                  ? "bg-emerald-950/80 border-emerald-700/50 text-emerald-400"
                  : "bg-emerald-50 border-emerald-200 text-emerald-700"
              }`}
            >
              <ChefHat className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg lg:text-xl font-extrabold truncate">
                {kdsTitle} — Kitchen (KDS)
              </h1>
              <p
                className={`text-xs lg:text-[13px] font-semibold ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Live Active Orders:{" "}
                <span className="font-extrabold">
                  {orders.length}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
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

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border flex items-center gap-1.5 transition cursor-pointer ${
                soundEnabled
                  ? isDark
                    ? "bg-emerald-950/70 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900/70"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                  : isDark
                    ? "bg-[#11192c] text-slate-400 border-slate-700 hover:bg-slate-800"
                    : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-emerald-500" />
                  <span>Sound ON</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-slate-400" />
                  <span>Sound OFF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenStockModal}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border flex items-center gap-1.5 transition cursor-pointer ${
                isDark
                  ? "bg-[#162038] hover:bg-[#1e2b4b] text-slate-200 border-slate-700/80"
                  : "bg-white hover:bg-slate-50 text-slate-800 border-slate-200 shadow-2xs"
              }`}
            >
              <PackageCheck className="w-4 h-4 text-emerald-500" />
              <span>Stock Status</span>
            </button>

            <button
              type="button"
              onClick={() => fetchKitchenData(true)}
              className={`p-2 rounded-xl border transition cursor-pointer ${
                isDark
                  ? "bg-[#162038] hover:bg-[#1e2b4b] text-slate-300 border-slate-700/80"
                  : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-2xs"
              }`}
              title="Refresh Orders"
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>
      </header>

      <main className="w-full px-3 sm:px-6 pt-8 sm:pt-10">
        {orders.length === 0 ? (
          <div
            className={`max-w-md mx-auto mt-8 border rounded-3xl p-10 text-center space-y-2.5 shadow-xl ${
              isDark
                ? "bg-[#162038]/90 border-slate-800/90"
                : "bg-white border-slate-200"
            }`}
          >
            <ChefHat className="w-10 h-10 text-slate-400 mx-auto mb-2" />
            <h2 className="text-lg lg:text-xl font-extrabold">
              No Pending Orders Right Now
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              As soon as a table places an order, a chime will sound and the KOT
              card will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {orders.map((ord) => {
              const isPreparing = ord.status === "preparing";
              const isReady = ord.status === "ready";

              return (
                <div
                  key={ord.id}
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-lg transition-colors ${
                    isDark ? "bg-[#162038]/95" : "bg-white"
                  } ${
                    isReady
                      ? "border-emerald-500/70"
                      : isPreparing
                      ? "border-blue-500/70"
                      : "border-amber-500/60"
                  }`}
                >
                  <div className="space-y-3">
                    <div
                      className={`flex items-center justify-between gap-2 pb-2.5 border-b ${
                        isDark ? "border-slate-800" : "border-slate-100"
                      }`}
                    >
                      <div>
                        <span className="text-base lg:text-lg font-extrabold">
                          Table {ord.table_number}
                        </span>
                        {ord.customer_name && (
                          <p className="text-xs text-slate-400 font-semibold">
                            {ord.customer_name}
                          </p>
                        )}
                      </div>

                      <span
                        className={`text-xs font-extrabold uppercase px-2.5 py-1 rounded-full flex items-center gap-1 ${
                          isReady
                            ? "bg-emerald-100 text-emerald-700"
                            : isPreparing
                            ? "bg-blue-100 text-blue-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {isReady ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                          </>
                        ) : isPreparing ? (
                          <>
                            <Utensils className="w-3.5 h-3.5" /> Cooking
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" /> Pending
                          </>
                        )}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {(ord.order_items || []).map((item) => (
                        <div
                          key={item.id}
                          className={`border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm ${
                            isDark
                              ? "bg-[#11192c] border-slate-800/90"
                              : "bg-slate-50 border-slate-200/80"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold">
                              {item.quantity}× {item.item_name}
                            </span>
                          </div>
                          {item.notes && (
                            <p
                              className={`text-xs font-semibold mt-1 ${
                                isDark ? "text-amber-300" : "text-amber-700"
                              }`}
                            >
                              Note: {item.notes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2">
                    {ord.status === "pending" && (
                      <button
                        type="button"
                        disabled={updatingOrderId === ord.id}
                        onClick={() => handleStatusChange(ord.id, "preparing")}
                        className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-extrabold py-2.5 rounded-xl text-xs sm:text-sm transition cursor-pointer"
                      >
                        Start Cooking
                      </button>
                    )}

                    {ord.status === "preparing" && (
                      <button
                        type="button"
                        disabled={updatingOrderId === ord.id}
                        onClick={() => handleStatusChange(ord.id, "ready")}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold py-2.5 rounded-xl text-xs sm:text-sm transition cursor-pointer"
                      >
                        Mark Order Ready ✓
                      </button>
                    )}

                    {ord.status === "ready" && (
                      <div
                        className={`w-full border font-extrabold py-2.5 rounded-xl text-xs sm:text-sm text-center ${
                          isDark
                            ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                            : "bg-emerald-50 border-emerald-200 text-emerald-700"
                        }`}
                      >
                        Ready for Pickup
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {showStockModal && (
        <div
          onClick={() => setShowStockModal(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`border rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-slate-700/80"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 border-b shrink-0 ${
                isDark ? "border-slate-800" : "border-slate-200"
              }`}
            >
              <div>
                <h3 className="text-base sm:text-lg font-extrabold">
                  Quick Dish Stock Toggle
                </h3>
                <p className="text-xs text-slate-400">
                  Mark dishes as Sold Out when they run out
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStockModal(false)}
                className={`p-2 rounded-full transition ${
                  isDark
                    ? "hover:bg-slate-800 text-slate-400 hover:text-white"
                    : "hover:bg-slate-100 text-slate-500"
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              className={`flex-1 overflow-y-auto py-3 divide-y ${
                isDark ? "divide-slate-800" : "divide-slate-100"
              }`}
            >
              {loadingStock ? (
                <p className="text-xs sm:text-sm text-slate-400 text-center py-8">
                  Loading menu items...
                </p>
              ) : stockItems.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-400 text-center py-8">
                  No menu items added yet.
                </p>
              ) : (
                stockItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold">{item.name}</p>
                      <p className="text-xs text-slate-400">{item.category}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleStock(item)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        item.is_available
                          ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                          : "bg-red-100 text-red-700 hover:bg-red-200"
                      }`}
                    >
                      {item.is_available ? "In Stock ✓" : "Sold Out ✕"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function KitchenDisplayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0d1322] text-slate-300 flex items-center justify-center">
          <p className="text-sm lg:text-base font-semibold">
            Loading Kitchen Display...
          </p>
        </div>
      }
    >
      <KitchenDisplayContent />
    </Suspense>
  );
}