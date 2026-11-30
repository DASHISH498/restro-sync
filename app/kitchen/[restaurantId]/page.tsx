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
} from "lucide-react";

export const dynamic = "force-dynamic";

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

function KitchenDisplayContent() {
  const params = useParams();
  const router = useRouter();
  const restaurantId = params?.restaurantId as string;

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
      <div className="min-h-screen bg-[#070b14] text-slate-300 flex items-center justify-center">
        <p className="text-sm font-semibold">Loading Kitchen Display...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-14">
      <header className="bg-[#0d1322] border-b border-slate-800/90 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-emerald-950/80 border border-emerald-700/50 text-emerald-400 p-2.5 rounded-2xl shrink-0">
              <ChefHat className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
                {kdsTitle} — Kitchen (KDS)
              </h1>
              <p className="text-xs text-slate-400 font-semibold">
                Live Active Orders:{" "}
                <span className="text-white font-extrabold">
                  {orders.length}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition ${
                soundEnabled
                  ? "bg-emerald-950/70 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900/70"
                  : "bg-slate-900 text-slate-400 border-slate-700 hover:bg-slate-800"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                  <span>Sound ON</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-slate-500" />
                  <span>Sound OFF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenStockModal}
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-[#12192b] hover:bg-[#19233b] text-slate-200 border border-slate-700/80 flex items-center gap-1.5 transition"
            >
              <PackageCheck className="w-4 h-4 text-emerald-400" />
              <span>Stock Status</span>
            </button>

            <button
              type="button"
              onClick={() => fetchKitchenData(true)}
              className="p-2 rounded-xl bg-[#12192b] hover:bg-[#19233b] text-slate-300 border border-slate-700/80 transition"
              title="Refresh Orders"
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>

            {isOwnerOrManager && (
              <Link
                href="/dashboard"
                className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-1.5 transition"
              >
                <span>Dashboard</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-red-950/60 hover:bg-red-900/70 text-red-300 border border-red-800/60 flex items-center gap-1.5 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
        {orders.length === 0 ? (
          <div className="max-w-md mx-auto mt-10 bg-[#0d1424] border border-slate-800/80 rounded-3xl p-10 text-center space-y-2.5 shadow-xl">
            <ChefHat className="w-10 h-10 text-slate-500 mx-auto mb-2" />
            <h2 className="text-lg font-extrabold text-white">
              No Pending Orders Right Now
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              As soon as a table places an order, a chime will sound and the KOT
              card will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {orders.map((ord) => {
              const isPreparing = ord.status === "preparing";
              const isReady = ord.status === "ready";

              return (
                <div
                  key={ord.id}
                  className={`bg-[#0e1526] rounded-2xl border p-4 flex flex-col justify-between gap-4 shadow-lg ${
                    isReady
                      ? "border-emerald-600/70"
                      : isPreparing
                      ? "border-blue-600/70"
                      : "border-amber-500/60"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                      <div>
                        <span className="text-sm font-extrabold text-white">
                          Table {ord.table_number}
                        </span>
                        {ord.customer_name && (
                          <p className="text-[11px] text-slate-400 font-semibold">
                            {ord.customer_name}
                          </p>
                        )}
                      </div>

                      <span
                        className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full flex items-center gap-1 ${
                          isReady
                            ? "bg-emerald-950 text-emerald-300 border border-emerald-700/60"
                            : isPreparing
                            ? "bg-blue-950 text-blue-300 border border-blue-700/60"
                            : "bg-amber-950 text-amber-300 border border-amber-700/60"
                        }`}
                      >
                        {isReady ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" /> Ready
                          </>
                        ) : isPreparing ? (
                          <>
                            <Utensils className="w-3 h-3" /> Cooking
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3" /> Pending
                          </>
                        )}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {(ord.order_items || []).map((item) => (
                        <div
                          key={item.id}
                          className="bg-[#131c33] border border-slate-800/80 rounded-xl px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-white">
                              {item.quantity}× {item.item_name}
                            </span>
                          </div>
                          {item.notes && (
                            <p className="text-[11px] text-amber-300 font-semibold mt-1">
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
                        className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-extrabold py-2.5 rounded-xl text-xs transition"
                      >
                        Start Cooking
                      </button>
                    )}

                    {ord.status === "preparing" && (
                      <button
                        type="button"
                        disabled={updatingOrderId === ord.id}
                        onClick={() => handleStatusChange(ord.id, "ready")}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold py-2.5 rounded-xl text-xs transition"
                      >
                        Mark Order Ready ✓
                      </button>
                    )}

                    {ord.status === "ready" && (
                      <div className="w-full bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 font-extrabold py-2.5 rounded-xl text-xs text-center">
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
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#0d1424] border border-slate-800 rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Quick Dish Stock Toggle
                </h3>
                <p className="text-xs text-slate-400">
                  Mark dishes as Sold Out when they run out
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStockModal(false)}
                className="p-2 rounded-full hover:bg-slate-800 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 divide-y divide-slate-800/80">
              {loadingStock ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  Loading menu items...
                </p>
              ) : stockItems.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  No menu items added yet.
                </p>
              ) : (
                stockItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-white">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {item.category}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleStock(item)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                        item.is_available
                          ? "bg-emerald-950 text-emerald-300 border border-emerald-700/60"
                          : "bg-red-950 text-red-300 border border-red-700/60"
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
        <div className="min-h-screen bg-[#070b14] text-slate-300 flex items-center justify-center">
          <p className="text-sm font-semibold">Loading Kitchen Display...</p>
        </div>
      }
    >
      <KitchenDisplayContent />
    </Suspense>
  );
}