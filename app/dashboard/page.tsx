"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  isRoleSessionActive,
  releaseRoleSessionIfOwner,
  clearLocalSessionToken,
  stayLoggedInHere,
  claimSingleRoleSession,
  getLocalSessionToken,
} from "@/lib/roleSessionGuard";
import {
  getMultiOutletCapabilities,
  getMaxOutletsForPlan,
  getCalendarExpiryDate,
  isTrialExpiredRecord,
  TRIAL_DURATION_DAYS,
} from "@/lib/planFeatures";
import SessionReplacedDialog from "@/components/SessionReplacedDialog";
import {
  UtensilsCrossed,
  LogOut,
  IndianRupee,
  ChefHat,
  QrCode,
  BookOpen,
  CheckCircle2,
  Clock,
  Users,
  BellRing,
  Receipt,
  Sparkles,
  ShieldCheck,
  PlusCircle,
  PackageCheck,
  X,
  Utensils,
  ArrowUpRight,
  Banknote,
  Smartphone,
  Calendar,
  Crown,
  MessageCircle,
  AlertTriangle,
  Search,
  User,
  Phone,
  KeyRound,
  Building2,
  Plus,
  Lock,
  Trash2,
  Eye,
  EyeOff,
  MapPin,
  Store,
  Filter,
  RotateCcw,
  Settings,
  Percent,
  ChevronDown,
  ChevronUp,
  Pencil,
  CreditCard,
  Split,
  Sun,
  Moon,
  Menu,
  LayoutDashboard,
} from "lucide-react";

interface SessionData {
  restaurantId: string;
  restaurantName: string;
  brandName?: string;
  outletLabel?: string | null;
  outletMode?: "single" | "multiple";
  ownerPhone?: string | null;
  city: string;
  totalTables: number;
  role: "owner" | "staff";
}

interface OutletMeta {
  id: string;
  name: string;
  city: string;
  total_tables?: number;
  outlet_mode?: string | null;
  outlet_label?: string | null;
  owner_pin?: string | null;
  staff_pin?: string | null;
}

interface SubscriptionInfo {
  status: string;
  planType: string;
  selectedPlan: string;
  daysLeft: number;
  isExpired: boolean;
}

interface GstConfig {
  gstEnabled: boolean;
  gstRate: number;
  cgstRate: number;
  sgstRate: number;
  gstin: string;
}

interface OrderItemRecord {
  id: string;
  order_id?: string;
  item_name: string;
  quantity: number;
  price: number;
  notes?: string | null;
}

interface OrderRecord {
  id: string;
  restaurant_id?: string;
  table_number: number;
  status: "pending" | "preparing" | "ready" | "served" | "completed";
  total_amount: number;
  payment_method: string;
  payment_status?: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  invoice_number?: string | null;
  razorpay_payment_id?: string | null;
  created_at: string;
  order_items: OrderItemRecord[];
}

interface ArchivedOutletRecord {
  outlet: OutletMeta;
  deletedAt: string;
  orders: OrderRecord[];
}

interface MenuStockItem {
  id: string;
  name: string;
  category: string;
  is_veg: boolean;
  is_available: boolean;
}

interface MergedBillItem {
  key: string;
  item_name: string;
  price: number;
  quantity: number;
  notes: string[];
  rowIds: string[];
}

interface UpgradePlanOption {
  id: string;
  name: string;
  price: string;
  amount: number;
  maxOutlets: number | null;
  tag: string;
}

type SettleMethod = "cash" | "upi" | "card" | "split";
type UiThemeMode = "dark" | "light";

const ADMIN_WHATSAPP = "919079083101";
const MALIK_VAULT_UNLOCKED_KEY = "restro_malik_vault_unlocked";
const THEME_STORAGE_KEY = "restrosync_ui_theme";

const SINGLE_UPGRADE_PLANS: UpgradePlanOption[] = [
  {
    id: "1_month",
    name: "1 Month Plan",
    price: "₹599",
    amount: 599,
    maxOutlets: 1,
    tag: "Calendar Month",
  },
  {
    id: "3_months",
    name: "3 Months Plan",
    price: "₹1,699",
    amount: 1699,
    maxOutlets: 1,
    tag: "3 Calendar Months",
  },
  {
    id: "6_months",
    name: "6 Months Plan",
    price: "₹3,299",
    amount: 3299,
    maxOutlets: 1,
    tag: "6 Calendar Months",
  },
  {
    id: "yearly",
    name: "Yearly Plan (12 Months)",
    price: "₹5,499",
    amount: 5499,
    maxOutlets: 1,
    tag: "1 Calendar Year",
  },
  {
    id: "lifetime",
    name: "Lifetime License",
    price: "₹19,999",
    amount: 19999,
    maxOutlets: 1,
    tag: "One-Time Pay",
  },
];

const MULTI_UPGRADE_PLANS: UpgradePlanOption[] = [
  {
    id: "multi_1_month",
    name: "1 Month Plan",
    price: "₹1,115",
    amount: 1115,
    maxOutlets: 2,
    tag: "Up to 2 Outlets • 1 Mo",
  },
  {
    id: "multi_3_months",
    name: "3 Months Plan",
    price: "₹11,159",
    amount: 11159,
    maxOutlets: 5,
    tag: "Up to 5 Outlets • 3 Mo",
  },
  {
    id: "multi_6_months",
    name: "6 Months Plan",
    price: "₹18,599",
    amount: 18599,
    maxOutlets: 8,
    tag: "Up to 8 Outlets • 6 Mo",
  },
  {
    id: "multi_yearly",
    name: "Yearly Plan (12 Months)",
    price: "₹27,899",
    amount: 27899,
    maxOutlets: 15,
    tag: "Up to 15 Outlets • 1 Yr",
  },
  {
    id: "multi_lifetime",
    name: "Lifetime License",
    price: "₹37,199",
    amount: 37199,
    maxOutlets: null,
    tag: "Unlimited Outlets",
  },
];

function formatOutletTitle(outlet: {
  name: string;
  city?: string;
  outlet_mode?: string | null;
  outlet_label?: string | null;
}): string {
  const label = outlet.outlet_label?.trim();
  if (outlet.outlet_mode === "multiple" && label) {
    return `${outlet.name} — ${label}`;
  }
  return outlet.city ? `${outlet.name} (${outlet.city})` : outlet.name;
}

function getArchivedOutletsStorageKey(
  ownerPhone?: string | null,
  fallbackId?: string,
): string {
  const cleanPhone = (ownerPhone || "").replace(/\D/g, "");
  return `restro_deleted_outlets_${cleanPhone || fallbackId || "default"}`;
}

function getGstStorageKey(restaurantId: string): string {
  return `restro_gst_config_${restaurantId}`;
}

function getItemsSubtotalForOrders(list: OrderRecord[]): number {
  return list.reduce((sum, ord) => {
    const itemsSum = (ord.order_items || []).reduce(
      (iSum, item) => iSum + Number(item.price) * Number(item.quantity),
      0,
    );
    if (itemsSum > 0) {
      return sum + Math.round(itemsSum * 100) / 100;
    }
    return sum + Number(ord.total_amount || 0);
  }, 0);
}

function computeBillTaxBreakdown(
  itemsSubtotal: number,
  cfg: GstConfig,
  preTaxedTotal?: number,
) {
  const cleanSubtotal =
    Math.round(Math.max(0, Number(itemsSubtotal) || 0) * 100) / 100;
  const savedTotal = Number(preTaxedTotal ?? cleanSubtotal);

  const effectiveGstRate =
    Number(cfg.gstRate) > 0
      ? Number(cfg.gstRate)
      : Number(cfg.cgstRate || 0) + Number(cfg.sgstRate || 0);
  const fallbackTotalRate = effectiveGstRate > 0 ? effectiveGstRate : 5;
  const halfRate = fallbackTotalRate / 2;
  const cgstRate =
    Number(cfg.cgstRate) > 0 || Number(cfg.sgstRate) > 0
      ? Number(cfg.cgstRate || 0)
      : halfRate;
  const sgstRate =
    Number(cfg.cgstRate) > 0 || Number(cfg.sgstRate) > 0
      ? Number(cfg.sgstRate || 0)
      : halfRate;

  const isEqualSplit = Math.abs(cgstRate - sgstRate) < 0.001;

  if (savedTotal > cleanSubtotal + 0.01) {
    const totalGstAmount = Math.round((savedTotal - cleanSubtotal) * 100) / 100;
    const rateSum = cgstRate + sgstRate;

    const cgstAmount = isEqualSplit
      ? Math.round((totalGstAmount / 2) * 100) / 100
      : rateSum > 0
        ? Math.round(((totalGstAmount * cgstRate) / rateSum) * 100) / 100
        : Math.round((totalGstAmount / 2) * 100) / 100;

    const sgstAmount = isEqualSplit
      ? cgstAmount
      : Math.round((totalGstAmount - cgstAmount) * 100) / 100;

    const grandTotal = Math.round(savedTotal * 100) / 100;
    const roundOffAmount =
      Math.round(
        (grandTotal - (cleanSubtotal + cgstAmount + sgstAmount)) * 100,
      ) / 100;

    return {
      subtotal: cleanSubtotal,
      cgstRate,
      sgstRate,
      cgstAmount,
      sgstAmount,
      totalGstAmount,
      roundOffAmount,
      grandTotal,
      hasAppliedTax: true,
    };
  }

  if (!cfg.gstEnabled) {
    return {
      subtotal: cleanSubtotal,
      cgstRate,
      sgstRate,
      cgstAmount: 0,
      sgstAmount: 0,
      totalGstAmount: 0,
      roundOffAmount: 0,
      grandTotal: cleanSubtotal,
      hasAppliedTax: false,
    };
  }

  const rawCgst = (cleanSubtotal * cgstRate) / 100;
  const rawSgst = (cleanSubtotal * sgstRate) / 100;
  const cgstAmount = Math.round(rawCgst * 100) / 100;
  const sgstAmount = isEqualSplit
    ? cgstAmount
    : Math.round(rawSgst * 100) / 100;
  const totalGstAmount = Math.round((cgstAmount + sgstAmount) * 100) / 100;
  const rawGrandTotal = cleanSubtotal + rawCgst + rawSgst;
  const grandTotal = Math.round(rawGrandTotal * 100) / 100;
  const roundOffAmount =
    Math.round((grandTotal - (cleanSubtotal + cgstAmount + sgstAmount)) * 100) /
    100;

  return {
    subtotal: cleanSubtotal,
    cgstRate,
    sgstRate,
    cgstAmount,
    sgstAmount,
    totalGstAmount,
    roundOffAmount,
    grandTotal,
    hasAppliedTax: totalGstAmount > 0,
  };
}

function isOnlineMethod(method?: string): boolean {
  const m = (method || "").toLowerCase();
  return (
    m.includes("upi") ||
    m.includes("card") ||
    m.includes("online") ||
    m.includes("split")
  );
}

export default function DashboardPage() {
  const router = useRouter();

  const [uiTheme, setUiTheme] = useState<UiThemeMode>("dark");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [session, setSession] = useState<SessionData | null>(null);
  const [actualTablesCount, setActualTablesCount] = useState<number>(5);
  const [subInfo, setSubInfo] = useState<SubscriptionInfo>({
    status: "free_trial",
    planType: "1_month",
    selectedPlan: "7-Day Trial",
    daysLeft: TRIAL_DURATION_DAYS,
    isExpired: false,
  });

  // GST / CGST Settings State
  const [gstConfig, setGstConfig] = useState<GstConfig>({
    gstEnabled: false,
    gstRate: 5,
    cgstRate: 2.5,
    sgstRate: 2.5,
    gstin: "",
  });
  const [showGstSettingsModal, setShowGstSettingsModal] = useState(false);
  const [gstTargetScope, setGstTargetScope] = useState<"current" | "all">(
    "current",
  );
  const [draftGstEnabled, setDraftGstEnabled] = useState(false);
  const [draftGstRate, setDraftGstRate] = useState<string>("5");
  const [draftCgstRate, setDraftCgstRate] = useState<string>("2.5");
  const [draftSgstRate, setDraftSgstRate] = useState<string>("2.5");
  const [draftGstin, setDraftGstin] = useState<string>("");
  const [savingGst, setSavingGst] = useState(false);
  const [gstSaveMsg, setGstSaveMsg] = useState<string | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ownerOutlets, setOwnerOutlets] = useState<OutletMeta[]>([]);
  const [allOutletOrders, setAllOutletOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Malik (Super Owner) Mode
  const [isMalikMode, setIsMalikMode] = useState(false);
  const [showOutletPins, setShowOutletPins] = useState(false);
  const [malikReportFilter, setMalikReportFilter] = useState<
    "today" | "7days" | "all" | "custom"
  >("today");
  const [malikFromDate, setMalikFromDate] = useState<string>("");
  const [malikToDate, setMalikToDate] = useState<string>("");
  const [selectedOutletDropdown, setSelectedOutletDropdown] =
    useState<string>("all");
  const [malikBillSearch, setMalikBillSearch] = useState<string>("");

  // Deleted Outlets Archive State
  const [archivedOutlets, setArchivedOutlets] = useState<
    ArchivedOutletRecord[]
  >([]);
  const [showDeletedOutletsModal, setShowDeletedOutletsModal] = useState(false);
  const [selectedArchivedOutletId, setSelectedArchivedOutletId] = useState<
    string | null
  >(null);
  const [restoringOutletId, setRestoringOutletId] = useState<string | null>(
    null,
  );

  // Add Linked Outlet Modal (Malik-only)
  const [showAddOutletModal, setShowAddOutletModal] = useState(false);
  const [newOutletLabel, setNewOutletLabel] = useState("");
  const [newOutletCity, setNewOutletCity] = useState("");
  const [newOutletTables, setNewOutletTables] = useState<number>(10);
  const [newOutletOwnerPin, setNewOutletOwnerPin] = useState("");
  const [newOutletStaffPin, setNewOutletStaffPin] = useState("");
  const [addingOutlet, setAddingOutlet] = useState(false);
  const [addOutletError, setAddOutletError] = useState("");

  // Remove Linked Outlet Modal (Malik-only)
  const [outletToRemove, setOutletToRemove] = useState<OutletMeta | null>(null);
  const [removingOutletId, setRemovingOutletId] = useState<string | null>(null);
  const [removeOutletError, setRemoveOutletError] = useState("");

  // Table Action Modal + Item Edit + Split Payment State
  const [selectedTableModal, setSelectedTableModal] = useState<number | null>(
    null,
  );
  const [settling, setSettling] = useState(false);
  const [editingItemKey, setEditingItemKey] = useState<string | null>(null);
  const [editQty, setEditQty] = useState<string>("1");
  const [editPrice, setEditPrice] = useState<string>("0");
  const [editNote, setEditNote] = useState<string>("");
  const [savingItemEdit, setSavingItemEdit] = useState(false);
  const [itemEditError, setItemEditError] = useState<string | null>(null);

  const [showSplitPanel, setShowSplitPanel] = useState(false);
  const [splitOnlineAmount, setSplitOnlineAmount] = useState<string>("0");
  const [splitCashAmount, setSplitCashAmount] = useState<string>("0");
  const [splitOnlineChannel, setSplitOnlineChannel] = useState<"upi" | "card">(
    "upi",
  );
  const [splitError, setSplitError] = useState<string | null>(null);

  // Quick Stock Toggle Modal
  const [showStockModal, setShowStockModal] = useState(false);
  const [stockItems, setStockItems] = useState<MenuStockItem[]>([]);
  const [loadingStock, setLoadingStock] = useState(false);

  // Branch Bills & Sales Modal
  const [todayIso, setTodayIso] = useState<string>("");
  const [showSalesModal, setShowSalesModal] = useState(false);
  const [expandedSalesOrderId, setExpandedSalesOrderId] = useState<
    string | null
  >(null);
  const [salesFilter, setSalesFilter] = useState<
    "today" | "7days" | "all" | "custom"
  >("today");
  const [customFromDate, setCustomFromDate] = useState<string>("");
  const [customToDate, setCustomToDate] = useState<string>("");
  const [billSearchQuery, setBillSearchQuery] = useState<string>("");

  // Plan Upgrade Modal & Razorpay State
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeModeTab, setUpgradeModeTab] = useState<"single" | "multiple">(
    "single",
  );
  const [upgradingPlanId, setUpgradingPlanId] = useState<string | null>(null);
  const [upgradeSuccessBanner, setUpgradeSuccessBanner] = useState<
    string | null
  >(null);
  const [upgradeErrorMsg, setUpgradeErrorMsg] = useState<string | null>(null);

  // Payment Setup Modal
  const [showPaymentSettingsModal, setShowPaymentSettingsModal] =
    useState(false);
  const [ownerUpiId, setOwnerUpiId] = useState("");
  const [ownerBankName, setOwnerBankName] = useState("");
  const [ownerRzpKeyId, setOwnerRzpKeyId] = useState("");
  const [ownerRzpKeySecret, setOwnerRzpKeySecret] = useState("");
  const [savingPaymentSettings, setSavingPaymentSettings] = useState(false);
  const [paymentSettingsMsg, setPaymentSettingsMsg] = useState<string | null>(
    null,
  );
  const [isPaymentConfigured, setIsPaymentConfigured] = useState<boolean>(true);
  const [savedPaymentInfo, setSavedPaymentInfo] = useState({
    upiId: "",
    bankName: "",
    rzpKeyId: "",
    rzpKeySecret: "",
  });

  // Session Replaced Dialog
  const [sessionReplaced, setSessionReplaced] = useState(false);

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

  const multiCaps = getMultiOutletCapabilities(
    subInfo.planType,
    subInfo.selectedPlan,
    session?.outletMode,
  );

  const isLifetimePlan =
    (subInfo.planType || "").toLowerCase().includes("lifetime") ||
    (subInfo.selectedPlan || "").toLowerCase().includes("lifetime") ||
    (subInfo.status || "").toLowerCase() === "lifetime" ||
    subInfo.selectedPlan.includes("37,199") ||
    subInfo.selectedPlan.includes("19,999");

  const openUpgradeForMultiFeature = (reason: string) => {
    if (isLifetimePlan) return;
    setMobileNavOpen(false);
    setUpgradeErrorMsg(reason);
    setUpgradeModeTab("multiple");
    setShowUpgradeModal(true);
  };

  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    setTodayIso(today);
    setCustomFromDate(today);
    setCustomToDate(today);
    setMalikFromDate(today);
    setMalikToDate(today);

    const raw = localStorage.getItem("restro_session");
    if (!raw) {
      router.push("/");
      return;
    }

    try {
      const parsed: SessionData = JSON.parse(raw);

      if (parsed.role === "staff") {
        router.replace(`/kitchen/${parsed.restaurantId}`);
        return;
      }

      const malikUnlocked =
        localStorage.getItem(MALIK_VAULT_UNLOCKED_KEY) === "1";

      setSession(parsed);
      setIsMalikMode(malikUnlocked);
      setNewOutletCity(parsed.city || "");
      setUpgradeModeTab(
        parsed.outletMode === "multiple" || malikUnlocked
          ? "multiple"
          : "single",
      );
      if (parsed.totalTables) {
        setActualTablesCount(parsed.totalTables);
      }

      try {
        const rawGst = localStorage.getItem(
          getGstStorageKey(parsed.restaurantId),
        );
        if (rawGst) {
          const parsedGst = JSON.parse(rawGst) as Partial<GstConfig>;
          setGstConfig((prev) => ({
            gstEnabled: Boolean(parsedGst.gstEnabled),
            gstRate: Number(parsedGst.gstRate ?? prev.gstRate),
            cgstRate: Number(parsedGst.cgstRate ?? prev.cgstRate),
            sgstRate: Number(parsedGst.sgstRate ?? prev.sgstRate),
            gstin: parsedGst.gstin || "",
          }));
        }
      } catch {
        // Ignore storage error
      }

      const archiveKey = getArchivedOutletsStorageKey(
        parsed.ownerPhone,
        parsed.restaurantId,
      );
      const rawArchive = localStorage.getItem(archiveKey);
      if (rawArchive) {
        const parsedArchive = JSON.parse(rawArchive);
        if (Array.isArray(parsedArchive)) {
          setArchivedOutlets(parsedArchive);
        }
      }
    } catch {
      router.push("/");
    }
  }, [router]);

  useEffect(() => {
    const anyModalOpen =
      showSalesModal ||
      showUpgradeModal ||
      showAddOutletModal ||
      outletToRemove !== null ||
      showDeletedOutletsModal ||
      showPaymentSettingsModal ||
      showGstSettingsModal ||
      showStockModal ||
      selectedTableModal !== null ||
      sessionReplaced;

    if (anyModalOpen) {
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    };
  }, [
    showSalesModal,
    showUpgradeModal,
    showAddOutletModal,
    outletToRemove,
    showDeletedOutletsModal,
    showPaymentSettingsModal,
    showGstSettingsModal,
    showStockModal,
    selectedTableModal,
    sessionReplaced,
  ]);

  useEffect(() => {
    if (!session?.restaurantId || session.role !== "owner") return;

    let cancelled = false;
    const mountedAt = Date.now();
    const STARTUP_GRACE_MS = 3500;

    const enforceSingleOwner = async () => {
      if (cancelled) return;
      if (Date.now() - mountedAt < STARTUP_GRACE_MS) return;

      const localToken = getLocalSessionToken(session.restaurantId, "owner");
      if (!localToken) {
        await claimSingleRoleSession(session.restaurantId, "owner");
        return;
      }

      const stillActive = await isRoleSessionActive(
        session.restaurantId,
        "owner",
      );
      if (!stillActive && !cancelled) {
        setSessionReplaced(true);
      }
    };

    const sessionChannel = supabase
      .channel(`owner-single-session-${session.restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "active_role_sessions",
          filter: `restaurant_id=eq.${session.restaurantId}`,
        },
        (payload) => {
          const row = payload.new as { role?: string } | null;
          if (row?.role === "owner") {
            enforceSingleOwner();
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "active_role_sessions",
          filter: `restaurant_id=eq.${session.restaurantId}`,
        },
        (payload) => {
          const row = payload.new as { role?: string } | null;
          if (row?.role === "owner") {
            enforceSingleOwner();
          }
        },
      )
      .subscribe();

    const initialTimer = setTimeout(enforceSingleOwner, STARTUP_GRACE_MS);
    const pollTimer = setInterval(enforceSingleOwner, 7000);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(pollTimer);
      supabase.removeChannel(sessionChannel);
    };
  }, [session?.restaurantId, session?.role]);

  const fetchDashboardData = useCallback(async () => {
    if (!session?.restaurantId) return;

    const [{ data: restData }, { data: ordersData }] = await Promise.all([
      supabase
        .from("restaurants")
        .select(
          "id, name, city, total_tables, owner_phone, outlet_mode, outlet_label, owner_pin, staff_pin, subscription_status, plan_type, selected_plan, trial_ends_at, razorpay_key_id, razorpay_key_secret, upi_id, bank_account_name, gst_enabled, gst_rate, cgst_rate, sgst_rate, gstin",
        )
        .eq("id", session.restaurantId)
        .single(),
      supabase
        .from("orders")
        .select(
          "id, restaurant_id, table_number, status, total_amount, payment_method, payment_status, customer_name, customer_phone, invoice_number, razorpay_payment_id, created_at, order_items(id, item_name, quantity, price, notes)",
        )
        .eq("restaurant_id", session.restaurantId)
        .order("created_at", { ascending: false }),
    ]);

    let resolvedOwnerPhone = session.ownerPhone || "";

    if (restData) {
      if (restData.total_tables) {
        setActualTablesCount(Number(restData.total_tables));
      }
      if (restData.owner_phone) {
        resolvedOwnerPhone = String(restData.owner_phone);
      }
      if (restData.outlet_mode === "multiple") {
        setUpgradeModeTab("multiple");
      }

      if (typeof restData.gst_enabled === "boolean") {
        const nextGst: GstConfig = {
          gstEnabled: restData.gst_enabled,
          gstRate: Number(restData.gst_rate ?? 5),
          cgstRate: Number(restData.cgst_rate ?? 2.5),
          sgstRate: Number(restData.sgst_rate ?? 2.5),
          gstin: restData.gstin || "",
        };
        setGstConfig(nextGst);
        try {
          localStorage.setItem(
            getGstStorageKey(session.restaurantId),
            JSON.stringify(nextGst),
          );
        } catch {
          // Ignore storage error
        }
      }

      const upi = restData.upi_id || "";
      const bank = restData.bank_account_name || "";
      const keyId = restData.razorpay_key_id || "";
      const keySecret = restData.razorpay_key_secret || "";

      setSavedPaymentInfo({
        upiId: upi,
        bankName: bank,
        rzpKeyId: keyId,
        rzpKeySecret: keySecret,
      });

      const hasUpi = Boolean(upi.trim());
      const hasRzp = Boolean(keyId && keySecret);
      setIsPaymentConfigured(hasUpi || hasRzp);

      const status = restData.subscription_status || "free_trial";
      const planType = restData.plan_type || "1_month";
      const selectedPlan = restData.selected_plan || "7-Day Trial";
      let daysLeft = TRIAL_DURATION_DAYS;
      let isExpired = false;

      const recordIsLifetime =
        planType.toLowerCase().includes("lifetime") ||
        selectedPlan.toLowerCase().includes("lifetime") ||
        status.toLowerCase() === "lifetime" ||
        selectedPlan.includes("37,199") ||
        selectedPlan.includes("19,999");

      if (!recordIsLifetime && restData.trial_ends_at) {
        const diffMs = new Date(restData.trial_ends_at).getTime() - Date.now();
        daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        if (isTrialExpiredRecord(restData)) {
          isExpired = true;
        }
      }

      setSubInfo({ status, planType, selectedPlan, daysLeft, isExpired });

      if (isExpired && session.role === "owner" && !recordIsLifetime) {
        setUpgradeErrorMsg(
          "Your 7-day free trial has ended (8th day). Please complete payment below to continue.",
        );
        setUpgradeModeTab(
          restData.outlet_mode === "multiple" ||
            localStorage.getItem(MALIK_VAULT_UNLOCKED_KEY) === "1"
            ? "multiple"
            : "single",
        );
        setShowUpgradeModal(true);
      }

      const caps = getMultiOutletCapabilities(
        planType,
        selectedPlan,
        restData.outlet_mode || session.outletMode,
      );
      if (!caps.canUseCustomDateRange) {
        setMalikReportFilter((prev) => (prev === "custom" ? "today" : prev));
      }
      if (!caps.canInspectOutletCustomers) {
        setSelectedOutletDropdown("all");
      }
    }

    const archiveKey = getArchivedOutletsStorageKey(
      resolvedOwnerPhone,
      session.restaurantId,
    );
    try {
      const rawArchive = localStorage.getItem(archiveKey);
      if (rawArchive) {
        const parsedArchive = JSON.parse(rawArchive);
        if (Array.isArray(parsedArchive)) {
          setArchivedOutlets(parsedArchive);
        }
      }
    } catch {
      // Ignore storage error
    }

    const currentOutletOrders = ((ordersData || []) as OrderRecord[]).map(
      (o) => ({
        ...o,
        restaurant_id: o.restaurant_id || session.restaurantId,
      }),
    );
    setOrders(currentOutletOrders);

    if (session.role === "owner" && resolvedOwnerPhone) {
      const { data: siblingOutlets } = await supabase
        .from("restaurants")
        .select(
          "id, name, city, total_tables, outlet_mode, outlet_label, owner_pin, staff_pin",
        )
        .eq("owner_phone", resolvedOwnerPhone);

      const outletsList: OutletMeta[] =
        siblingOutlets && siblingOutlets.length > 0
          ? (siblingOutlets as OutletMeta[])
          : [
              {
                id: session.restaurantId,
                name: session.brandName || session.restaurantName,
                city: session.city,
                total_tables: session.totalTables,
                outlet_mode: session.outletMode,
                outlet_label: session.outletLabel,
              },
            ];

      setOwnerOutlets(outletsList);

      const outletIds = outletsList.map((o) => o.id);
      if (outletIds.length > 0) {
        const { data: combinedOrders } = await supabase
          .from("orders")
          .select(
            "id, restaurant_id, table_number, status, total_amount, payment_method, payment_status, customer_name, customer_phone, invoice_number, razorpay_payment_id, created_at, order_items(id, item_name, quantity, price, notes)",
          )
          .in("restaurant_id", outletIds)
          .order("created_at", { ascending: false });

        if (combinedOrders) {
          setAllOutletOrders(combinedOrders as OrderRecord[]);
        }
      }
    } else {
      setOwnerOutlets([]);
      setAllOutletOrders(currentOutletOrders);
    }

    setLoading(false);
  }, [session]);

  useEffect(() => {
    if (!session?.restaurantId) return;

    setLoading(true);
    fetchDashboardData();

    const channel = supabase
      .channel(`dashboard-orders-${session.restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${session.restaurantId}`,
        },
        () => {
          fetchDashboardData();
        },
      )
      .subscribe();

    const interval = setInterval(fetchDashboardData, 5000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [session?.restaurantId, fetchDashboardData]);

  const isOwner = session?.role === "owner";
  const isMultiOutletMode =
    isOwner && (session?.outletMode === "multiple" || ownerOutlets.length > 1);

  const maxAllowedOutlets = getMaxOutletsForPlan(
    subInfo.planType,
    subInfo.selectedPlan,
    session?.outletMode || "multiple",
  );
  const currentOutletCount = Math.max(1, ownerOutlets.length);
  const isAtOutletLimit =
    maxAllowedOutlets !== null && currentOutletCount >= maxAllowedOutlets;

  const closeTableModal = () => {
    setSelectedTableModal(null);
    setEditingItemKey(null);
    setItemEditError(null);
    setShowSplitPanel(false);
    setSplitError(null);
  };

  const openTableModalFor = (tableNum: number, billTotal: number) => {
    setSelectedTableModal(tableNum);
    setEditingItemKey(null);
    setItemEditError(null);
    setShowSplitPanel(false);
    setSplitError(null);
    const halfOnline = Math.round((billTotal / 2) * 100) / 100;
    const halfCash = Math.round((billTotal - halfOnline) * 100) / 100;
    setSplitOnlineAmount(String(halfOnline));
    setSplitCashAmount(String(halfCash));
    setSplitOnlineChannel("upi");
  };

  const handleOpenGstSettingsModal = () => {
    if (!session) return;
    setMobileNavOpen(false);
    setGstTargetScope(
      isMalikMode && ownerOutlets.length > 1 ? "all" : "current",
    );
    setDraftGstEnabled(gstConfig.gstEnabled);
    setDraftGstRate(String(gstConfig.gstRate ?? 5));
    setDraftCgstRate(String(gstConfig.cgstRate ?? 2.5));
    setDraftSgstRate(String(gstConfig.sgstRate ?? 2.5));
    setDraftGstin(gstConfig.gstin || "");
    setGstSaveMsg(null);
    setShowGstSettingsModal(true);
  };

  const handleTotalGstRateChange = (val: string) => {
    setDraftGstRate(val);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      const half = Math.round((parsed / 2) * 100) / 100;
      setDraftCgstRate(String(half));
      setDraftSgstRate(String(half));
    }
  };

  const handleSplitRateChange = (part: "cgst" | "sgst", val: string) => {
    if (part === "cgst") {
      setDraftCgstRate(val);
      const c = parseFloat(val) || 0;
      const s = parseFloat(draftSgstRate) || 0;
      setDraftGstRate(String(Math.round((c + s) * 100) / 100));
    } else {
      setDraftSgstRate(val);
      const c = parseFloat(draftCgstRate) || 0;
      const s = parseFloat(val) || 0;
      setDraftGstRate(String(Math.round((c + s) * 100) / 100));
    }
  };

  const handleSaveGstSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.restaurantId) return;

    const cleanCgst = Math.max(0, parseFloat(draftCgstRate) || 0);
    const cleanSgst = Math.max(0, parseFloat(draftSgstRate) || 0);
    const cleanGstRate =
      parseFloat(draftGstRate) > 0
        ? Math.max(0, parseFloat(draftGstRate))
        : Math.round((cleanCgst + cleanSgst) * 100) / 100;
    const cleanGstin = draftGstin.trim().toUpperCase();

    if (draftGstEnabled && cleanGstRate <= 0) {
      setGstSaveMsg(
        "Please enter a valid GST / CGST+SGST rate greater than 0%.",
      );
      return;
    }

    setSavingGst(true);
    setGstSaveMsg(null);

    const targetIds =
      gstTargetScope === "all" && ownerOutlets.length > 0
        ? Array.from(
            new Set([session.restaurantId, ...ownerOutlets.map((o) => o.id)]),
          )
        : [session.restaurantId];

    const payload = {
      gst_enabled: draftGstEnabled,
      gst_rate: cleanGstRate,
      cgst_rate: cleanCgst,
      sgst_rate: cleanSgst,
      gstin: cleanGstin || null,
    };

    const { error } = await supabase
      .from("restaurants")
      .update(payload)
      .in("id", targetIds);

    const nextCfg: GstConfig = {
      gstEnabled: draftGstEnabled,
      gstRate: cleanGstRate,
      cgstRate: cleanCgst,
      sgstRate: cleanSgst,
      gstin: cleanGstin,
    };

    setGstConfig(nextCfg);
    targetIds.forEach((id) => {
      try {
        localStorage.setItem(getGstStorageKey(id), JSON.stringify(nextCfg));
      } catch {
        // Ignore storage error
      }
    });

    setSavingGst(false);

    if (error) {
      setGstSaveMsg(
        "Saved locally! Run the SQL columns query in Supabase to sync across devices.",
      );
    } else {
      setGstSaveMsg(
        draftGstEnabled
          ? `GST enabled (${cleanGstRate}% • CGST ${cleanCgst}% + SGST ${cleanSgst}%).`
          : "GST disabled for billing & receipts.",
      );
    }

    setTimeout(() => {
      setGstSaveMsg(null);
      setShowGstSettingsModal(false);
    }, 1400);
  };

  const handleOpenAddOutletModal = () => {
    if (!session) return;
    setMobileNavOpen(false);
    if (isAtOutletLimit) {
      openUpgradeForMultiFeature(
        `Your ${multiCaps.tierName} plan (${subInfo.selectedPlan}) allows up to ${maxAllowedOutlets} outlet${
          maxAllowedOutlets === 1 ? "" : "s"
        }. Upgrade to add more outlets.`,
      );
      return;
    }

    setNewOutletLabel("");
    setNewOutletCity(session.city || "");
    setNewOutletTables(10);
    setNewOutletOwnerPin("");
    setNewOutletStaffPin("");
    setAddOutletError("");
    setShowAddOutletModal(true);
  };

  const handleCreateLinkedOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setAddOutletError("");

    if (isAtOutletLimit) {
      setAddOutletError(
        `Plan limit reached (${maxAllowedOutlets} outlets max). Upgrade your plan first.`,
      );
      return;
    }

    const cleanLabel = newOutletLabel.trim();
    const cleanCity = newOutletCity.trim();
    const cleanPhone = (session.ownerPhone || "").replace(/\D/g, "");

    if (!cleanLabel) {
      setAddOutletError("Please enter an Outlet / Branch Name.");
      return;
    }
    if (!cleanCity) {
      setAddOutletError("City is required.");
      return;
    }
    if (cleanPhone.length !== 10) {
      setAddOutletError(
        "Registered owner phone missing. Please re-login from home.",
      );
      return;
    }
    if (newOutletOwnerPin.length !== 6) {
      setAddOutletError("Enter a 6-digit Branch PIN for this outlet.");
      return;
    }
    if (newOutletStaffPin && newOutletStaffPin.length !== 6) {
      setAddOutletError("Staff PIN must be 6 digits (or left blank).");
      return;
    }

    setAddingOutlet(true);

    const brandName =
      session.brandName || session.restaurantName.split(" — ")[0];
    const tablesVal = newOutletTables > 0 ? newOutletTables : 10;

    const existingPin = ownerOutlets.find(
      (o) => o.staff_pin && /^\d{6}$/.test(o.staff_pin),
    )?.staff_pin;
    const generatedFallbackPin = String(
      Math.floor(100000 + Math.random() * 900000),
    );
    const resolvedStaffPin =
      newOutletStaffPin || existingPin || generatedFallbackPin;

    const { data, error } = await supabase
      .from("restaurants")
      .insert([
        {
          name: brandName,
          city: cleanCity,
          phone: cleanPhone,
          owner_phone: cleanPhone,
          total_tables: tablesVal,
          owner_pin: newOutletOwnerPin,
          staff_pin: resolvedStaffPin,
          outlet_mode: "multiple",
          outlet_label: cleanLabel,
          subscription_status: subInfo.status,
          plan_type: subInfo.planType,
          selected_plan: subInfo.selectedPlan,
          gst_enabled: gstConfig.gstEnabled,
          gst_rate: gstConfig.gstRate,
          cgst_rate: gstConfig.cgstRate,
          sgst_rate: gstConfig.sgstRate,
          gstin: gstConfig.gstin || null,
        },
      ])
      .select()
      .single();

    setAddingOutlet(false);

    if (error || !data) {
      setAddOutletError(error?.message || "Failed to add linked outlet.");
      return;
    }

    setShowAddOutletModal(false);
    setUpgradeSuccessBanner(
      `New outlet "${brandName} — ${cleanLabel}" added under your owner account!`,
    );
    setTimeout(() => setUpgradeSuccessBanner(null), 6000);
    fetchDashboardData();
  };

  const handleConfirmRemoveOutlet = async () => {
    if (!session || !outletToRemove) return;
    setRemovingOutletId(outletToRemove.id);
    setRemoveOutletError("");

    const targetOutlet = outletToRemove;
    const targetId = targetOutlet.id;
    const targetTitle = formatOutletTitle(targetOutlet);
    const isCurrentOutlet = targetId === session.restaurantId;

    const { data: fullOutletOrders } = await supabase
      .from("orders")
      .select(
        "id, restaurant_id, table_number, status, total_amount, payment_method, payment_status, customer_name, customer_phone, invoice_number, razorpay_payment_id, created_at, order_items(id, item_name, quantity, price, notes)",
      )
      .eq("restaurant_id", targetId)
      .order("created_at", { ascending: false });

    const orderIds = (fullOutletOrders || []).map((o) => o.id);
    if (orderIds.length > 0) {
      await supabase.from("order_items").delete().in("order_id", orderIds);
      await supabase.from("orders").delete().eq("restaurant_id", targetId);
    }

    await supabase.from("menu_items").delete().eq("restaurant_id", targetId);
    await supabase
      .from("active_role_sessions")
      .delete()
      .eq("restaurant_id", targetId);

    const { error } = await supabase
      .from("restaurants")
      .delete()
      .eq("id", targetId);

    setRemovingOutletId(null);

    if (error) {
      setRemoveOutletError(error.message || "Could not remove this outlet.");
      return;
    }

    if (multiCaps.canViewDeletedArchive) {
      const archiveKey = getArchivedOutletsStorageKey(
        session.ownerPhone,
        session.restaurantId,
      );
      const nextArchived: ArchivedOutletRecord[] = [
        {
          outlet: targetOutlet,
          deletedAt: new Date().toISOString(),
          orders: (fullOutletOrders || []) as OrderRecord[],
        },
        ...archivedOutlets.filter((item) => item.outlet.id !== targetId),
      ];

      setArchivedOutlets(nextArchived);
      try {
        localStorage.setItem(archiveKey, JSON.stringify(nextArchived));
      } catch {
        // Ignore storage error
      }
    }

    setOutletToRemove(null);
    if (selectedOutletDropdown === targetId) {
      setSelectedOutletDropdown("all");
    }

    if (isCurrentOutlet) {
      await releaseRoleSessionIfOwner(targetId, "owner");
      localStorage.removeItem("restro_session");
      localStorage.removeItem(MALIK_VAULT_UNLOCKED_KEY);
      router.replace("/");
      return;
    }

    setUpgradeSuccessBanner(
      multiCaps.canViewDeletedArchive
        ? `Outlet "${targetTitle}" removed. Its sales & order history is saved under "Deleted Outlets".`
        : `Outlet "${targetTitle}" removed. Upgrade to 6 Months+ plan to keep a Deleted Outlets archive.`,
    );
    setTimeout(() => setUpgradeSuccessBanner(null), 6000);
    fetchDashboardData();
  };

  const handleRestoreOutlet = async (record: ArchivedOutletRecord) => {
    if (!session) return;

    if (!multiCaps.canRestoreDeletedOutlet) {
      setShowDeletedOutletsModal(false);
      openUpgradeForMultiFeature(
        `Restoring deleted outlets is unlocked on the Yearly & Lifetime plans (current: ${multiCaps.tierName}).`,
      );
      return;
    }

    if (isAtOutletLimit) {
      setShowDeletedOutletsModal(false);
      openUpgradeForMultiFeature(
        `Cannot restore "${formatOutletTitle(record.outlet)}" because your ${multiCaps.tierName} plan limit (${maxAllowedOutlets} outlets) is full. Upgrade first.`,
      );
      return;
    }

    setRestoringOutletId(record.outlet.id);
    const cleanPhone = (session.ownerPhone || "").replace(/\D/g, "");
    const brandName =
      record.outlet.name ||
      session.brandName ||
      session.restaurantName.split(" — ")[0];

    const fallbackRestorePin =
      record.outlet.staff_pin && /^\d{6}$/.test(record.outlet.staff_pin)
        ? record.outlet.staff_pin
        : String(Math.floor(100000 + Math.random() * 900000));

    const { data: restoredRest, error: restErr } = await supabase
      .from("restaurants")
      .insert([
        {
          name: brandName,
          city: record.outlet.city || session.city,
          phone: cleanPhone || null,
          owner_phone: cleanPhone || null,
          total_tables: record.outlet.total_tables || 10,
          owner_pin: record.outlet.owner_pin || "123456",
          staff_pin: fallbackRestorePin,
          outlet_mode: record.outlet.outlet_mode || "multiple",
          outlet_label: record.outlet.outlet_label || null,
          subscription_status: subInfo.status,
          plan_type: subInfo.planType,
          selected_plan: subInfo.selectedPlan,
        },
      ])
      .select()
      .single();

    if (restErr || !restoredRest) {
      setRestoringOutletId(null);
      setShowDeletedOutletsModal(false);
      openUpgradeForMultiFeature(
        restErr?.message || "Failed to restore outlet.",
      );
      return;
    }

    for (const ord of record.orders || []) {
      const { data: insertedOrd } = await supabase
        .from("orders")
        .insert([
          {
            restaurant_id: restoredRest.id,
            table_number: ord.table_number,
            status: ord.status || "completed",
            total_amount: Number(ord.total_amount),
            payment_method: ord.payment_method || "cash",
            payment_status: ord.payment_status || "paid",
            customer_name: ord.customer_name || null,
            customer_phone: ord.customer_phone || null,
            invoice_number: ord.invoice_number || null,
            razorpay_payment_id: ord.razorpay_payment_id || null,
            created_at: ord.created_at,
          },
        ])
        .select()
        .single();

      if (
        insertedOrd &&
        Array.isArray(ord.order_items) &&
        ord.order_items.length > 0
      ) {
        const itemsToInsert = ord.order_items.map((it) => ({
          order_id: insertedOrd.id,
          item_name: it.item_name,
          quantity: Number(it.quantity),
          price: Number(it.price),
          notes: it.notes || null,
        }));
        await supabase.from("order_items").insert(itemsToInsert);
      }
    }

    const nextArchived = archivedOutlets.filter(
      (item) => item.outlet.id !== record.outlet.id,
    );
    setArchivedOutlets(nextArchived);
    setSelectedArchivedOutletId(nextArchived[0]?.outlet.id || null);

    const archiveKey = getArchivedOutletsStorageKey(
      session.ownerPhone,
      session.restaurantId,
    );
    try {
      localStorage.setItem(archiveKey, JSON.stringify(nextArchived));
    } catch {
      // Ignore storage error
    }

    setRestoringOutletId(null);
    setShowDeletedOutletsModal(false);
    setUpgradeSuccessBanner(
      `Outlet "${formatOutletTitle(record.outlet)}" restored to active branches!`,
    );
    setTimeout(() => setUpgradeSuccessBanner(null), 6000);
    fetchDashboardData();
  };

  const handleOpenSalesModal = () => {
    setMobileNavOpen(false);
    setExpandedSalesOrderId(null);
    setShowSalesModal(true);
    if (session?.restaurantId) {
      fetchDashboardData();
    }
  };

  const handleOpenPaymentSettings = () => {
    setMobileNavOpen(false);
    setOwnerUpiId(savedPaymentInfo.upiId);
    setOwnerBankName(savedPaymentInfo.bankName);
    setOwnerRzpKeyId(savedPaymentInfo.rzpKeyId);
    setOwnerRzpKeySecret(savedPaymentInfo.rzpKeySecret);
    setPaymentSettingsMsg(null);
    setShowPaymentSettingsModal(true);
  };

  const handleOpenStockModal = async () => {
    if (!session?.restaurantId) return;
    setMobileNavOpen(false);
    setShowStockModal(true);
    setLoadingStock(true);

    const { data } = await supabase
      .from("menu_items")
      .select("id, name, category, is_veg, is_available")
      .eq("restaurant_id", session.restaurantId)
      .order("category", { ascending: true });

    if (data) {
      setStockItems(data);
    }
    setLoadingStock(false);
  };

  const handleToggleStock = async (item: MenuStockItem) => {
    const nextVal = !item.is_available;
    setStockItems((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, is_available: nextVal } : m)),
    );

    await supabase
      .from("menu_items")
      .update({ is_available: nextVal })
      .eq("id", item.id);
  };

  const handleLogout = async () => {
    setMobileNavOpen(false);
    localStorage.removeItem(MALIK_VAULT_UNLOCKED_KEY);
    if (session?.restaurantId) {
      await releaseRoleSessionIfOwner(session.restaurantId, "owner");
      clearLocalSessionToken(session.restaurantId, "owner");
    }
    localStorage.removeItem("restro_session");
    router.push("/");
  };

  const startEditingBillItem = (item: MergedBillItem) => {
    setEditingItemKey(item.key);
    setEditQty(String(item.quantity));
    setEditPrice(String(item.price));
    setEditNote(item.notes.join(", "));
    setItemEditError(null);
  };

  const handleSaveEditedBillItem = async (
    tableNum: number,
    item: MergedBillItem,
  ) => {
    const nextQty = parseInt(editQty, 10);
    const nextPrice = parseFloat(editPrice);

    if (Number.isNaN(nextQty) || nextQty < 0) {
      setItemEditError("Quantity 0 or greater enter karein.");
      return;
    }
    if (Number.isNaN(nextPrice) || nextPrice < 0) {
      setItemEditError("Valid price enter karein.");
      return;
    }

    setSavingItemEdit(true);
    setItemEditError(null);

    const tableActiveOrders = orders.filter(
      (o) => o.table_number === tableNum && o.status !== "completed",
    );

    const matchingRows: { id: string; orderId: string }[] = [];
    tableActiveOrders.forEach((ord) => {
      (ord.order_items || []).forEach((oi) => {
        const k = `${(oi.item_name || "").trim().toLowerCase()}_${Number(oi.price)}`;
        if (k === item.key && oi.id) {
          matchingRows.push({ id: oi.id, orderId: ord.id });
        }
      });
    });

    if (matchingRows.length === 0) {
      setSavingItemEdit(false);
      setItemEditError("Order item record nahi mila.");
      return;
    }

    if (nextQty === 0) {
      await supabase
        .from("order_items")
        .delete()
        .in(
          "id",
          matchingRows.map((r) => r.id),
        );
    } else {
      const primary = matchingRows[0];
      const extraIds = matchingRows.slice(1).map((r) => r.id);

      await supabase
        .from("order_items")
        .update({
          quantity: nextQty,
          price: nextPrice,
          notes: editNote.trim() || null,
        })
        .eq("id", primary.id);

      if (extraIds.length > 0) {
        await supabase.from("order_items").delete().in("id", extraIds);
      }
    }

    const touchedOrderIds = Array.from(
      new Set(matchingRows.map((r) => r.orderId)),
    );

    for (const ordId of touchedOrderIds) {
      const { data: updatedItems } = await supabase
        .from("order_items")
        .select("quantity, price")
        .eq("order_id", ordId);

      const newSubtotal = (updatedItems || []).reduce(
        (s, row) => s + Number(row.price) * Number(row.quantity),
        0,
      );
      const newOrderTotal = computeBillTaxBreakdown(
        newSubtotal,
        gstConfig,
      ).grandTotal;

      await supabase
        .from("orders")
        .update({ total_amount: newOrderTotal })
        .eq("id", ordId);
    }

    setSavingItemEdit(false);
    setEditingItemKey(null);
    await fetchDashboardData();
  };

  const handleSplitOnlineChange = (val: string, totalBill: number) => {
    setSplitOnlineAmount(val);
    setSplitError(null);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      const clamped = Math.min(totalBill, Math.round(parsed * 100) / 100);
      const remCash = Math.max(
        0,
        Math.round((totalBill - clamped) * 100) / 100,
      );
      setSplitCashAmount(String(remCash));
    }
  };

  const handleSplitCashChange = (val: string, totalBill: number) => {
    setSplitCashAmount(val);
    setSplitError(null);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      const clamped = Math.min(totalBill, Math.round(parsed * 100) / 100);
      const remOnline = Math.max(
        0,
        Math.round((totalBill - clamped) * 100) / 100,
      );
      setSplitOnlineAmount(String(remOnline));
    }
  };

  const printTableReceipt = (params: {
    tableNum: number;
    paymentLabel: string;
    subtotalAmount: number;
    cgstAmount: number;
    sgstAmount: number;
    grandTotal: number;
    items: MergedBillItem[];
    guestName?: string | null;
    guestPhone?: string | null;
    invoiceNumber?: string | null;
    splitDetails?: {
      onlineAmt: number;
      cashAmt: number;
      onlineChannel: "upi" | "card";
    } | null;
  }) => {
    if (typeof window === "undefined" || !session) return;

    const {
      tableNum,
      paymentLabel,
      subtotalAmount,
      cgstAmount,
      sgstAmount,
      grandTotal,
      items,
      guestName,
      guestPhone,
      invoiceNumber,
      splitDetails,
    } = params;

    const printedAt = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

    const itemRowsHtml = items
      .map(
        (it) => `
          <tr>
            <td class="item-name">${it.quantity}x ${it.item_name}</td>
            <td class="item-amt">&#8377;${(it.price * it.quantity).toLocaleString("en-IN")}</td>
          </tr>
        `,
      )
      .join("");

    const taxRowsHtml = gstConfig.gstEnabled
      ? `
          <tr class="sub-row">
            <td>SUBTOTAL</td>
            <td style="text-align:right;">&#8377;${subtotalAmount.toLocaleString("en-IN")}</td>
          </tr>
          <tr class="tax-row">
            <td>CGST (${gstConfig.cgstRate}%)</td>
            <td style="text-align:right;">&#8377;${cgstAmount.toLocaleString("en-IN")}</td>
          </tr>
          <tr class="tax-row">
            <td>SGST (${gstConfig.sgstRate}%)</td>
            <td style="text-align:right;">&#8377;${sgstAmount.toLocaleString("en-IN")}</td>
          </tr>
        `
      : "";

    const splitBreakdownHtml = splitDetails
      ? `
          <div class="meta">Online (${splitDetails.onlineChannel.toUpperCase()}): &#8377;${splitDetails.onlineAmt.toLocaleString("en-IN")} | Cash: &#8377;${splitDetails.cashAmt.toLocaleString("en-IN")}</div>
        `
      : "";

    const receiptHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Bill - Table ${tableNum}</title>
          <style>
            @page {
              size: 58mm auto;
              margin: 0mm;
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
            }
            html, body {
              width: 58mm;
              max-width: 58mm;
              background: #fff;
              color: #000;
              font-family: 'Courier New', Courier, monospace;
              font-size: 11px;
              line-height: 1.3;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .receipt {
              width: 48mm;
              margin: 0 auto;
              padding: 2mm 0 4mm 0;
            }
            .center { text-align: center; }
            .store-name {
              font-size: 13px;
              font-weight: 900;
              text-transform: uppercase;
              word-break: break-word;
            }
            .meta {
              font-size: 10px;
              font-weight: 700;
              margin-top: 2px;
            }
            .divider {
              border-top: 1px dashed #000;
              margin: 5px 0;
            }
            table {
              width: 100%;
              border-collapse: collapse;
            }
            th {
              font-size: 10px;
              font-weight: 900;
              border-bottom: 1px dashed #000;
              padding-bottom: 3px;
              text-align: left;
            }
            th.right { text-align: right; }
            td.item-name {
              padding: 3px 2px 3px 0;
              font-size: 10.5px;
              font-weight: 700;
              vertical-align: top;
              word-break: break-word;
            }
            td.item-amt {
              padding: 3px 0;
              font-size: 10.5px;
              font-weight: 900;
              text-align: right;
              vertical-align: top;
              white-space: nowrap;
            }
            .sub-row td {
              border-top: 1px dashed #000;
              padding-top: 4px;
              font-size: 10.5px;
              font-weight: 700;
            }
            .tax-row td {
              padding-top: 2px;
              font-size: 10px;
              font-weight: 700;
            }
            .total-row td {
              border-top: 1px solid #000;
              border-bottom: 1px solid #000;
              padding: 5px 0;
              font-size: 12.5px;
              font-weight: 900;
            }
            .pay-mode {
              margin-top: 5px;
              font-size: 10.5px;
              font-weight: 900;
            }
            .thanks {
              margin-top: 4px;
              font-size: 10px;
              font-weight: 700;
            }
          </style>
        </head>
        <body>
          <div class="receipt">
            <div class="center">
              <div class="store-name">${session.restaurantName}</div>
              ${session.city ? `<div class="meta">${session.city}</div>` : ""}
              ${
                gstConfig.gstEnabled && gstConfig.gstin
                  ? `<div class="meta">GSTIN: ${gstConfig.gstin}</div>`
                  : ""
              }
              <div class="meta">Table: ${tableNum} | ${printedAt}</div>
              ${invoiceNumber ? `<div class="meta">${invoiceNumber}</div>` : ""}
              ${
                guestName || guestPhone
                  ? `<div class="meta">${guestName || "Guest"}${
                      guestPhone ? ` (${guestPhone})` : ""
                    }</div>`
                  : ""
              }
            </div>

            <div class="divider"></div>

            <table>
              <thead>
                <tr>
                  <th>ITEM</th>
                  <th class="right">AMT</th>
                </tr>
              </thead>
              <tbody>
                ${itemRowsHtml}
                ${taxRowsHtml}
                <tr class="total-row">
                  <td>TOTAL</td>
                  <td style="text-align:right;">&#8377;${grandTotal.toLocaleString("en-IN")}</td>
                </tr>
              </tbody>
            </table>

            <div class="center">
              <div class="pay-mode">PAID BY ${paymentLabel.toUpperCase()}</div>
              ${splitBreakdownHtml}
              <div class="thanks">Thank You! Visit Again</div>
            </div>
          </div>
        </body>
      </html>
    `;

    const printWin = window.open("", "_blank", "width=260,height=520");
    if (printWin) {
      printWin.document.open();
      printWin.document.write(receiptHtml);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
      }, 250);
    } else {
      window.print();
    }
  };

  const handleSettleTable = async (
    tableNum: number,
    method: SettleMethod,
    customSplit?: {
      onlineAmt: number;
      cashAmt: number;
      onlineChannel: "upi" | "card";
    },
  ) => {
    if (!session?.restaurantId || session.role !== "owner") return;

    const tableOrders = orders.filter(
      (o) => o.table_number === tableNum && o.status !== "completed",
    );
    const activeIds = tableOrders.map((o) => o.id);

    const rawSubtotal = getItemsSubtotalForOrders(tableOrders);
    const rawSavedTotal = tableOrders.reduce(
      (sum, o) => sum + Number(o.total_amount),
      0,
    );
    const taxCalc = computeBillTaxBreakdown(
      rawSubtotal,
      gstConfig,
      rawSavedTotal,
    );

    if (method === "split") {
      const oAmt = Math.max(0, Number(customSplit?.onlineAmt) || 0);
      const cAmt = Math.max(0, Number(customSplit?.cashAmt) || 0);
      const sumSplit = Math.round((oAmt + cAmt) * 100) / 100;
      if (Math.abs(sumSplit - taxCalc.grandTotal) > 0.02) {
        setSplitError(
          `Online (₹${oAmt}) + Cash (₹${cAmt}) ka total bill ₹${taxCalc.grandTotal} ke barabar hona chahiye.`,
        );
        return;
      }
      setSplitError(null);
    }

    setSettling(true);

    const mergedItems: MergedBillItem[] = Object.values(
      tableOrders.reduce<Record<string, MergedBillItem>>((acc, ord) => {
        (ord.order_items || []).forEach((item) => {
          const key = `${(item.item_name || "").trim().toLowerCase()}_${Number(item.price)}`;
          if (!acc[key]) {
            acc[key] = {
              key,
              item_name: item.item_name,
              price: Number(item.price),
              quantity: 0,
              notes: [],
              rowIds: [],
            };
          }
          acc[key].quantity += Number(item.quantity);
          if (item.id) acc[key].rowIds.push(item.id);
          if (item.notes && !acc[key].notes.includes(item.notes)) {
            acc[key].notes.push(item.notes);
          }
        });
        return acc;
      }, {}),
    );

    const firstOrder = tableOrders[0];
    const storedPaymentMethod =
      method === "split" && customSplit
        ? `split (${customSplit.onlineChannel} ₹${customSplit.onlineAmt} + cash ₹${customSplit.cashAmt})`
        : method;

    const receiptPaymentLabel =
      method === "split" && customSplit
        ? `SPLIT (${customSplit.onlineChannel.toUpperCase()} ₹${customSplit.onlineAmt} + CASH ₹${customSplit.cashAmt})`
        : method.toUpperCase();

    if (activeIds.length > 0) {
      if (
        gstConfig.gstEnabled &&
        taxCalc.totalGstAmount > 0 &&
        activeIds.length === 1 &&
        Math.abs(rawSavedTotal - taxCalc.grandTotal) > 0.01
      ) {
        await supabase
          .from("orders")
          .update({
            status: "completed",
            payment_method: storedPaymentMethod,
            payment_status: "paid",
            total_amount: taxCalc.grandTotal,
          })
          .in("id", activeIds);
      } else {
        await supabase
          .from("orders")
          .update({
            status: "completed",
            payment_method: storedPaymentMethod,
            payment_status: "paid",
          })
          .in("id", activeIds);
      }
    }

    printTableReceipt({
      tableNum,
      paymentLabel: receiptPaymentLabel,
      subtotalAmount: taxCalc.subtotal,
      cgstAmount: taxCalc.cgstAmount,
      sgstAmount: taxCalc.sgstAmount,
      grandTotal: taxCalc.grandTotal,
      items: mergedItems,
      guestName: firstOrder?.customer_name,
      guestPhone: firstOrder?.customer_phone,
      invoiceNumber: firstOrder?.invoice_number,
      splitDetails: method === "split" && customSplit ? customSplit : null,
    });

    setSettling(false);
    closeTableModal();
    fetchDashboardData();
  };

  const handleMarkServed = async (orderId: string) => {
    await supabase
      .from("orders")
      .update({ status: "served" })
      .eq("id", orderId);
    fetchDashboardData();
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleRazorpayPlanUpgrade = async (
    plan: UpgradePlanOption,
    mode: "single" | "multiple",
  ) => {
    if (!session) return;
    setUpgradeErrorMsg(null);
    setUpgradingPlanId(plan.id);

    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        setUpgradeErrorMsg(
          "Unable to load payment gateway. Please check your connection.",
        );
        setUpgradingPlanId(null);
        return;
      }

      const res = await fetch("/api/razorpay/create-subscription-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: plan.amount,
          planId: plan.id,
          planName: plan.name,
          outletMode: mode,
          restaurantId: session.restaurantId,
          restaurantName: session.restaurantName,
        }),
      });

      const orderData = await res.json();
      if (!res.ok || !orderData.orderId) {
        setUpgradeErrorMsg(orderData.error || "Unable to initiate payment.");
        setUpgradingPlanId(null);
        return;
      }

      setShowUpgradeModal(false);

      const options = {
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "RestroSync POS",
        description: `${plan.name} (${plan.price}) • ${
          mode === "multiple" ? "Multiple Outlets" : "Single Outlet"
        }`,
        order_id: orderData.orderId,
        theme: {
          color: "#ea580c",
        },
        handler: async function () {
          const newExpiry = getCalendarExpiryDate(
            plan.id,
            plan.name,
            new Date(),
          ).toISOString();

          const subPayload = {
            subscription_status: "active",
            plan_type: plan.id,
            selected_plan: `${plan.name} (${plan.price})`,
            trial_ends_at: newExpiry,
            outlet_mode: mode,
          };

          const targetIds =
            mode === "multiple" && ownerOutlets.length > 0
              ? Array.from(
                  new Set([
                    session.restaurantId,
                    ...ownerOutlets.map((o) => o.id),
                  ]),
                )
              : [session.restaurantId];

          await supabase
            .from("restaurants")
            .update(subPayload)
            .in("id", targetIds);

          setUpgradingPlanId(null);
          setUpgradeSuccessBanner(
            `${plan.name} (${plan.price}) activated! Valid until ${new Date(
              newExpiry,
            ).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}.`,
          );
          fetchDashboardData();
          setTimeout(() => setUpgradeSuccessBanner(null), 7000);
        },
        modal: {
          ondismiss: function () {
            setUpgradingPlanId(null);
          },
        },
      };

      const RazorpayConstructor = (
        window as unknown as {
          Razorpay: new (opts: unknown) => { open: () => void };
        }
      ).Razorpay;
      const rzp = new RazorpayConstructor(options);
      rzp.open();
    } catch {
      setUpgradeErrorMsg(
        "Something went wrong during payment. Please try again.",
      );
      setUpgradingPlanId(null);
    }
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.restaurantId) return;

    setSavingPaymentSettings(true);
    setPaymentSettingsMsg(null);

    const cleanUpi = ownerUpiId.trim();
    const cleanBank = ownerBankName.trim();
    const cleanKeyId = ownerRzpKeyId.trim();
    const cleanSecret = ownerRzpKeySecret.trim();

    const { error } = await supabase
      .from("restaurants")
      .update({
        upi_id: cleanUpi || null,
        bank_account_name: cleanBank || null,
        razorpay_key_id: cleanKeyId || null,
        razorpay_key_secret: cleanSecret || null,
      })
      .eq("id", session.restaurantId);

    setSavingPaymentSettings(false);

    if (error) {
      setPaymentSettingsMsg(
        "Failed to save payment details. Please try again.",
      );
      return;
    }

    setSavedPaymentInfo({
      upiId: cleanUpi,
      bankName: cleanBank,
      rzpKeyId: cleanKeyId,
      rzpKeySecret: cleanSecret,
    });
    setIsPaymentConfigured(Boolean(cleanUpi || (cleanKeyId && cleanSecret)));
    setPaymentSettingsMsg(
      "Payment settings saved! Customers can now pay directly to your UPI or account.",
    );
    setTimeout(() => {
      setPaymentSettingsMsg(null);
      setShowPaymentSettingsModal(false);
    }, 1800);
  };

  const handleWhatsAppSupport = () => {
    if (!session) return;
    const msg = encodeURIComponent(
      `Hi RestroSync! I need help activating my plan:\n• Restaurant: ${session.restaurantName} (${session.city})\n• ID: ${session.restaurantId}`,
    );
    window.open(`https://wa.me/${ADMIN_WHATSAPP}?text=${msg}`, "_blank");
  };

  if (!session || loading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${
          isDark ? "bg-[#0d1322] text-slate-300" : "bg-slate-50 text-slate-500"
        }`}
      >
        <p className="font-semibold text-sm lg:text-base">
          Loading RestroSync Console...
        </p>
      </div>
    );
  }

  const activeUpgradePlans =
    upgradeModeTab === "multiple" ? MULTI_UPGRADE_PLANS : SINGLE_UPGRADE_PLANS;

  const outletsForDisplay: OutletMeta[] =
    ownerOutlets.length > 0
      ? ownerOutlets
      : [
          {
            id: session.restaurantId,
            name: session.brandName || session.restaurantName,
            city: session.city,
            total_tables: session.totalTables,
            outlet_mode: session.outletMode,
            outlet_label: session.outletLabel,
          },
        ];

  const todayStr = new Date().toDateString();

  // ==================== MALIK MULTI-OUTLET FILTERING ====================
  const filterMalikOrdersByDate = (list: OrderRecord[]) =>
    list.filter((ord) => {
      if (ord.status !== "completed") return false;
      const ordDate = new Date(ord.created_at);

      if (malikReportFilter === "today") {
        return ordDate.toDateString() === todayStr;
      }
      if (malikReportFilter === "7days") {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        sevenDaysAgo.setHours(0, 0, 0, 0);
        return ordDate >= sevenDaysAgo;
      }
      if (malikReportFilter === "custom" && multiCaps.canUseCustomDateRange) {
        if (malikFromDate) {
          const start = new Date(`${malikFromDate}T00:00:00`);
          if (ordDate < start) return false;
        }
        if (malikToDate) {
          const end = new Date(`${malikToDate}T23:59:59.999`);
          if (ordDate > end) return false;
        }
        return true;
      }
      return true;
    });

  const malikDateFilteredOrders = filterMalikOrdersByDate(allOutletOrders);

  const malikOutletReportCards = outletsForDisplay
    .map((out) => {
      const outOrders = malikDateFilteredOrders.filter(
        (o) => (o.restaurant_id || session.restaurantId) === out.id,
      );
      const totalSale = outOrders.reduce(
        (sum, o) => sum + Number(o.total_amount),
        0,
      );
      const cashSale = outOrders
        .filter((o) => (o.payment_method || "").toLowerCase() === "cash")
        .reduce((sum, o) => sum + Number(o.total_amount), 0);
      const upiSale = outOrders
        .filter((o) => isOnlineMethod(o.payment_method))
        .reduce((sum, o) => sum + Number(o.total_amount), 0);

      return {
        ...out,
        title: formatOutletTitle(out),
        totalSale,
        cashSale,
        upiSale,
        billsCount: outOrders.length,
      };
    })
    .sort((a, b) => {
      if (multiCaps.tierRank >= 4 && b.totalSale !== a.totalSale) {
        return b.totalSale - a.totalSale;
      }
      return a.title.localeCompare(b.title);
    });

  const selectedOutletMeta =
    selectedOutletDropdown !== "all" && multiCaps.canInspectOutletCustomers
      ? malikOutletReportCards.find((o) => o.id === selectedOutletDropdown) ||
        null
      : null;

  const scopedMalikOrders = selectedOutletMeta
    ? malikDateFilteredOrders.filter(
        (o) =>
          (o.restaurant_id || session.restaurantId) === selectedOutletMeta.id,
      )
    : malikDateFilteredOrders;

  const malikCleanSearch = malikBillSearch.trim().toLowerCase();
  const visibleMalikOrders = scopedMalikOrders.filter((ord) => {
    if (!malikCleanSearch) return true;
    const custName = (ord.customer_name || "").toLowerCase();
    const custPhone = (ord.customer_phone || "").toLowerCase();
    const inv = (ord.invoice_number || "").toLowerCase();
    const billId = `bill-${ord.id.slice(0, 6).toLowerCase()}`;
    const utr = (ord.razorpay_payment_id || "").toLowerCase();
    const itemsText = (ord.order_items || [])
      .map((i) => i.item_name.toLowerCase())
      .join(" ");

    return (
      custName.includes(malikCleanSearch) ||
      custPhone.includes(malikCleanSearch) ||
      inv.includes(malikCleanSearch) ||
      billId.includes(malikCleanSearch) ||
      utr.includes(malikCleanSearch) ||
      itemsText.includes(malikCleanSearch)
    );
  });

  const malikDisplayTotal = scopedMalikOrders.reduce(
    (sum, o) => sum + Number(o.total_amount),
    0,
  );
  const malikDisplayCash = scopedMalikOrders
    .filter((o) => (o.payment_method || "").toLowerCase() === "cash")
    .reduce((sum, o) => sum + Number(o.total_amount), 0);
  const malikDisplayUpi = scopedMalikOrders
    .filter((o) => isOnlineMethod(o.payment_method))
    .reduce((sum, o) => sum + Number(o.total_amount), 0);

  // ==================== BRANCH MANAGER / SINGLE OUTLET METRICS ====================
  const activeOrders = orders.filter((o) => o.status !== "completed");
  const completedOrders = orders.filter((o) => o.status === "completed");

  const todayCompleted = completedOrders.filter(
    (o) => new Date(o.created_at).toDateString() === todayStr,
  );
  const todayRevenue = todayCompleted.reduce(
    (sum, o) => sum + Number(o.total_amount),
    0,
  );

  const cleanSearch = billSearchQuery.trim().toLowerCase();

  const applyDateAndSearchFilter = (list: OrderRecord[]) =>
    list.filter((ord) => {
      if (cleanSearch) {
        const inv = (ord.invoice_number || "").toLowerCase();
        const billNo = `bill-${ord.id.slice(0, 6).toLowerCase()}`;
        const payId = (ord.razorpay_payment_id || "").toLowerCase();
        const custName = (ord.customer_name || "").toLowerCase();
        const custPhone = (ord.customer_phone || "").toLowerCase();

        return (
          inv.includes(cleanSearch) ||
          billNo.includes(cleanSearch) ||
          payId.includes(cleanSearch) ||
          custName.includes(cleanSearch) ||
          custPhone.includes(cleanSearch)
        );
      }

      const ordDate = new Date(ord.created_at);

      if (salesFilter === "today") {
        return ordDate.toDateString() === todayStr;
      }

      if (salesFilter === "7days") {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        sevenDaysAgo.setHours(0, 0, 0, 0);
        return ordDate >= sevenDaysAgo;
      }

      if (salesFilter === "custom") {
        if (customFromDate) {
          const start = new Date(`${customFromDate}T00:00:00`);
          if (ordDate < start) return false;
        }
        if (customToDate) {
          const end = new Date(`${customToDate}T23:59:59.999`);
          if (ordDate > end) return false;
        }
        return true;
      }

      return true;
    });

  const filteredSalesOrders = applyDateAndSearchFilter(
    cleanSearch ? orders : completedOrders,
  );

  const filteredTotalSales = filteredSalesOrders.reduce(
    (sum, o) => sum + Number(o.total_amount),
    0,
  );
  const filteredCashSales = filteredSalesOrders
    .filter((o) => (o.payment_method || "").toLowerCase() === "cash")
    .reduce((sum, o) => sum + Number(o.total_amount), 0);
  const filteredUpiSales = filteredSalesOrders
    .filter((o) => isOnlineMethod(o.payment_method))
    .reduce((sum, o) => sum + Number(o.total_amount), 0);

  const occupiedTablesCount = new Set(activeOrders.map((o) => o.table_number))
    .size;
  const cookingOrdersCount = activeOrders.filter(
    (o) => o.status === "pending" || o.status === "preparing",
  ).length;
  const readyToServeCount = activeOrders.filter(
    (o) => o.status === "ready",
  ).length;

  const tablesArray = Array.from(
    { length: actualTablesCount },
    (_, i) => i + 1,
  );

  const modalTableOrders = selectedTableModal
    ? activeOrders.filter((o) => o.table_number === selectedTableModal)
    : [];
  const modalTableSubtotal = getItemsSubtotalForOrders(modalTableOrders);
  const modalSavedTotal = modalTableOrders.reduce(
    (sum, o) => sum + Number(o.total_amount),
    0,
  );
  const modalTaxBreakdown = computeBillTaxBreakdown(
    modalTableSubtotal,
    gstConfig,
    modalSavedTotal,
  );
  const modalTableTotal = modalTaxBreakdown.grandTotal;
  const isModalTableFullyPaid =
    modalTableOrders.length > 0 &&
    modalTableOrders.every((o) => o.payment_status === "paid");

  const consolidatedTableItems: MergedBillItem[] = Object.values(
    modalTableOrders.reduce<Record<string, MergedBillItem>>((acc, ord) => {
      (ord.order_items || []).forEach((item) => {
        const key = `${(item.item_name || "").trim().toLowerCase()}_${Number(item.price)}`;
        if (!acc[key]) {
          acc[key] = {
            key,
            item_name: item.item_name,
            price: Number(item.price),
            quantity: 0,
            notes: [],
            rowIds: [],
          };
        }
        acc[key].quantity += Number(item.quantity);
        if (item.id) acc[key].rowIds.push(item.id);
        if (item.notes && !acc[key].notes.includes(item.notes)) {
          acc[key].notes.push(item.notes);
        }
      });
      return acc;
    }, {}),
  );

  const primaryTableGuest =
    modalTableOrders.find(
      (o) => o.customer_name && o.customer_name !== "Walk-in Guest",
    )?.customer_name || modalTableOrders[0]?.customer_name;

  const renderSidebarNavContent = () => (
    <>
      <div className="space-y-6">
        <div>
          <p
            className={`px-3 text-xs font-extrabold uppercase tracking-wider mb-2.5 ${
              isDark ? "text-slate-400" : "text-slate-500"
            }`}
          >
            {isMalikMode ? "Chain Controls" : "Operations"}
          </p>

          <nav className="space-y-1.5 text-sm font-bold">
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                if (isMalikMode) {
                  setSelectedOutletDropdown("all");
                }
              }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                isDark
                  ? "bg-[#1b2744] text-white border border-indigo-500/30"
                  : "bg-orange-50 text-orange-700 border border-orange-200/70"
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-orange-500 shrink-0" />
              <span className="truncate">
                {isMalikMode ? "All Outlets Overview" : "Floor & Tables"}
              </span>
            </button>

            {isMalikMode ? (
              <>
                <button
                  type="button"
                  onClick={handleOpenAddOutletModal}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                    isDark
                      ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Plus className="w-4 h-4 text-orange-500 shrink-0" />
                    <span className="truncate">Add Outlet</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    if (!multiCaps.canViewDeletedArchive) {
                      openUpgradeForMultiFeature(
                        `Deleted Outlets Archive is available from the 6 Months plan onwards (current: ${multiCaps.tierName}).`,
                      );
                      return;
                    }
                    setSelectedArchivedOutletId(
                      archivedOutlets[0]?.outlet.id || null,
                    );
                    setShowDeletedOutletsModal(true);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                    multiCaps.canViewDeletedArchive
                      ? isDark
                        ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                        : "text-slate-700 hover:bg-slate-100"
                      : isDark
                        ? "text-slate-500 hover:bg-[#18223a]/60"
                        : "text-slate-400 hover:bg-slate-50"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Trash2 className="w-4 h-4 text-red-500 shrink-0" />
                    <span className="truncate">
                      Deleted ({archivedOutlets.length})
                    </span>
                  </span>
                  {!multiCaps.canViewDeletedArchive && (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>

                {!isLifetimePlan && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setUpgradeErrorMsg(null);
                      setUpgradeModeTab("multiple");
                      setShowUpgradeModal(true);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                      isDark
                        ? "text-amber-300 hover:bg-[#18223a]"
                        : "text-amber-800 hover:bg-amber-50"
                    }`}
                  >
                    <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">Upgrade Plan</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <Link
                  href={`/kitchen/${session.restaurantId}`}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition ${
                    isDark
                      ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <ChefHat className="w-4 h-4 text-orange-400 shrink-0" />
                  <span className="truncate">Kitchen Display (KDS)</span>
                </Link>

                <button
                  type="button"
                  onClick={handleOpenStockModal}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                    isDark
                      ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <PackageCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="truncate">Stock Status</span>
                </button>

                {isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={handleOpenSalesModal}
                      className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                        isDark
                          ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <IndianRupee className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="truncate">Bills &amp; Sales</span>
                    </button>

                    <Link
                      href="/dashboard/qr"
                      onClick={() => setMobileNavOpen(false)}
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition ${
                        isDark
                          ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <QrCode className="w-4 h-4 text-orange-500 shrink-0" />
                      <span className="truncate">Table QRs</span>
                    </Link>

                    <Link
                      href="/dashboard/menu"
                      onClick={() => setMobileNavOpen(false)}
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition ${
                        isDark
                          ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <BookOpen className="w-4 h-4 text-blue-500 shrink-0" />
                      <span className="truncate">Manage Menu</span>
                    </Link>

                    <button
                      type="button"
                      onClick={handleOpenPaymentSettings}
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                        isDark
                          ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <KeyRound className="w-4 h-4 text-purple-500 shrink-0" />
                        <span className="truncate">Payment Setup</span>
                      </span>
                      {!isPaymentConfigured && (
                        <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                      )}
                    </button>
                  </>
                )}
              </>
            )}

            {isOwner && (
              <button
                type="button"
                onClick={handleOpenGstSettingsModal}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition text-left cursor-pointer ${
                  isDark
                    ? "text-slate-300 hover:bg-[#18223a] hover:text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Settings className="w-4 h-4 text-orange-500 shrink-0" />
                <span className="truncate">Settings</span>
              </button>
            )}
          </nav>
        </div>
      </div>

      <div
        className={`pt-4 border-t space-y-1 text-xs lg:text-sm ${
          isDark
            ? "border-slate-800 text-slate-400"
            : "border-slate-200 text-slate-500"
        }`}
      >
        <p className="font-bold truncate">{session.city}</p>
        <p className="text-xs truncate">{subInfo.selectedPlan}</p>
      </div>
    </>
  );

  return (
    <div
      className={`min-h-screen w-full flex flex-col text-sm lg:text-[15px] overflow-x-clip transition-colors ${
        isDark ? "bg-[#0d1322] text-slate-100" : "bg-slate-50 text-slate-900"
      }`}
    >
      <style jsx>{`
        .rs-modal-input,
        .rs-modal-input:-webkit-autofill,
        .rs-modal-input:-webkit-autofill:hover,
        .rs-modal-input:-webkit-autofill:focus {
          background: transparent !important;
          background-color: transparent !important;
          -webkit-box-shadow: 0 0 0 1000px transparent inset !important;
          -webkit-text-fill-color: ${isDark ? "#ffffff" : "#0f172a"} !important;
          color: ${isDark ? "#ffffff" : "#0f172a"} !important;
          caret-color: ${isDark ? "#ffffff" : "#0f172a"} !important;
          transition: background-color 5000s ease-in-out 0s;
        }
        .rs-modal-input::placeholder {
          color: ${isDark ? "#64748b" : "#94a3b8"} !important;
          -webkit-text-fill-color: ${isDark ? "#64748b" : "#94a3b8"} !important;
          opacity: 1;
        }
      `}</style>

      {/* Full-Width Sticky Top Bar */}
      <header
        className={`w-full border-b sticky top-0 z-30 backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#121a2e]/95 border-slate-800/90"
            : "bg-white/95 border-slate-200"
        }`}
      >
        <div className="w-full px-3 sm:px-6 min-h-16 lg:min-h-[68px] py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle Dashboard Menu"
              className={`lg:hidden p-2 rounded-xl border transition shrink-0 cursor-pointer ${
                isDark
                  ? "bg-[#18223a] border-slate-700 text-slate-200 hover:bg-[#202d4d]"
                  : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="bg-orange-600 text-white p-2 rounded-xl shadow-sm shrink-0">
              <UtensilsCrossed className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg lg:text-xl font-extrabold truncate">
                  {isMalikMode
                    ? session.brandName ||
                      session.restaurantName.split(" — ")[0]
                    : session.restaurantName}
                </h1>
                <span
                  className={`text-xs font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full flex items-center gap-1 border shrink-0 whitespace-nowrap ${
                    isMalikMode
                      ? "bg-slate-900 text-amber-300 border-slate-700"
                      : isDark
                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        : "bg-amber-100 text-amber-800 border-amber-200"
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />{" "}
                  {isMalikMode
                    ? isLifetimePlan
                      ? "Malik • Lifetime"
                      : `Malik • ${multiCaps.tierName}`
                    : isMultiOutletMode
                      ? "Branch Manager"
                      : "Owner"}
                </span>
                <span
                  className={`text-xs font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${
                    gstConfig.gstEnabled
                      ? isDark
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : isDark
                        ? "bg-slate-800 text-slate-400 border-slate-700"
                        : "bg-slate-100 text-slate-500 border-slate-200"
                  }`}
                >
                  {gstConfig.gstEnabled
                    ? `GST ${gstConfig.gstRate}% ON`
                    : "GST OFF"}
                </span>
              </div>
              <p
                className={`text-xs lg:text-[13px] truncate ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {isMalikMode
                  ? `${outletsForDisplay.length} Linked Outlet(s) • ${subInfo.selectedPlan}`
                  : isMultiOutletMode
                    ? `${session.city} • ${actualTablesCount} Tables`
                    : `${session.city} • ${actualTablesCount} Tables • ${subInfo.selectedPlan}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Dark / Light Theme Switcher */}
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
              onClick={handleLogout}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition border cursor-pointer ${
                isDark
                  ? "bg-red-500/15 hover:bg-red-500/25 text-red-300 border-red-500/30"
                  : "bg-red-50 hover:bg-red-100 text-red-600 border-red-200/70"
              }`}
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Full-Width Workspace Shell: Full-Stretch Left Sidebar + Expanding Main Dashboard Content */}
      <div className="flex-1 w-full flex items-stretch relative">
        {/* 1. Mobile Slide-Over Drawer Sidebar */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />
            <aside
              onClick={(e) => e.stopPropagation()}
              className={`relative w-64 max-w-[82vw] h-full p-4 flex flex-col justify-between border-r overflow-y-auto z-10 transition-colors ${
                isDark
                  ? "bg-[#121a2e] border-slate-800 text-slate-200"
                  : "bg-white border-slate-200 text-slate-800"
              }`}
            >
              {renderSidebarNavContent()}
            </aside>
          </div>
        )}

        {/* 2. Desktop Left Sidebar (Stretched Full Column Height + Sticky Inner Content = Zero Bottom Gap) */}
        <aside
          className={`hidden lg:flex w-64 xl:w-72 shrink-0 flex-col justify-between border-r p-4 xl:p-5 lg:self-stretch z-20 transition-colors ${
            isDark
              ? "bg-[#121a2e] border-slate-800/90"
              : "bg-white border-slate-200/90"
          }`}
        >
          <div className="sticky top-[84px] flex flex-col justify-between min-h-[calc(100vh-104px)] space-y-6">
            {renderSidebarNavContent()}
          </div>
        </aside>

        <main className="flex-1 min-w-0 px-3 sm:px-6 lg:px-8 pt-6 space-y-6 mb-5">
          {upgradeSuccessBanner && (
            <div className="bg-emerald-600 text-white p-4 rounded-2xl shadow-md flex items-center gap-2.5 text-xs sm:text-sm font-extrabold">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{upgradeSuccessBanner}</span>
            </div>
          )}

          {isOwner && subInfo.status !== "active" && !isLifetimePlan && (
            <section
              className={`rounded-2xl p-4 sm:p-5 border flex flex-wrap items-center justify-between gap-3 shadow-sm ${
                subInfo.isExpired
                  ? "bg-red-50 border-red-300 text-red-900"
                  : isDark
                    ? "bg-[#162038] border-slate-800 text-white"
                    : "bg-gradient-to-r from-slate-900 to-slate-800 border-slate-700 text-white"
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`p-2.5 rounded-xl ${
                    subInfo.isExpired
                      ? "bg-red-100 text-red-600"
                      : "bg-amber-400/20 text-amber-300"
                  }`}
                >
                  {subInfo.isExpired ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Crown className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <p className="text-sm lg:text-base font-extrabold">
                    {subInfo.isExpired
                      ? "Your 7-Day Free Trial Has Ended!"
                      : `7-Day Free Trial Active • ${subInfo.daysLeft} Day${
                          subInfo.daysLeft === 1 ? "" : "s"
                        } Left`}
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      subInfo.isExpired ? "text-red-700" : "text-slate-300"
                    }`}
                  >
                    {subInfo.isExpired
                      ? "8th day reached — complete payment to unlock your account."
                      : `Plan: ${subInfo.selectedPlan} • Pay anytime for full calendar duration.`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setUpgradeErrorMsg(null);
                  setUpgradeModeTab(isMalikMode ? "multiple" : "single");
                  setShowUpgradeModal(true);
                }}
                className="bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition flex items-center gap-1.5"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade / Activate Plan</span>
              </button>
            </section>
          )}

          {/* ==================== MALIK COMMAND VIEW ==================== */}
          {isMalikMode ? (
            <>
              <section
                className={`border rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs ${
                  isDark
                    ? "bg-[#162038]/90 border-slate-800/90"
                    : "bg-white border-slate-200"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    {(
                      [
                        { id: "today", label: "Today" },
                        { id: "7days", label: "Last 7 Days" },
                        { id: "all", label: "All Time" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMalikReportFilter(tab.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition flex items-center gap-1.5 ${
                          malikReportFilter === tab.id
                            ? "bg-orange-600 text-white shadow-xs"
                            : isDark
                              ? "bg-[#11192c] text-slate-300 hover:bg-[#1b2744]"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        <span>{tab.label}</span>
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => {
                        if (!multiCaps.canUseCustomDateRange) {
                          openUpgradeForMultiFeature(
                            `Custom Date Range is unlocked on 6 Months, Yearly & Lifetime plans (current: ${multiCaps.tierName}).`,
                          );
                          return;
                        }
                        setMalikReportFilter("custom");
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition flex items-center gap-1.5 ${
                        malikReportFilter === "custom"
                          ? "bg-orange-600 text-white shadow-xs"
                          : multiCaps.canUseCustomDateRange
                            ? isDark
                              ? "bg-[#11192c] text-slate-300 hover:bg-[#1b2744]"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            : isDark
                              ? "bg-[#11192c]/60 text-slate-500 border border-dashed border-slate-700"
                              : "bg-slate-100/80 text-slate-400 border border-dashed border-slate-300"
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Custom Date</span>
                      {!multiCaps.canUseCustomDateRange && (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 w-full lg:w-auto">
                    <div className="relative flex-1 lg:w-80">
                      <Filter className="w-4 h-4 text-orange-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={selectedOutletDropdown}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          if (
                            nextVal !== "all" &&
                            !multiCaps.canInspectOutletCustomers
                          ) {
                            openUpgradeForMultiFeature(
                              `Per-outlet customer & order drilldown is unlocked from the 3 Months plan onwards (current: ${multiCaps.tierName}).`,
                            );
                            return;
                          }
                          setSelectedOutletDropdown(nextVal);
                          setMalikBillSearch("");
                        }}
                        className={`w-full pl-10 pr-4 py-2.5 border-2 focus:border-orange-500 rounded-xl text-xs sm:text-sm font-extrabold outline-none cursor-pointer transition truncate ${
                          isDark
                            ? "bg-[#11192c] border-orange-500/50 text-slate-100"
                            : "bg-orange-50/60 hover:bg-orange-50 border-orange-300 text-slate-900"
                        }`}
                      >
                        <option value="all">
                          All Outlets Combined ({outletsForDisplay.length}{" "}
                          Branches)
                        </option>
                        {malikOutletReportCards.map((out) => (
                          <option key={out.id} value={out.id}>
                            {out.title} — ₹
                            {out.totalSale.toLocaleString("en-IN")} (
                            {out.billsCount} bills)
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedOutletDropdown !== "all" && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOutletDropdown("all");
                          setMalikBillSearch("");
                        }}
                        className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold shrink-0 transition ${
                          isDark
                            ? "bg-[#11192c] hover:bg-[#1b2744] text-slate-200 border border-slate-700"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {malikReportFilter === "custom" &&
                  multiCaps.canUseCustomDateRange && (
                    <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-700/30">
                      <span className="text-xs font-bold text-slate-400">
                        Date Range:
                      </span>
                      <input
                        type="date"
                        max={malikToDate || todayIso}
                        value={malikFromDate}
                        onChange={(e) => setMalikFromDate(e.target.value)}
                        className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none"
                      />
                      <span className="text-xs font-bold text-slate-400">
                        to
                      </span>
                      <input
                        type="date"
                        min={malikFromDate}
                        max={todayIso}
                        value={malikToDate}
                        onChange={(e) => setMalikToDate(e.target.value)}
                        className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none"
                      />
                    </div>
                  )}
              </section>

              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div
                  className={`p-5 rounded-2xl border shadow-xs ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs lg:text-sm font-bold text-slate-400">
                    <span>
                      {selectedOutletMeta ? "Selected Branch" : "Total Outlets"}
                    </span>
                    <Store className="w-4 h-4 text-orange-500" />
                  </div>
                  {selectedOutletMeta ? (
                    <>
                      <p className="text-base lg:text-lg font-extrabold mt-2 truncate">
                        {selectedOutletMeta.outlet_label ||
                          selectedOutletMeta.title}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {selectedOutletMeta.city} •{" "}
                        {selectedOutletMeta.total_tables || 10} Tables
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-2xl lg:text-3xl font-extrabold mt-2">
                        {currentOutletCount} /{" "}
                        {maxAllowedOutlets === null ? "∞" : maxAllowedOutlets}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Active Branches Linked
                      </p>
                    </>
                  )}
                </div>

                <div
                  className={`p-5 rounded-2xl border-2 shadow-xs ${
                    isDark
                      ? "bg-emerald-500/10 border-emerald-500/40"
                      : "bg-emerald-50/70 border-emerald-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs lg:text-sm font-bold text-emerald-400">
                    <span>
                      {selectedOutletMeta
                        ? "Outlet Total Sales"
                        : "Combined Total Sales"}
                    </span>
                    <IndianRupee className="w-4 h-4 text-emerald-400" />
                  </div>
                  <p className="text-2xl lg:text-3xl font-extrabold mt-2">
                    ₹{malikDisplayTotal.toLocaleString("en-IN")}
                  </p>
                  <p className="text-xs text-emerald-400 font-semibold mt-1">
                    {scopedMalikOrders.length} Settled Bill(s)
                  </p>
                </div>

                <div
                  className={`p-5 rounded-2xl border shadow-xs ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs lg:text-sm font-bold text-slate-400">
                    <span>
                      {selectedOutletMeta ? "Outlet Cash" : "Combined Cash"}
                    </span>
                    <Banknote className="w-4 h-4 text-emerald-400" />
                  </div>
                  <p className="text-2xl lg:text-3xl font-extrabold mt-2">
                    ₹{malikDisplayCash.toLocaleString("en-IN")}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Cash Payments Collected
                  </p>
                </div>

                <div
                  className={`p-5 rounded-2xl border shadow-xs ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs lg:text-sm font-bold text-slate-400">
                    <span>
                      {selectedOutletMeta ? "Outlet UPI / Online" : "Combined UPI / Online"}
                    </span>
                    <Smartphone className="w-4 h-4 text-blue-400" />
                  </div>
                  <p className="text-2xl lg:text-3xl font-extrabold mt-2">
                    ₹{malikDisplayUpi.toLocaleString("en-IN")}
                  </p>
                  <p className="text-xs text-blue-400 font-semibold mt-1">
                    Direct UPI &amp; Online Payments
                  </p>
                </div>
              </section>

              {selectedOutletMeta && multiCaps.canInspectOutletCustomers ? (
                <section
                  className={`border rounded-3xl p-4 sm:p-6 shadow-xs space-y-4 ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-700/30">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg sm:text-xl font-extrabold break-words">
                          {selectedOutletMeta.title} — Detailed Sales &amp;
                          Customer Orders
                        </h2>
                        <span className="text-xs font-bold bg-orange-500/15 text-orange-300 border border-orange-500/30 px-2.5 py-0.5 rounded-full shrink-0">
                          {selectedOutletMeta.city}
                        </span>
                      </div>
                      <p className="text-xs lg:text-sm text-slate-400 mt-0.5">
                        Customer Name, Mobile Number, Ordered Items, Table No.,
                        and Cash/UPI Payment Details
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowOutletPins((prev) => !prev)}
                        className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition ${
                          isDark
                            ? "bg-[#11192c] hover:bg-[#1b2744] text-slate-200 border border-slate-700"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-800"
                        }`}
                      >
                        {showOutletPins ? (
                          <>
                            <EyeOff className="w-4 h-4" />
                            <span>Hide PINs</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-4 h-4" />
                            <span>Show PINs</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const target =
                            outletsForDisplay.find(
                              (o) => o.id === selectedOutletMeta.id,
                            ) || null;
                          setRemoveOutletError("");
                          setOutletToRemove(target);
                        }}
                        className="bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Remove Outlet</span>
                      </button>
                    </div>
                  </div>

                  <div
                    className={`flex flex-wrap items-center gap-2 text-xs sm:text-sm font-mono border rounded-2xl p-3 ${
                      isDark
                        ? "bg-[#11192c] border-slate-800 text-slate-200"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    }`}
                  >
                    <span className="px-3 py-1 rounded-lg font-bold">
                      Branch PIN:{" "}
                      {showOutletPins
                        ? selectedOutletMeta.owner_pin || "—"
                        : "••••••"}
                    </span>
                    <span className="px-3 py-1 rounded-lg font-bold">
                      Staff PIN:{" "}
                      {showOutletPins
                        ? selectedOutletMeta.staff_pin || "None"
                        : "••••••"}
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={malikBillSearch}
                      onChange={(e) => setMalikBillSearch(e.target.value)}
                      placeholder="Search customer name, mobile number, ordered dish, invoice or UTR..."
                      className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-300 focus:border-orange-500 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 outline-none transition"
                    />
                    {malikBillSearch && (
                      <button
                        type="button"
                        onClick={() => setMalikBillSearch("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {visibleMalikOrders.length === 0 ? (
                    <div
                      className={`py-12 text-center rounded-2xl border border-dashed ${
                        isDark
                          ? "bg-[#11192c] border-slate-700"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <p className="text-xs sm:text-sm font-bold text-slate-400">
                        No orders found for {selectedOutletMeta.title} in this
                        filter.
                      </p>
                    </div>
                  ) : (
                    <div
                      className={`divide-y border rounded-2xl overflow-hidden ${
                        isDark
                          ? "divide-slate-800 border-slate-800 bg-[#11192c]"
                          : "divide-slate-100 border-slate-200 bg-white"
                      }`}
                    >
                      {visibleMalikOrders.map((ord) => {
                        const isOnline = isOnlineMethod(ord.payment_method);
                        return (
                          <div
                            key={ord.id}
                            className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs sm:text-sm transition"
                          >
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold bg-slate-800 text-slate-100 px-2.5 py-0.5 rounded-md">
                                  Table {ord.table_number}
                                </span>

                                <span className="font-extrabold flex items-center gap-1">
                                  <User className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                  {ord.customer_name || "Walk-in Guest"}
                                </span>

                                {ord.customer_phone && (
                                  <span className="font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
                                    <Phone className="w-3.5 h-3.5 shrink-0" />
                                    {ord.customer_phone}
                                  </span>
                                )}

                                <span className="text-xs font-mono font-bold bg-orange-500/15 text-orange-300 border border-orange-500/30 px-2 py-0.5 rounded">
                                  {ord.invoice_number ||
                                    `INV-${ord.id.slice(0, 6).toUpperCase()}`}
                                </span>

                                <span className="text-xs text-slate-400">
                                  {new Date(ord.created_at).toLocaleString(
                                    "en-IN",
                                    {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    },
                                  )}
                                </span>
                              </div>

                              <div
                                className={`border rounded-xl p-2.5 space-y-1 ${
                                  isDark
                                    ? "bg-[#162038] border-slate-800"
                                    : "bg-slate-50 border-slate-200/70"
                                }`}
                              >
                                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                                  Ordered Items
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {ord.order_items?.map((item) => (
                                    <span
                                      key={item.id}
                                      className={`border px-2.5 py-1 rounded-lg text-xs sm:text-sm font-bold ${
                                        isDark
                                          ? "bg-[#11192c] border-slate-700 text-slate-200"
                                          : "bg-white border-slate-200 text-slate-800"
                                      }`}
                                    >
                                      {item.quantity}× {item.item_name} (₹
                                      {item.price * item.quantity})
                                    </span>
                                  ))}
                                </div>
                              </div>

                              {ord.razorpay_payment_id && (
                                <p className="text-xs font-mono text-emerald-400 font-bold break-all">
                                  Payment / UTR Ref: {ord.razorpay_payment_id}
                                </p>
                              )}
                            </div>

                            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0 pt-1 sm:pt-0">
                              <span className="text-base lg:text-lg font-extrabold">
                                ₹
                                {Number(ord.total_amount).toLocaleString(
                                  "en-IN",
                                )}
                              </span>
                              <span
                                className={`uppercase text-xs font-extrabold px-2.5 py-1 rounded-lg border ${
                                  isOnline
                                    ? "bg-blue-500/15 text-blue-300 border-blue-500/30"
                                    : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                }`}
                              >
                                {ord.payment_method || "Cash"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              ) : (
                <section
                  className={`border rounded-3xl p-4 sm:p-6 shadow-xs space-y-4 ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg sm:text-xl font-extrabold">
                        Outlet-Wise Sales Report &amp; Branches
                      </h2>
                      <p className="text-xs lg:text-sm text-slate-400">
                        {multiCaps.canInspectOutletCustomers
                          ? "Select any outlet from the dropdown or click a card for customer & order details"
                          : `Current Tier: ${multiCaps.tierName} • Upgrade to 3 Months+ for per-outlet customer & order drilldown`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowOutletPins((prev) => !prev)}
                        className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition ${
                          isDark
                            ? "bg-[#11192c] hover:bg-[#1b2744] text-slate-200 border border-slate-700"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-800"
                        }`}
                      >
                        {showOutletPins ? (
                          <>
                            <EyeOff className="w-4 h-4" />
                            <span>Hide PINs</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-4 h-4" />
                            <span>Show PINs</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenAddOutletModal}
                        className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Outlet</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {malikOutletReportCards.map((out) => {
                      const hasSale = out.totalSale > 0;
                      return (
                        <div
                          key={out.id}
                          onClick={() => {
                            if (!multiCaps.canInspectOutletCustomers) {
                              openUpgradeForMultiFeature(
                                `Per-outlet customer & order drilldown is available from the 3 Months plan onwards (current: ${multiCaps.tierName}).`,
                              );
                              return;
                            }
                            setSelectedOutletDropdown(out.id);
                          }}
                          className={`border-2 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition cursor-pointer ${
                            hasSale && multiCaps.tierRank >= 4
                              ? isDark
                                ? "border-emerald-500/60 bg-emerald-500/10 hover:border-emerald-400"
                                : "border-emerald-400 bg-emerald-50/40 hover:border-emerald-500 shadow-xs"
                              : isDark
                                ? "border-slate-800 bg-[#11192c]/90 hover:border-orange-500/50"
                                : "border-slate-200 hover:border-orange-300 bg-slate-50/60"
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h3 className="font-extrabold text-sm lg:text-base break-words">
                                    {out.title}
                                  </h3>
                                  {hasSale && multiCaps.tierRank >= 4 && (
                                    <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
                                      Sale Active
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs lg:text-sm text-slate-400 flex items-center gap-1 mt-0.5">
                                  <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                  <span>
                                    {out.city} • {out.total_tables || 10} Tables
                                  </span>
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const target =
                                    outletsForDisplay.find(
                                      (o) => o.id === out.id,
                                    ) || null;
                                  setRemoveOutletError("");
                                  setOutletToRemove(target);
                                }}
                                title="Remove Outlet"
                                className="p-2 rounded-xl text-red-400 hover:bg-red-500/15 border border-red-500/30 shrink-0 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div
                              className={`border rounded-xl p-3 space-y-2 ${
                                isDark
                                  ? "bg-[#162038] border-slate-800"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs lg:text-sm font-bold text-slate-400">
                                  Total Sales ({out.billsCount} bills)
                                </span>
                                <span
                                  className={`text-base lg:text-lg font-extrabold ${
                                    hasSale
                                      ? "text-emerald-400"
                                      : "text-slate-300"
                                  }`}
                                >
                                  ₹{out.totalSale.toLocaleString("en-IN")}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-700/30 text-xs lg:text-sm">
                                <div className="bg-emerald-500/10 rounded-lg px-2.5 py-1.5">
                                  <span className="text-xs font-bold text-emerald-400 block">
                                    Cash
                                  </span>
                                  <span className="font-extrabold">
                                    ₹{out.cashSale.toLocaleString("en-IN")}
                                  </span>
                                </div>

                                <div className="bg-blue-500/10 rounded-lg px-2.5 py-1.5">
                                  <span className="text-xs font-bold text-blue-400 block">
                                    UPI / Online
                                  </span>
                                  <span className="font-extrabold">
                                    ₹{out.upiSale.toLocaleString("en-IN")}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs font-mono pt-1 flex-wrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`border px-2.5 py-1 rounded-lg font-bold ${
                                  isDark
                                    ? "bg-[#162038] border-slate-700 text-slate-300"
                                    : "bg-white border-slate-200 text-slate-700"
                                }`}
                              >
                                Branch PIN:{" "}
                                {showOutletPins
                                  ? out.owner_pin || "—"
                                  : "••••••"}
                              </span>
                              <span
                                className={`border px-2.5 py-1 rounded-lg font-bold ${
                                  isDark
                                    ? "bg-[#162038] border-slate-700 text-slate-300"
                                    : "bg-white border-slate-200 text-slate-700"
                                }`}
                              >
                                Staff PIN:{" "}
                                {showOutletPins
                                  ? out.staff_pin || "None"
                                  : "••••••"}
                              </span>
                            </div>
                            <span className="font-sans text-xs font-extrabold text-orange-500 shrink-0">
                              {multiCaps.canInspectOutletCustomers
                                ? "Details →"
                                : "3M+ Lock"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          ) : (
            /* ==================== BRANCH MANAGER / SINGLE OUTLET VIEW ==================== */
            <>
              {isOwner && !isPaymentConfigured && (
                <section className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-amber-200/70 text-amber-800">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm lg:text-base font-extrabold">
                        Connect Your Merchant UPI ID (0% Fee Direct Payments)
                      </p>
                      <p className="text-xs text-amber-800 mt-0.5">
                        Save your UPI ID so customer payments go straight to
                        your GPay, PhonePe, or Paytm merchant account.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenPaymentSettings}
                    className="bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition"
                  >
                    Add Merchant UPI ID &rarr;
                  </button>
                </section>
              )}

              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={handleOpenSalesModal}
                  className={`p-5 rounded-2xl border-2 shadow-sm text-left transition cursor-pointer group ${
                    isDark
                      ? "bg-[#162038]/90 hover:bg-[#1a2644] border-emerald-500/40 hover:border-emerald-400"
                      : "bg-white hover:bg-emerald-50/40 border-emerald-200 hover:border-emerald-500"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs lg:text-sm font-bold text-slate-400">
                    <span>Today&apos;s Total Sale</span>
                    <span className="flex items-center gap-1 text-emerald-400 font-extrabold">
                      Track Bills{" "}
                      <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 transition" />
                    </span>
                  </div>
                  <p className="text-2xl lg:text-3xl font-extrabold mt-2">
                    ₹{todayRevenue.toLocaleString("en-IN")}
                  </p>
                  <p className="text-xs text-emerald-400 font-semibold mt-1">
                    {todayCompleted.length} Bills Settled Today • Search Invoice
                    / ID
                  </p>
                </button>

                <div
                  className={`p-5 rounded-2xl border shadow-sm ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs lg:text-sm font-bold text-slate-400">
                    <span>Active Tables</span>
                    <Users className="w-4 h-4 text-orange-500" />
                  </div>
                  <p className="text-2xl lg:text-3xl font-extrabold mt-2">
                    {occupiedTablesCount} / {actualTablesCount}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Currently Occupied
                  </p>
                </div>

                <div
                  className={`p-5 rounded-2xl border shadow-sm ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs lg:text-sm font-bold text-slate-400">
                    <span>In Kitchen (Cooking)</span>
                    <ChefHat className="w-4 h-4 text-blue-400" />
                  </div>
                  <p className="text-2xl lg:text-3xl font-extrabold mt-2">
                    {cookingOrdersCount}
                  </p>
                  <p className="text-xs text-blue-400 font-semibold mt-1">
                    Live KOTs Active
                  </p>
                </div>

                <div
                  className={`p-5 rounded-2xl border shadow-sm ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs lg:text-sm font-bold text-slate-400">
                    <span>Ready to Serve</span>
                    <BellRing className="w-4 h-4 text-amber-400" />
                  </div>
                  <p className="text-2xl lg:text-3xl font-extrabold mt-2">
                    {readyToServeCount}
                  </p>
                  <p className="text-xs text-amber-400 font-semibold mt-1">
                    Pickup from Kitchen
                  </p>
                </div>
              </section>

              {readyToServeCount > 0 && (
                <section className="bg-emerald-600 text-white rounded-2xl p-4 sm:p-5 shadow-md flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="bg-white/20 p-2.5 rounded-xl">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-extrabold text-sm lg:text-base">
                        {readyToServeCount} Order
                        {readyToServeCount > 1 ? "s" : ""} Ready in Kitchen!
                      </p>
                      <p className="text-xs sm:text-sm text-emerald-100">
                        Tables:{" "}
                        {Array.from(
                          new Set(
                            activeOrders
                              .filter((o) => o.status === "ready")
                              .map((o) => `Table ${o.table_number}`),
                          ),
                        ).join(", ")}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/kitchen/${session.restaurantId}`}
                    className="bg-white text-emerald-700 font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-sm hover:bg-emerald-50 transition"
                  >
                    Open KDS &rarr;
                  </Link>
                </section>
              )}

              <section
                className={`border rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm ${
                  isDark
                    ? "bg-[#162038]/90 border-slate-800/90"
                    : "bg-white border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div>
                    <h2 className="text-lg sm:text-xl font-extrabold">
                      Live Floor &amp; Table Status
                    </h2>
                    <p className="text-xs lg:text-sm text-slate-400">
                      Click a Free table to take an order; once guests leave,
                      click an Occupied table to mark it Free.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3.5 text-xs font-bold">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-400"></span>{" "}
                      Free
                    </span>
                    <span className="flex items-center gap-1.5 text-amber-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>{" "}
                      Cooking
                    </span>
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>{" "}
                      Ready
                    </span>
                    <span className="flex items-center gap-1.5 text-blue-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>{" "}
                      Dining
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5 sm:gap-4">
                  {tablesArray.map((tableNum) => {
                    const tOrders = activeOrders.filter(
                      (o) => o.table_number === tableNum,
                    );
                    const isOccupied = tOrders.length > 0;
                    const hasReady = tOrders.some((o) => o.status === "ready");
                    const isAllServed =
                      isOccupied && tOrders.every((o) => o.status === "served");
                    const tableSubtotal = getItemsSubtotalForOrders(tOrders);
                    const tableSavedTotal = tOrders.reduce(
                      (s, o) => s + Number(o.total_amount),
                      0,
                    );
                    const tableTotal = computeBillTaxBreakdown(
                      tableSubtotal,
                      gstConfig,
                      tableSavedTotal,
                    ).grandTotal;
                    const totalDishes = tOrders.reduce(
                      (s, o) =>
                        s +
                        (o.order_items?.reduce(
                          (sum, i) => sum + i.quantity,
                          0,
                        ) || 0),
                      0,
                    );
                    const isTableFullyPaid =
                      isOccupied &&
                      tOrders.every((o) => o.payment_status === "paid");
                    const guestName = tOrders[0]?.customer_name;

                    if (!isOccupied) {
                      return (
                        <Link
                          key={tableNum}
                          href={`/order/${session.restaurantId}/${tableNum}`}
                          className={`p-4 rounded-2xl border-2 text-left transition flex flex-col justify-between min-h-[130px] cursor-pointer hover:shadow-md ${
                            isDark
                              ? "bg-[#11192c]/90 border-slate-800 hover:border-orange-500/60"
                              : "bg-slate-50 border-slate-200/80 hover:border-orange-300"
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-extrabold text-sm lg:text-base">
                              Table {tableNum}
                            </span>
                            <span
                              className={`text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                                isDark
                                  ? "bg-slate-800 text-slate-300"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              Free
                            </span>
                          </div>

                          <div className="mt-4 flex items-center justify-between text-slate-400">
                            <span className="text-xs lg:text-sm">
                              Available
                            </span>
                            <span className="text-xs font-bold text-orange-500">
                              + Order
                            </span>
                          </div>
                        </Link>
                      );
                    }

                    return (
                      <button
                        key={tableNum}
                        type="button"
                        onClick={() => openTableModalFor(tableNum, tableTotal)}
                        className={`p-4 rounded-2xl border-2 text-left transition flex flex-col justify-between min-h-[130px] cursor-pointer hover:shadow-md ${
                          isDark
                            ? hasReady
                              ? "bg-emerald-500/15 border-emerald-500 text-white"
                              : isAllServed
                                ? "bg-blue-500/15 border-blue-400 text-white"
                                : "bg-amber-500/15 border-amber-400 text-white"
                            : hasReady
                              ? "bg-emerald-50/80 border-emerald-500 shadow-sm text-slate-900"
                              : isAllServed
                                ? "bg-blue-50/70 border-blue-400 shadow-sm text-slate-900"
                                : "bg-amber-50/70 border-amber-400 shadow-sm text-slate-900"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-extrabold text-sm lg:text-base">
                            Table {tableNum}
                          </span>
                          <span
                            className={`text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                              hasReady
                                ? "bg-emerald-600 text-white"
                                : isAllServed
                                  ? "bg-blue-600 text-white"
                                  : "bg-amber-500 text-white"
                            }`}
                          >
                            {hasReady
                              ? "Ready"
                              : isAllServed
                                ? "Dining"
                                : "Cooking"}
                          </span>
                        </div>

                        <div className="mt-2.5">
                          {guestName && (
                            <p className="text-xs font-extrabold truncate">
                              {guestName}
                            </p>
                          )}
                          <p className="text-xs font-semibold opacity-75">
                            {isAllServed
                              ? "Dining • Clear on Exit"
                              : `${totalDishes} Dish${totalDishes > 1 ? "es" : ""} Running`}
                          </p>
                          <div className="flex items-center justify-between gap-1 mt-1">
                            <p className="text-base lg:text-lg font-extrabold">
                              ₹{tableTotal}
                            </p>
                            {isTableFullyPaid ? (
                              <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-300">
                                PAID ✓
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                                UNPAID
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section
                className={`border rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm ${
                  isDark
                    ? "bg-[#162038]/90 border-slate-800/90"
                    : "bg-white border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-orange-500 shrink-0" />
                    <span>Live Kitchen &amp; Service Queue</span>
                  </h2>
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap shrink-0 ${
                      isDark
                        ? "bg-[#11192c] text-slate-300 border border-slate-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {activeOrders.length} Active
                  </span>
                </div>

                {activeOrders.length === 0 ? (
                  <p className="text-xs sm:text-sm text-slate-400 py-6 text-center">
                    No active orders right now. New orders will appear here
                    live.
                  </p>
                ) : (
                  <div
                    className={`divide-y ${
                      isDark ? "divide-slate-800" : "divide-slate-100"
                    }`}
                  >
                    {activeOrders.map((ord) => {
                      const isPaid = ord.payment_status === "paid";

                      return (
                        <div
                          key={ord.id}
                          className="py-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span
                                className={`inline-block font-extrabold px-2.5 py-0.5 rounded-md ${
                                  isDark
                                    ? "bg-[#11192c] text-slate-200"
                                    : "bg-slate-100 text-slate-900"
                                }`}
                              >
                                Table {ord.table_number}
                              </span>
                              {ord.customer_name && (
                                <span className="font-bold">
                                  {ord.customer_name}
                                  {ord.customer_phone
                                    ? ` (${ord.customer_phone})`
                                    : ""}
                                </span>
                              )}
                              {ord.invoice_number && (
                                <span
                                  className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                                    isDark
                                      ? "bg-[#11192c] text-slate-400"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {ord.invoice_number}
                                </span>
                              )}
                              {isPaid ? (
                                <span className="text-xs font-extrabold uppercase px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 border border-emerald-200">
                                  PAID UPI ✓ (₹{ord.total_amount})
                                </span>
                              ) : (
                                <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                                  UNPAID • ₹{ord.total_amount}
                                </span>
                              )}
                              {ord.razorpay_payment_id && (
                                <span className="text-xs font-mono text-emerald-400 font-bold">
                                  Ref: {ord.razorpay_payment_id}
                                </span>
                              )}
                            </div>
                            <p className="opacity-85 font-medium leading-relaxed break-words">
                              {ord.order_items
                                ?.map((i) => `${i.quantity}× ${i.item_name}`)
                                .join(", ")}
                            </p>
                          </div>

                          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                            <span
                              className={`text-xs font-extrabold uppercase px-2.5 py-1 rounded-full whitespace-nowrap ${
                                ord.status === "ready"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : ord.status === "served"
                                    ? "bg-blue-100 text-blue-700"
                                    : ord.status === "preparing"
                                      ? "bg-purple-100 text-purple-700"
                                      : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {ord.status}
                            </span>

                            {ord.status === "ready" && (
                              <button
                                type="button"
                                onClick={() => handleMarkServed(ord.id)}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-3 py-1.5 rounded-lg transition whitespace-nowrap"
                              >
                                Mark Served ✓
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {isOwner && (
                <section
                  className={`border rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm ${
                    isDark
                      ? "bg-[#162038]/90 border-slate-800/90"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-orange-500 shrink-0" />
                      <span>Recent Settled Bills</span>
                    </h2>
                    <button
                      type="button"
                      onClick={handleOpenSalesModal}
                      className="text-xs sm:text-sm font-extrabold text-orange-500 hover:underline flex items-center gap-1.5 self-start sm:self-auto"
                    >
                      <Search className="w-4 h-4 shrink-0" />
                      <span>
                        Track by Invoice / UTR ID ({completedOrders.length})
                        &rarr;
                      </span>
                    </button>
                  </div>

                  {completedOrders.length === 0 ? (
                    <p className="text-xs sm:text-sm text-slate-400 py-6 text-center">
                      No settled bills yet.
                    </p>
                  ) : (
                    <div
                      className={`divide-y ${
                        isDark ? "divide-slate-800" : "divide-slate-100"
                      }`}
                    >
                      {completedOrders.slice(0, 5).map((ord) => (
                        <div
                          key={ord.id}
                          className="py-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold">
                                Table {ord.table_number}
                              </span>
                              {ord.customer_name && (
                                <span className="font-bold text-slate-400">
                                  - {ord.customer_name}
                                </span>
                              )}
                              {ord.invoice_number && (
                                <span
                                  className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                                    isDark
                                      ? "bg-[#11192c] text-slate-400"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {ord.invoice_number}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-400 mt-0.5 leading-relaxed break-words">
                              {ord.order_items
                                ?.map((i) => `${i.quantity}× ${i.item_name}`)
                                .join(", ")}
                            </p>
                          </div>

                          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-2.5 shrink-0">
                            <span className="font-extrabold text-sm lg:text-base">
                              ₹{ord.total_amount}
                            </span>
                            <span
                              className={`uppercase text-xs font-extrabold px-2.5 py-0.5 rounded ${
                                isOnlineMethod(ord.payment_method)
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {ord.payment_method || "PAID"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {/* GST / CGST Settings Modal (Theme-Aware Dark/Light) */}
      {isOwner && showGstSettingsModal && (
        <div
          onClick={() => !savingGst && setShowGstSettingsModal(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 z-[1022] overscroll-none touch-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border max-h-[90vh] overflow-y-auto overscroll-contain touch-pan-y transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-slate-700/80"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3.5 border-b ${
                isDark ? "border-slate-800" : "border-slate-200"
              }`}
            >
              <div>
                <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <Settings className="w-5 h-5 text-orange-500" />
                  <span>GST &amp; CGST Billing Settings</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Control whether food GST / CGST+SGST applies to bills &amp;
                  receipts
                </p>
              </div>
              <button
                type="button"
                disabled={savingGst}
                onClick={() => setShowGstSettingsModal(false)}
                className={`p-2 rounded-full transition ${
                  isDark
                    ? "hover:bg-slate-800 text-slate-400 hover:text-white"
                    : "hover:bg-slate-100 text-slate-500"
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGstSettings} className="pt-4 space-y-4">
              {isMalikMode && ownerOutlets.length > 1 && (
                <div>
                  <label
                    className={`block text-xs font-bold mb-1.5 ${
                      isDark ? "text-slate-300" : "text-slate-700"
                    }`}
                  >
                    Apply GST Setting To
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGstTargetScope("current")}
                      className={`py-2 px-3 rounded-xl border text-xs font-extrabold transition ${
                        gstTargetScope === "current"
                          ? isDark
                            ? "bg-orange-500/20 border-orange-500 text-orange-300"
                            : "bg-orange-50 border-orange-500 text-orange-700"
                          : isDark
                            ? "bg-[#11192c] border-slate-700 text-slate-300"
                            : "bg-white border-slate-200 text-slate-600"
                      }`}
                    >
                      Current Outlet Only
                    </button>
                    <button
                      type="button"
                      onClick={() => setGstTargetScope("all")}
                      className={`py-2 px-3 rounded-xl border text-xs font-extrabold transition ${
                        gstTargetScope === "all"
                          ? "bg-orange-600 border-orange-600 text-white"
                          : isDark
                            ? "bg-[#11192c] border-slate-700 text-slate-300"
                            : "bg-white border-slate-200 text-slate-600"
                      }`}
                    >
                      All Linked Outlets ({ownerOutlets.length})
                    </button>
                  </div>
                </div>
              )}

              <div
                className={`flex items-center justify-between gap-3 border rounded-2xl p-3.5 ${
                  isDark
                    ? "bg-[#11192c] border-slate-800"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div>
                  <p className="text-xs sm:text-sm font-extrabold">
                    Enable GST / CGST on Bills
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {draftGstEnabled
                      ? "Tax will be calculated & printed on receipts"
                      : "No GST added (0% tax billing)"}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={draftGstEnabled}
                  onClick={() => setDraftGstEnabled((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    draftGstEnabled
                      ? "bg-emerald-600"
                      : isDark
                        ? "bg-slate-700"
                        : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                      draftGstEnabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {draftGstEnabled && (
                <div className="space-y-3">
                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 ${
                        isDark ? "text-slate-300" : "text-slate-700"
                      }`}
                    >
                      Total Food GST Rate (%)
                    </label>
                    <div
                      className={`relative rounded-xl border ${
                        isDark
                          ? "bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500"
                          : "bg-transparent border-slate-200 focus-within:border-orange-500"
                      }`}
                    >
                      <Percent className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="28"
                        value={draftGstRate}
                        onChange={(e) =>
                          handleTotalGstRateChange(e.target.value)
                        }
                        className="rs-modal-input appearance-none bg-transparent w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm font-bold outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? "text-slate-300" : "text-slate-700"
                        }`}
                      >
                        CGST (%)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        max="14"
                        value={draftCgstRate}
                        onChange={(e) =>
                          handleSplitRateChange("cgst", e.target.value)
                        }
                        className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-sm font-bold outline-none ${
                          isDark
                            ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                            : "border-slate-200 focus:border-orange-500"
                        }`}
                      />
                    </div>

                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? "text-slate-300" : "text-slate-700"
                        }`}
                      >
                        SGST (%)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        max="14"
                        value={draftSgstRate}
                        onChange={(e) =>
                          handleSplitRateChange("sgst", e.target.value)
                        }
                        className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-sm font-bold outline-none ${
                          isDark
                            ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                            : "border-slate-200 focus:border-orange-500"
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 ${
                        isDark ? "text-slate-300" : "text-slate-700"
                      }`}
                    >
                      GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={draftGstin}
                      onChange={(e) =>
                        setDraftGstin(e.target.value.toUpperCase())
                      }
                      placeholder="e.g. 08ABCDE1234F1Z5"
                      className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-xs font-mono font-bold uppercase outline-none ${
                        isDark
                          ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                          : "border-slate-200 focus:border-orange-500"
                      }`}
                    />
                  </div>
                </div>
              )}

              {gstSaveMsg && (
                <p
                  className={`text-xs font-bold py-2 px-3 rounded-xl text-center border ${
                    isDark
                      ? "text-emerald-300 bg-emerald-500/15 border-emerald-500/30"
                      : "text-emerald-800 bg-emerald-50 border-emerald-200"
                  }`}
                >
                  {gstSaveMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={savingGst}
                className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold py-3 rounded-xl text-xs sm:text-sm shadow-sm transition cursor-pointer"
              >
                {savingGst ? "Saving GST Settings..." : "Save GST Settings ✓"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Malik-Only Deleted Outlets Archive Modal (Theme-Aware Dark/Light) */}
      {isMalikMode &&
        showDeletedOutletsModal &&
        multiCaps.canViewDeletedArchive &&
        (() => {
          const activeArchived =
            archivedOutlets.find(
              (a) => a.outlet.id === selectedArchivedOutletId,
            ) ||
            archivedOutlets[0] ||
            null;

          const archivedCompletedOrders = (activeArchived?.orders || []).filter(
            (o) => o.status === "completed",
          );
          const archivedSourceOrders =
            archivedCompletedOrders.length > 0
              ? archivedCompletedOrders
              : activeArchived?.orders || [];

          const archivedTotalSale = archivedSourceOrders.reduce(
            (sum, o) => sum + Number(o.total_amount),
            0,
          );
          const archivedCashSale = archivedSourceOrders
            .filter((o) => (o.payment_method || "").toLowerCase() === "cash")
            .reduce((sum, o) => sum + Number(o.total_amount), 0);
          const archivedUpiSale = archivedSourceOrders
            .filter((o) => isOnlineMethod(o.payment_method))
            .reduce((sum, o) => sum + Number(o.total_amount), 0);

          return (
            <div
              onClick={() => setShowDeletedOutletsModal(false)}
              className="fixed inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-[1035] overscroll-none touch-none"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`rounded-3xl max-w-4xl w-full p-4 sm:p-6 shadow-2xl border max-h-[90vh] overflow-y-auto overscroll-contain touch-pan-y transition-colors ${
                  isDark
                    ? "bg-[#162038] text-slate-100 border-slate-700/80"
                    : "bg-white text-slate-900 border-slate-200"
                }`}
              >
                <div
                  className={`flex items-start justify-between gap-2 pb-3.5 border-b ${
                    isDark ? "border-slate-800" : "border-slate-200"
                  }`}
                >
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-extrabold">
                      Deleted Outlets Archive ({archivedOutlets.length})
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Select a deleted outlet to inspect its sales report,
                      customer details, and orders
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDeletedOutletsModal(false)}
                    className={`p-2 rounded-full shrink-0 transition ${
                      isDark
                        ? "hover:bg-slate-800 text-slate-400 hover:text-white"
                        : "hover:bg-slate-100 text-slate-500"
                    }`}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {archivedOutlets.length === 0 ? (
                  <div className="py-14 text-center text-xs sm:text-sm font-semibold text-slate-400">
                    No deleted outlets recorded yet.
                  </div>
                ) : (
                  <div className="pt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    <div className="md:col-span-4 space-y-2 max-h-56 md:max-h-[62vh] overflow-y-auto pr-1">
                      {archivedOutlets.map((rec) => {
                        const isSelected =
                          activeArchived?.outlet.id === rec.outlet.id;
                        const recCompleted = rec.orders.filter(
                          (o) => o.status === "completed",
                        );
                        const listOrders =
                          recCompleted.length > 0 ? recCompleted : rec.orders;
                        const recTotal = listOrders.reduce(
                          (s, o) => s + Number(o.total_amount),
                          0,
                        );

                        return (
                          <button
                            key={rec.outlet.id}
                            type="button"
                            onClick={() =>
                              setSelectedArchivedOutletId(rec.outlet.id)
                            }
                            className={`w-full text-left p-3.5 rounded-2xl border-2 transition ${
                              isSelected
                                ? isDark
                                  ? "border-orange-500 bg-orange-500/15"
                                  : "border-orange-500 bg-orange-50/60"
                                : isDark
                                  ? "border-slate-800 bg-[#11192c] hover:bg-[#1a2644]"
                                  : "border-slate-200 bg-slate-50/70 hover:bg-slate-100"
                            }`}
                          >
                            <p className="text-xs sm:text-sm font-extrabold break-words">
                              {formatOutletTitle(rec.outlet)}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {rec.outlet.city} • Deleted{" "}
                              {new Date(rec.deletedAt).toLocaleDateString(
                                "en-IN",
                                {
                                  day: "2-digit",
                                  month: "short",
                                },
                              )}
                            </p>
                            <p className="text-xs font-extrabold text-emerald-400 mt-1.5">
                              Sales: ₹{recTotal.toLocaleString("en-IN")} (
                              {listOrders.length} orders)
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {activeArchived && (
                      <div
                        className={`md:col-span-8 border rounded-2xl p-3.5 sm:p-4 space-y-4 min-w-0 ${
                          isDark
                            ? "bg-[#11192c] border-slate-800"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div
                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b ${
                            isDark ? "border-slate-800" : "border-slate-200"
                          }`}
                        >
                          <div className="min-w-0">
                            <h4 className="text-sm sm:text-base font-extrabold break-words">
                              {formatOutletTitle(activeArchived.outlet)}
                            </h4>
                            <p className="text-xs text-slate-400">
                              {activeArchived.outlet.city} • Deleted on{" "}
                              {new Date(
                                activeArchived.deletedAt,
                              ).toLocaleString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            <span className="text-xs font-extrabold uppercase px-2.5 py-1 rounded-full bg-red-500/15 text-red-300 border border-red-500/30">
                              Deleted Outlet
                            </span>
                            <button
                              type="button"
                              disabled={
                                restoringOutletId === activeArchived.outlet.id
                              }
                              onClick={() =>
                                handleRestoreOutlet(activeArchived)
                              }
                              className={`text-xs font-extrabold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition ${
                                multiCaps.canRestoreDeletedOutlet
                                  ? "bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white"
                                  : isDark
                                    ? "bg-slate-800 text-slate-400 hover:bg-slate-700"
                                    : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                              }`}
                            >
                              {multiCaps.canRestoreDeletedOutlet ? (
                                <RotateCcw className="w-3.5 h-3.5" />
                              ) : (
                                <Lock className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {restoringOutletId === activeArchived.outlet.id
                                  ? "Restoring..."
                                  : multiCaps.canRestoreDeletedOutlet
                                    ? "Restore Outlet"
                                    : "Restore (Yearly+)"}
                              </span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div
                            className={`border rounded-xl p-3 ${
                              isDark
                                ? "bg-[#162038] border-slate-800"
                                : "bg-white border-slate-200"
                            }`}
                          >
                            <p className="text-xs font-bold text-slate-400">
                              Total Sales
                            </p>
                            <p className="text-base font-extrabold text-emerald-400 mt-0.5">
                              ₹{archivedTotalSale.toLocaleString("en-IN")}
                            </p>
                          </div>
                          <div
                            className={`border rounded-xl p-3 ${
                              isDark
                                ? "bg-[#162038] border-slate-800"
                                : "bg-white border-slate-200"
                            }`}
                          >
                            <p className="text-xs font-bold text-slate-400">
                              Cash
                            </p>
                            <p className="text-base font-extrabold mt-0.5">
                              ₹{archivedCashSale.toLocaleString("en-IN")}
                            </p>
                          </div>
                          <div
                            className={`border rounded-xl p-3 ${
                              isDark
                                ? "bg-[#162038] border-slate-800"
                                : "bg-white border-slate-200"
                            }`}
                          >
                            <p className="text-xs font-bold text-slate-400">
                              UPI / Online
                            </p>
                            <p className="text-base font-extrabold text-blue-400 mt-0.5">
                              ₹{archivedUpiSale.toLocaleString("en-IN")}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {archivedSourceOrders.length === 0 ? (
                            <p
                              className={`text-xs text-slate-400 text-center py-8 rounded-xl border ${
                                isDark
                                  ? "bg-[#162038] border-slate-800"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              No order records found for this deleted outlet.
                            </p>
                          ) : (
                            archivedSourceOrders.map((ord) => (
                              <div
                                key={ord.id}
                                className={`border rounded-xl p-3 text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 ${
                                  isDark
                                    ? "bg-[#162038] border-slate-800"
                                    : "bg-white border-slate-200"
                                }`}
                              >
                                <div className="space-y-1 min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-extrabold">
                                      Table {ord.table_number}
                                    </span>
                                    <span className="font-bold opacity-85">
                                      - {ord.customer_name || "Walk-in Guest"}
                                    </span>
                                    {ord.customer_phone && (
                                      <span className="text-slate-400 font-semibold">
                                        ({ord.customer_phone})
                                      </span>
                                    )}
                                    <span className="text-xs font-mono bg-orange-500/15 text-orange-300 px-1.5 py-0.5 rounded">
                                      {ord.invoice_number ||
                                        `INV-${ord.id.slice(0, 6).toUpperCase()}`}
                                    </span>
                                  </div>
                                  <p className="text-slate-400 break-words">
                                    {ord.order_items
                                      ?.map(
                                        (i) => `${i.quantity}× ${i.item_name}`,
                                      )
                                      .join(", ")}
                                  </p>
                                  {ord.razorpay_payment_id && (
                                    <p className="text-xs font-mono text-emerald-400 font-bold break-all">
                                      Ref: {ord.razorpay_payment_id}
                                    </p>
                                  )}
                                </div>

                                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                                  <p className="font-extrabold text-sm">
                                    ₹
                                    {Number(ord.total_amount).toLocaleString(
                                      "en-IN",
                                    )}
                                  </p>
                                  <span
                                    className={`uppercase text-xs font-extrabold px-2 py-0.5 rounded ${
                                      isDark
                                        ? "bg-slate-800 text-slate-200"
                                        : "bg-slate-100 text-slate-700"
                                    }`}
                                  >
                                    {ord.payment_method || "CASH"}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

      {/* Malik-Only Add Outlet Modal (Theme-Aware Dark/Light) */}
      {isMalikMode && showAddOutletModal && (
        <div
          onClick={() => !addingOutlet && setShowAddOutletModal(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-[1020] overscroll-none touch-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border max-h-[90vh] overflow-y-auto overscroll-contain touch-pan-y transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-slate-700/80"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3.5 border-b ${
                isDark ? "border-slate-800" : "border-slate-200"
              }`}
            >
              <div>
                <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-orange-500" /> Add Linked
                  Outlet
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Plan Limit: {currentOutletCount}/
                  {maxAllowedOutlets === null ? "Unlimited" : maxAllowedOutlets}{" "}
                  outlets used
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddOutletModal(false)}
                className={`p-2 rounded-full transition ${
                  isDark
                    ? "hover:bg-slate-800 text-slate-400 hover:text-white"
                    : "hover:bg-slate-100 text-slate-500"
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateLinkedOutlet}
              className="pt-4 space-y-3.5"
            >
              <div>
                <label
                  className={`block text-xs font-bold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Outlet / Branch Name *
                </label>
                <input
                  type="text"
                  required
                  value={newOutletLabel}
                  onChange={(e) => setNewOutletLabel(e.target.value)}
                  placeholder="e.g. Branch 2 (Malviya Nagar)"
                  className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                    isDark
                      ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                      : "border-slate-200 focus:border-orange-500"
                  }`}
                />
              </div>

              <div>
                <label
                  className={`block text-xs font-bold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={newOutletCity}
                  onChange={(e) => setNewOutletCity(e.target.value)}
                  placeholder="e.g. Jaipur"
                  className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                    isDark
                      ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                      : "border-slate-200 focus:border-orange-500"
                  }`}
                />
              </div>

              <div>
                <label
                  className={`block text-xs font-bold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Number of Tables *
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={newOutletTables || ""}
                  onChange={(e) =>
                    setNewOutletTables(parseInt(e.target.value, 10) || 0)
                  }
                  className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                    isDark
                      ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                      : "border-slate-200 focus:border-orange-500"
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
                    Branch PIN (6-Digit) *
                  </label>
                  <div
                    className={`relative rounded-xl border ${
                      isDark
                        ? "bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500"
                        : "bg-transparent border-slate-200 focus-within:border-orange-500"
                    }`}
                  >
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={newOutletOwnerPin}
                      onChange={(e) =>
                        setNewOutletOwnerPin(
                          e.target.value.replace(/\D/g, "").slice(0, 6),
                        )
                      }
                      placeholder="••••••"
                      className="rs-modal-input appearance-none bg-transparent w-full pl-9 pr-3 py-2.5 rounded-xl text-sm font-bold tracking-widest outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-xs font-bold mb-1 ${
                      isDark ? "text-slate-300" : "text-slate-700"
                    }`}
                  >
                    Staff PIN (Optional)
                  </label>
                  <div
                    className={`relative rounded-xl border ${
                      isDark
                        ? "bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500"
                        : "bg-transparent border-slate-200 focus-within:border-orange-500"
                    }`}
                  >
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={newOutletStaffPin}
                      onChange={(e) =>
                        setNewOutletStaffPin(
                          e.target.value.replace(/\D/g, "").slice(0, 6),
                        )
                      }
                      placeholder="••••••"
                      className="rs-modal-input appearance-none bg-transparent w-full pl-9 pr-3 py-2.5 rounded-xl text-sm font-bold tracking-widest outline-none"
                    />
                  </div>
                </div>
              </div>

              {addOutletError && (
                <p className="text-xs font-bold text-red-400 bg-red-500/15 border border-red-500/30 py-2 px-3 rounded-xl text-center">
                  {addOutletError}
                </p>
              )}

              <button
                type="submit"
                disabled={addingOutlet}
                className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold py-3 rounded-xl text-xs sm:text-sm shadow-sm transition cursor-pointer"
              >
                {addingOutlet ? "Adding Outlet..." : "Create Linked Outlet ✓"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Malik-Only Remove Outlet Confirmation Modal (Theme-Aware Dark/Light) */}
      {isMalikMode && outletToRemove && (
        <div
          onClick={() =>
            removingOutletId !== outletToRemove.id && setOutletToRemove(null)
          }
          className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-[1025] overscroll-none touch-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-sm w-full p-6 shadow-2xl border space-y-4 text-center transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-red-500/40"
                : "bg-white text-slate-900 border-red-200"
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base sm:text-lg font-extrabold">
                Remove Outlet?
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
                Are you sure you want to remove{" "}
                <strong>{formatOutletTitle(outletToRemove)}</strong>?
                {multiCaps.canViewDeletedArchive
                  ? " Its sales and order history will be saved under Deleted Outlets."
                  : " Upgrade to 6 Months+ to archive deleted outlet sales."}
              </p>
            </div>

            {removeOutletError && (
              <p className="text-xs font-bold text-red-400 bg-red-500/15 border border-red-500/30 py-2 px-3 rounded-xl">
                {removeOutletError}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={removingOutletId === outletToRemove.id}
                onClick={() => {
                  setOutletToRemove(null);
                  setRemoveOutletError("");
                }}
                className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-extrabold transition ${
                  isDark
                    ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removingOutletId === outletToRemove.id}
                onClick={handleConfirmRemoveOutlet}
                className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold transition cursor-pointer"
              >
                {removingOutletId === outletToRemove.id
                  ? "Removing..."
                  : "Yes, Remove"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upgrade Plan Modal (Theme-Aware Dark/Light) */}
      {isOwner && showUpgradeModal && !isLifetimePlan && (
        <div
          onClick={() => !subInfo.isExpired && setShowUpgradeModal(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-[1030] overscroll-none touch-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl max-h-[85vh] overflow-y-auto overscroll-contain touch-pan-y border transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-slate-700/80"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div
              className={`flex items-center justify-between pb-4 border-b ${
                isDark ? "border-slate-800" : "border-slate-200"
              }`}
            >
              <div>
                <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <Crown className="w-5 h-5 text-orange-500" /> Activate
                  RestroSync Plan
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Starts today for its full calendar duration upon payment
                </p>
              </div>
              {!subInfo.isExpired && (
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(false)}
                  className={`p-2 rounded-full transition ${
                    isDark
                      ? "hover:bg-slate-800 text-slate-400 hover:text-white"
                      : "hover:bg-slate-100 text-slate-500"
                  }`}
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {upgradeErrorMsg && (
              <div className="mt-3 bg-amber-500/15 border border-amber-500/40 text-amber-200 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                {upgradeErrorMsg}
              </div>
            )}

            <div className="py-4 space-y-2.5">
              {activeUpgradePlans.map((plan) => {
                const isSelected = subInfo.selectedPlan.includes(plan.price);
                const isBelowCurrentOutlets =
                  upgradeModeTab === "multiple" &&
                  plan.maxOutlets !== null &&
                  currentOutletCount > plan.maxOutlets;

                return (
                  <div
                    key={plan.id}
                    className={`p-3.5 rounded-2xl border-2 flex items-center justify-between gap-3 ${
                      isSelected
                        ? isDark
                          ? "border-orange-500 bg-orange-500/15"
                          : "border-orange-500 bg-orange-50/50"
                        : isDark
                          ? "border-slate-800 bg-[#11192c]"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-extrabold text-sm sm:text-base">
                          {plan.name}
                        </p>
                        <span
                          className={`text-xs font-extrabold px-2 py-0.5 rounded-full ${
                            isDark
                              ? "bg-slate-800 text-slate-300"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {plan.tag}
                        </span>
                      </div>
                      <p className="text-base sm:text-lg font-extrabold text-orange-500 mt-0.5">
                        {plan.price}
                      </p>
                      {isBelowCurrentOutlets && (
                        <p className="text-xs font-bold text-red-400 mt-0.5">
                          {currentOutletCount} outlets active (needs ≥{" "}
                          {currentOutletCount} limit)
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={
                        upgradingPlanId === plan.id || isBelowCurrentOutlets
                      }
                      onClick={() =>
                        handleRazorpayPlanUpgrade(plan, upgradeModeTab)
                      }
                      className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition shrink-0 cursor-pointer"
                    >
                      <Crown className="w-4 h-4" />
                      <span>
                        {upgradingPlanId === plan.id
                          ? "Opening..."
                          : "Pay & Activate"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            <div
              className={`pt-3 border-t flex items-center justify-between text-xs text-slate-400 ${
                isDark ? "border-slate-800" : "border-slate-100"
              }`}
            >
              <span>Secured by Razorpay • Instant Activation</span>
              <button
                type="button"
                onClick={handleWhatsAppSupport}
                className="text-emerald-400 font-extrabold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" /> Need Help?
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Setup Modal (Theme-Aware Dark/Light + Transparent Inputs) */}
      {isOwner && !isMalikMode && showPaymentSettingsModal && (
        <div
          onClick={() => setShowPaymentSettingsModal(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-[999]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border max-h-[90vh] overflow-y-auto transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-slate-700/80"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3.5 border-b ${
                isDark ? "border-slate-800" : "border-slate-200"
              }`}
            >
              <div>
                <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-purple-400" /> Restaurant
                  Payment Setup
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  0% Fee • Customer payments go straight to your UPI or bank
                  account
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentSettingsModal(false)}
                className={`p-2 rounded-full transition ${
                  isDark
                    ? "hover:bg-slate-800 text-slate-400 hover:text-white"
                    : "hover:bg-slate-100 text-slate-500"
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSavePaymentSettings}
              className="pt-4 space-y-3.5"
            >
              <div>
                <label
                  className={`block text-xs font-extrabold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Shop / Merchant Display Name *
                </label>
                <input
                  type="text"
                  required
                  value={ownerBankName}
                  onChange={(e) => setOwnerBankName(e.target.value)}
                  placeholder="e.g. Sharma Family Restaurant"
                  className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-xs sm:text-sm font-semibold outline-none ${
                    isDark
                      ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                      : "border-slate-300 focus:border-orange-500"
                  }`}
                />
              </div>

              <div>
                <label
                  className={`block text-xs font-extrabold mb-1 ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  Merchant UPI ID (GPay / PhonePe / Paytm Box) *
                </label>
                <input
                  type="text"
                  required={!ownerRzpKeyId}
                  value={ownerUpiId}
                  onChange={(e) => setOwnerUpiId(e.target.value)}
                  placeholder="e.g. gpay-112233@okbizaxis or paytmqr...@ptys"
                  className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2.5 border rounded-xl text-xs sm:text-sm font-mono font-bold outline-none ${
                    isDark
                      ? "bg-[#11192c]/80 border-emerald-500/60 focus:border-orange-500"
                      : "border-emerald-400 focus:border-orange-500"
                  }`}
                />
                <p className="text-xs text-slate-400 mt-1">
                  Enter the UPI ID from your Google Pay Business, PhonePe
                  Business, or Paytm QR stand.
                </p>
              </div>

              <div
                className={`pt-2 border-t space-y-3 ${
                  isDark ? "border-slate-800" : "border-slate-100"
                }`}
              >
                <p className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                  Optional: Razorpay Keys (For Card / Auto-Webhook)
                </p>

                <div>
                  <label
                    className={`block text-xs font-bold mb-1 ${
                      isDark ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    Razorpay Key ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={ownerRzpKeyId}
                    onChange={(e) => setOwnerRzpKeyId(e.target.value)}
                    placeholder="rzp_live_xxxxxxxxxxxxxx"
                    className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2 border rounded-xl text-xs sm:text-sm font-mono outline-none ${
                      isDark
                        ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                        : "border-slate-200 focus:border-orange-500"
                    }`}
                  />
                </div>

                <div>
                  <label
                    className={`block text-xs font-bold mb-1 ${
                      isDark ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    Razorpay Key Secret (Optional)
                  </label>
                  <input
                    type="password"
                    value={ownerRzpKeySecret}
                    onChange={(e) => setOwnerRzpKeySecret(e.target.value)}
                    placeholder="••••••••••••••••••••••••"
                    className={`rs-modal-input appearance-none bg-transparent w-full px-3.5 py-2 border rounded-xl text-xs sm:text-sm font-mono outline-none ${
                      isDark
                        ? "bg-[#11192c]/80 border-slate-700 focus:border-orange-500"
                        : "border-slate-200 focus:border-orange-500"
                    }`}
                  />
                </div>
              </div>

              {paymentSettingsMsg && (
                <div
                  className={`border px-3.5 py-2.5 rounded-xl text-xs font-bold ${
                    isDark
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                      : "bg-emerald-50 border-emerald-200 text-emerald-800"
                  }`}
                >
                  {paymentSettingsMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={savingPaymentSettings}
                className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold py-3 rounded-xl text-xs sm:text-sm shadow-sm transition cursor-pointer"
              >
                {savingPaymentSettings
                  ? "Saving Details..."
                  : "Save Payment Setup ✓"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Bills & Sales Tracker Modal (Theme-Aware Dark/Light) */}
      {isOwner && !isMalikMode && showSalesModal && (
        <div
          onClick={() => {
            setExpandedSalesOrderId(null);
            setShowSalesModal(false);
          }}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 z-[999]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden border transition-colors ${
              isDark
                ? "bg-[#162038] text-slate-100 border-slate-700/80"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div
              className={`flex items-start justify-between gap-2 pb-3 border-b shrink-0 ${
                isDark ? "border-slate-800" : "border-slate-200"
              }`}
            >
              <div>
                <h3 className="text-base sm:text-lg font-extrabold">
                  Bills, Invoice Tracker &amp; Sales History
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {session.restaurantName} • Tap any bill row to view full GST
                  &amp; item breakdown
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setExpandedSalesOrderId(null);
                  setShowSalesModal(false);
                }}
                className={`p-2 rounded-full shrink-0 transition ${
                  isDark
                    ? "bg-[#11192c] hover:bg-slate-800 text-slate-300"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                }`}
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            <div className="pt-3 shrink-0">
              <div
                className={`relative rounded-xl border transition ${
                  isDark
                    ? "bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500"
                    : "bg-transparent border-slate-300 focus-within:border-orange-500"
                }`}
              >
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={billSearchQuery}
                  onChange={(e) => setBillSearchQuery(e.target.value)}
                  placeholder="Search Invoice (INV-...), Bill No, UTR / Ref ID, Name or Phone..."
                  className="rs-modal-input appearance-none bg-transparent w-full pl-10 pr-8 py-2.5 rounded-xl text-xs sm:text-sm font-semibold outline-none"
                />
                {billSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setBillSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-orange-400"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {!cleanSearch && (
              <div className="flex items-center gap-2 pt-3 overflow-x-auto pb-1 shrink-0 no-scrollbar">
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "7days", label: "Last 7 Days" },
                    { id: "all", label: "All Time" },
                    { id: "custom", label: "Custom Date" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSalesFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      salesFilter === tab.id
                        ? "bg-orange-600 text-white shadow-sm"
                        : isDark
                          ? "bg-[#11192c] text-slate-300 hover:bg-[#1a2644]"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {tab.id === "custom" && (
                      <Calendar className="w-3.5 h-3.5" />
                    )}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>
            )}

            {!cleanSearch && salesFilter === "custom" && (
              <div
                className={`mt-3 p-3 border rounded-2xl grid grid-cols-2 gap-2.5 shrink-0 ${
                  isDark
                    ? "bg-[#11192c] border-slate-800"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    max={customToDate || todayIso}
                    value={customFromDate}
                    onChange={(e) => setCustomFromDate(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 focus:border-orange-500 rounded-xl text-xs font-bold text-slate-800 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    min={customFromDate}
                    max={todayIso}
                    value={customToDate}
                    onChange={(e) => setCustomToDate(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 focus:border-orange-500 rounded-xl text-xs font-bold text-slate-800 outline-none"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 my-3 shrink-0">
              <div
                className={`col-span-2 sm:col-span-1 border p-3 rounded-2xl flex sm:block items-center justify-between ${
                  isDark
                    ? "bg-emerald-500/10 border-emerald-500/30"
                    : "bg-emerald-50 border-emerald-200"
                }`}
              >
                <div>
                  <p className="text-xs font-bold text-emerald-400">
                    {cleanSearch ? "Matched Amount" : "Total Revenue"}
                  </p>
                  <p className="text-xl font-extrabold mt-0.5">
                    ₹{filteredTotalSales.toLocaleString("en-IN")}
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-400 px-2.5 py-1 rounded-full sm:p-0 sm:mt-0.5 inline-block">
                  {filteredSalesOrders.length} Bills
                </span>
              </div>

              <div
                className={`border p-3 rounded-2xl ${
                  isDark
                    ? "bg-[#11192c] border-slate-800"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <p className="text-xs font-bold text-slate-400 flex items-center gap-1">
                  <Banknote className="w-3.5 h-3.5 text-emerald-400" /> Cash
                </p>
                <p className="text-base sm:text-xl font-extrabold mt-0.5">
                  ₹{filteredCashSales.toLocaleString("en-IN")}
                </p>
              </div>

              <div
                className={`border p-3 rounded-2xl ${
                  isDark
                    ? "bg-[#11192c] border-slate-800"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <p className="text-xs font-bold text-slate-400 flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5 text-blue-400" /> Online /
                  Split
                </p>
                <p className="text-base sm:text-xl font-extrabold mt-0.5">
                  ₹{filteredUpiSales.toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            <div
              className={`flex-1 overflow-y-auto overscroll-contain divide-y border-t pr-1 pb-2 ${
                isDark
                  ? "divide-slate-800 border-slate-800"
                  : "divide-slate-100 border-slate-100"
              }`}
            >
              {filteredSalesOrders.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-400 text-center py-10">
                  No matching bills or invoices found.
                </p>
              ) : (
                filteredSalesOrders.map((ord) => {
                  const isExpanded = expandedSalesOrderId === ord.id;
                  const rowSubtotal = getItemsSubtotalForOrders([ord]);
                  const rowTax = computeBillTaxBreakdown(
                    rowSubtotal,
                    gstConfig,
                    Number(ord.total_amount),
                  );

                  return (
                    <div
                      key={ord.id}
                      onClick={() =>
                        setExpandedSalesOrderId(isExpanded ? null : ord.id)
                      }
                      className={`py-3 px-2.5 rounded-xl cursor-pointer transition text-xs sm:text-sm ${
                        isExpanded
                          ? isDark
                            ? "bg-orange-500/10 border border-orange-500/30 my-1"
                            : "bg-orange-50/50 border border-orange-200/80 my-1"
                          : isDark
                            ? "hover:bg-[#11192c]"
                            : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold">
                              Table {ord.table_number}
                            </span>
                            <span className="text-xs font-mono font-extrabold bg-orange-500/15 text-orange-300 border border-orange-500/30 px-2 py-0.5 rounded">
                              {ord.invoice_number ||
                                `INV-${ord.id.slice(0, 6).toUpperCase()}`}
                            </span>
                            <span
                              className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                                isDark
                                  ? "bg-[#11192c] text-slate-400"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              BILL-{ord.id.slice(0, 6).toUpperCase()}
                            </span>
                            <span className="text-xs text-slate-400">
                              {new Date(ord.created_at).toLocaleString(
                                "en-IN",
                                {
                                  day: "2-digit",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )}
                            </span>
                          </div>

                          {(ord.customer_name || ord.customer_phone) && (
                            <p className="text-xs font-bold opacity-85 flex flex-wrap items-center gap-2">
                              {ord.customer_name && (
                                <span className="flex items-center gap-1">
                                  <User className="w-3.5 h-3.5 text-slate-400" />{" "}
                                  {ord.customer_name}
                                </span>
                              )}
                              {ord.customer_phone && (
                                <span className="flex items-center gap-1">
                                  <Phone className="w-3.5 h-3.5 text-slate-400" />{" "}
                                  {ord.customer_phone}
                                </span>
                              )}
                            </p>
                          )}

                          {ord.razorpay_payment_id && (
                            <p className="text-xs font-mono text-emerald-400 font-bold">
                              Payment / UTR Ref: {ord.razorpay_payment_id}
                            </p>
                          )}

                          <p className="text-slate-400 leading-relaxed break-words">
                            {ord.order_items
                              ?.map((i) => `${i.quantity}× ${i.item_name}`)
                              .join(", ")}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-extrabold text-sm lg:text-base">
                            ₹{Number(ord.total_amount).toLocaleString("en-IN")}
                          </span>
                          <div className="flex items-center gap-1">
                            <span
                              className={`uppercase text-xs font-extrabold px-2 py-0.5 rounded-md ${
                                isOnlineMethod(ord.payment_method)
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {ord.payment_method || "CASH"}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                        </div>
                      </div>

                      {isExpanded && (
                        <div
                          className={`mt-3 pt-3 border-t rounded-xl p-3.5 space-y-2.5 text-xs sm:text-[13px] ${
                            isDark
                              ? "border-orange-500/30 bg-[#11192c] text-slate-200"
                              : "border-orange-200/70 bg-white text-slate-700"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold uppercase tracking-wider text-slate-400">
                              Bill &amp; Tax Breakdown
                            </span>
                            <span className="font-bold text-slate-400">
                              Status: {ord.status.toUpperCase()}
                            </span>
                          </div>

                          {gstConfig.gstEnabled && gstConfig.gstin && (
                            <div className="flex justify-between">
                              <span className="text-slate-400">GSTIN</span>
                              <span className="font-mono font-bold">
                                {gstConfig.gstin}
                              </span>
                            </div>
                          )}

                          <div
                            className={`space-y-1 border-y py-2 ${
                              isDark ? "border-slate-800" : "border-slate-100"
                            }`}
                          >
                            {(ord.order_items || []).map((it) => (
                              <div key={it.id} className="flex justify-between">
                                <span>
                                  <strong>{it.quantity}×</strong> {it.item_name}{" "}
                                  <span className="text-slate-400">
                                    (@ ₹{it.price})
                                  </span>
                                </span>
                                <span className="font-bold">
                                  ₹
                                  {(
                                    Number(it.price) * Number(it.quantity)
                                  ).toLocaleString("en-IN")}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="space-y-1">
                            <div className="flex justify-between">
                              <span className="text-slate-400">
                                Items Subtotal
                              </span>
                              <span className="font-bold">
                                ₹{rowTax.subtotal.toLocaleString("en-IN")}
                              </span>
                            </div>

                            {rowTax.hasAppliedTax ? (
                              <>
                                <div className="flex justify-between">
                                  <span className="text-slate-400">
                                    CGST ({rowTax.cgstRate}%)
                                  </span>
                                  <span className="font-bold">
                                    ₹{rowTax.cgstAmount.toLocaleString("en-IN")}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-400">
                                    SGST ({rowTax.sgstRate}%)
                                  </span>
                                  <span className="font-bold">
                                    ₹{rowTax.sgstAmount.toLocaleString("en-IN")}
                                  </span>
                                </div>
                                <div className="flex justify-between text-emerald-400 font-bold">
                                  <span>Total GST Applied</span>
                                  <span>
                                    ₹
                                    {rowTax.totalGstAmount.toLocaleString(
                                      "en-IN",
                                    )}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <div className="flex justify-between text-slate-400">
                                <span>GST</span>
                                <span className="font-bold">₹0 (GST OFF)</span>
                              </div>
                            )}

                            {Math.abs(rowTax.roundOffAmount) >= 0.01 && (
                              <div className="flex justify-between text-slate-400">
                                <span>Round-Off</span>
                                <span className="font-bold">
                                  {rowTax.roundOffAmount > 0
                                    ? `+₹${rowTax.roundOffAmount.toFixed(2)}`
                                    : `-₹${Math.abs(rowTax.roundOffAmount).toFixed(2)}`}
                                </span>
                              </div>
                            )}

                            <div
                              className={`flex justify-between text-sm sm:text-[15px] font-extrabold pt-1.5 border-t ${
                                isDark ? "border-slate-800" : "border-slate-100"
                              }`}
                            >
                              <span>Grand Total</span>
                              <span>
                                ₹
                                {Number(ord.total_amount).toLocaleString(
                                  "en-IN",
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Table Bill Modal (Theme-Aware Dark/Light + Transparent Inputs) */}
      {selectedTableModal !== null && (
        <div
          onClick={closeTableModal}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-[999]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden border transition-colors ${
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
                <h3 className="text-lg font-extrabold">
                  Table {selectedTableModal}
                </h3>
                <p className="text-xs text-slate-400">
                  {primaryTableGuest ? `${primaryTableGuest} • ` : ""}
                  {modalTableOrders.length} KOT(s) running
                </p>
              </div>
              <button
                type="button"
                onClick={closeTableModal}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg transition ${
                  isDark
                    ? "bg-[#11192c] text-slate-300 hover:bg-slate-800"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Close
              </button>
            </div>

            <div className="pt-4 shrink-0">
              <Link
                href={`/order/${session.restaurantId}/${selectedTableModal}`}
                className="w-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold py-3 rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Add More Items to Table {selectedTableModal}</span>
              </Link>
            </div>

            {modalTableOrders.length === 0 ? (
              <div className="py-8 text-center text-xs sm:text-sm text-slate-400">
                No active orders on this table right now.
              </div>
            ) : (
              <div className="py-4 space-y-4 overflow-y-auto overscroll-contain flex-1">
                <div
                  className={`border rounded-2xl p-3.5 space-y-2.5 ${
                    isDark
                      ? "bg-[#11192c] border-slate-800"
                      : "bg-orange-50/70 border-orange-200"
                  }`}
                >
                  <div
                    className={`flex items-center justify-between border-b pb-1.5 ${
                      isDark ? "border-slate-800" : "border-orange-200/70"
                    }`}
                  >
                    <span className="text-xs font-extrabold uppercase tracking-wider text-orange-400">
                      Consolidated Table Bill
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      {consolidatedTableItems.reduce(
                        (s, i) => s + i.quantity,
                        0,
                      )}{" "}
                      Items
                    </span>
                  </div>

                  <div className="space-y-2">
                    {consolidatedTableItems.map((item) => {
                      const isEditing = editingItemKey === item.key;

                      return (
                        <div
                          key={item.key}
                          className={`rounded-xl p-2.5 border space-y-2 ${
                            isDark
                              ? "bg-[#162038] border-slate-800"
                              : "bg-white/80 border-orange-200/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <div className="min-w-0 flex-1">
                              <span>
                                <strong>{item.quantity}×</strong>{" "}
                                {item.item_name}
                                <span className="text-xs text-slate-400 ml-1">
                                  (@ ₹{item.price})
                                </span>
                                {item.notes.length > 0 && (
                                  <span className="text-xs text-orange-400 ml-1">
                                    ({item.notes.join(", ")})
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-extrabold">
                                ₹{item.price * item.quantity}
                              </span>
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditing
                                      ? setEditingItemKey(null)
                                      : startEditingBillItem(item)
                                  }
                                  className={`p-1.5 rounded-lg transition ${
                                    isDark
                                      ? "bg-[#11192c] hover:bg-orange-500/20 text-slate-300 hover:text-orange-300"
                                      : "bg-slate-100 hover:bg-orange-100 text-slate-700 hover:text-orange-700"
                                  }`}
                                  title="Edit item qty / price"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {isEditing && (
                            <div
                              className={`pt-2 border-t space-y-2 text-xs ${
                                isDark ? "border-slate-800" : "border-slate-100"
                              }`}
                            >
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-xs font-bold text-slate-400 mb-0.5">
                                    Qty (0 = Remove)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={editQty}
                                    onChange={(e) => setEditQty(e.target.value)}
                                    className={`rs-modal-input appearance-none bg-transparent w-full px-2.5 py-1.5 border rounded-lg text-xs font-bold outline-none ${
                                      isDark
                                        ? "border-slate-700 focus:border-orange-500"
                                        : "border-slate-300 focus:border-orange-500"
                                    }`}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-bold text-slate-400 mb-0.5">
                                    Unit Price (₹)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.5"
                                    value={editPrice}
                                    onChange={(e) =>
                                      setEditPrice(e.target.value)
                                    }
                                    className={`rs-modal-input appearance-none bg-transparent w-full px-2.5 py-1.5 border rounded-lg text-xs font-bold outline-none ${
                                      isDark
                                        ? "border-slate-700 focus:border-orange-500"
                                        : "border-slate-300 focus:border-orange-500"
                                    }`}
                                  />
                                </div>
                              </div>

                              <input
                                type="text"
                                value={editNote}
                                onChange={(e) => setEditNote(e.target.value)}
                                placeholder="Item note (optional)..."
                                className={`rs-modal-input appearance-none bg-transparent w-full px-2.5 py-1.5 border rounded-lg text-xs outline-none ${
                                  isDark
                                    ? "border-slate-700 focus:border-orange-500"
                                    : "border-slate-300 focus:border-orange-500"
                                }`}
                              />

                              {itemEditError && (
                                <p className="text-xs font-bold text-red-400">
                                  {itemEditError}
                                </p>
                              )}

                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={savingItemEdit}
                                  onClick={() => setEditingItemKey(null)}
                                  className={`px-2.5 py-1 rounded-lg font-bold text-xs ${
                                    isDark
                                      ? "bg-slate-800 text-slate-300"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={savingItemEdit}
                                  onClick={() =>
                                    handleSaveEditedBillItem(
                                      selectedTableModal,
                                      item,
                                    )
                                  }
                                  className="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold text-xs"
                                >
                                  {savingItemEdit ? "Saving..." : "Save Item ✓"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400 px-1">
                    Kitchen KOT Status ({modalTableOrders.length})
                  </p>

                  {modalTableOrders.map((ord, index) => {
                    const isPaid = ord.payment_status === "paid";

                    return (
                      <div
                        key={ord.id}
                        className={`border p-3 rounded-xl flex items-center justify-between gap-2 text-xs ${
                          isDark
                            ? "bg-[#11192c] border-slate-800"
                            : "bg-slate-50 border-slate-200/80"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold">
                              KOT #{modalTableOrders.length - index}
                            </span>
                            {ord.invoice_number && (
                              <span className="text-xs font-mono text-slate-400">
                                ({ord.invoice_number})
                              </span>
                            )}
                            {isPaid && (
                              <span className="text-xs font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                                Paid ✓
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 truncate mt-0.5">
                            {ord.order_items
                              ?.map((i) => `${i.quantity}× ${i.item_name}`)
                              .join(", ")}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-xs font-extrabold uppercase px-2 py-0.5 rounded-full flex items-center gap-1 ${
                              ord.status === "ready"
                                ? "bg-emerald-100 text-emerald-700"
                                : ord.status === "served"
                                  ? "bg-blue-100 text-blue-700"
                                  : ord.status === "preparing"
                                    ? "bg-purple-100 text-purple-700"
                                    : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {ord.status === "ready" ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" /> Ready
                              </>
                            ) : ord.status === "served" ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" /> Served
                              </>
                            ) : ord.status === "preparing" ? (
                              <>
                                <ChefHat className="w-3 h-3" /> Cooking
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3" /> Pending
                              </>
                            )}
                          </span>

                          {ord.status === "ready" && (
                            <button
                              type="button"
                              onClick={() => handleMarkServed(ord.id)}
                              className="text-xs font-extrabold bg-emerald-600 text-white px-2.5 py-1 rounded-lg hover:bg-emerald-700 transition"
                            >
                              Serve ✓
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {modalTableOrders.length > 0 && (
              <div
                className={`pt-3 border-t space-y-2.5 shrink-0 ${
                  isDark ? "border-slate-800" : "border-slate-200"
                }`}
              >
                {gstConfig.gstEnabled && (
                  <>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Items Subtotal</span>
                      <span className="font-bold">₹{modalTableSubtotal}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>CGST ({gstConfig.cgstRate}%)</span>
                      <span className="font-bold">
                        ₹{modalTaxBreakdown.cgstAmount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>SGST ({gstConfig.sgstRate}%)</span>
                      <span className="font-bold">
                        ₹{modalTaxBreakdown.sgstAmount}
                      </span>
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between font-extrabold text-base sm:text-lg pt-1">
                  <span>Total Table Bill</span>
                  <span>₹{modalTableTotal}</span>
                </div>

                {isModalTableFullyPaid ? (
                  <div className="space-y-2.5 pt-1">
                    <div
                      className={`border rounded-xl p-2.5 text-center text-xs font-extrabold ${
                        isDark
                          ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                          : "bg-emerald-50 border-emerald-300 text-emerald-800"
                      }`}
                    >
                      ✓ UPI Payment Marked Paid • Clear table only after guest
                      leaves
                    </div>
                    <button
                      type="button"
                      disabled={settling}
                      onClick={() =>
                        handleSettleTable(selectedTableModal, "upi")
                      }
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white font-extrabold py-3 rounded-xl text-xs sm:text-sm transition cursor-pointer"
                    >
                      {settling
                        ? "Clearing Table..."
                        : "Guest Left • Free Table ✓"}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={settling}
                        onClick={() =>
                          handleSettleTable(selectedTableModal, "cash")
                        }
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Banknote className="w-4 h-4" />
                        <span>Cash ₹{modalTableTotal}</span>
                      </button>

                      <button
                        type="button"
                        disabled={settling}
                        onClick={() =>
                          handleSettleTable(selectedTableModal, "upi")
                        }
                        className="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-extrabold py-2.5 rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Smartphone className="w-4 h-4" />
                        <span>UPI ₹{modalTableTotal}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={settling}
                        onClick={() =>
                          handleSettleTable(selectedTableModal, "card")
                        }
                        className="bg-blue-600 hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>Card ₹{modalTableTotal}</span>
                      </button>

                      <button
                        type="button"
                        disabled={settling}
                        onClick={() => {
                          const nextOpen = !showSplitPanel;
                          setShowSplitPanel(nextOpen);
                          setSplitError(null);
                          if (nextOpen) {
                            const halfO =
                              Math.round((modalTableTotal / 2) * 100) / 100;
                            const halfC =
                              Math.round((modalTableTotal - halfO) * 100) / 100;
                            setSplitOnlineAmount(String(halfO));
                            setSplitCashAmount(String(halfC));
                          }
                        }}
                        className={`font-extrabold py-2.5 rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-1 border cursor-pointer ${
                          showSplitPanel
                            ? "bg-orange-600 text-white border-orange-600"
                            : isDark
                              ? "bg-[#11192c] hover:bg-[#1a2644] text-orange-300 border-orange-500/40"
                              : "bg-orange-50 hover:bg-orange-100 text-orange-800 border-orange-300"
                        }`}
                      >
                        <Split className="w-4 h-4" />
                        <span>Split (Half+Half)</span>
                      </button>
                    </div>

                    {showSplitPanel && (
                      <div
                        className={`border rounded-2xl p-3 space-y-2.5 text-xs ${
                          isDark
                            ? "bg-[#11192c] border-slate-800"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold">
                            Split Payment (Online + Cash)
                          </span>
                          <div className="flex items-center gap-1">
                            {(["upi", "card"] as const).map((ch) => (
                              <button
                                key={ch}
                                type="button"
                                onClick={() => setSplitOnlineChannel(ch)}
                                className={`px-2 py-0.5 rounded-md text-xs font-extrabold uppercase border ${
                                  splitOnlineChannel === ch
                                    ? "bg-orange-600 text-white border-orange-600"
                                    : isDark
                                      ? "bg-[#162038] text-slate-300 border-slate-700"
                                      : "bg-white text-slate-600 border-slate-200"
                                }`}
                              >
                                {ch}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-bold text-blue-400 mb-0.5">
                              Online ({splitOnlineChannel.toUpperCase()}) ₹
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={splitOnlineAmount}
                              onChange={(e) =>
                                handleSplitOnlineChange(
                                  e.target.value,
                                  modalTableTotal,
                                )
                              }
                              className="rs-modal-input appearance-none bg-transparent w-full px-2.5 py-1.5 border border-blue-400 rounded-lg text-xs font-extrabold outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-emerald-400 mb-0.5">
                              Offline (Cash) ₹
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={splitCashAmount}
                              onChange={(e) =>
                                handleSplitCashChange(
                                  e.target.value,
                                  modalTableTotal,
                                )
                              }
                              className="rs-modal-input appearance-none bg-transparent w-full px-2.5 py-1.5 border border-emerald-400 rounded-lg text-xs font-extrabold outline-none"
                            />
                          </div>
                        </div>

                        {splitError && (
                          <p className="text-xs font-bold text-red-400">
                            {splitError}
                          </p>
                        )}

                        <button
                          type="button"
                          disabled={settling}
                          onClick={() =>
                            handleSettleTable(selectedTableModal, "split", {
                              onlineAmt: parseFloat(splitOnlineAmount) || 0,
                              cashAmt: parseFloat(splitCashAmount) || 0,
                              onlineChannel: splitOnlineChannel,
                            })
                          }
                          className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold py-2.5 rounded-xl text-xs transition cursor-pointer"
                        >
                          {settling
                            ? "Settling Split Bill..."
                            : `Confirm Split (₹${
                                parseFloat(splitOnlineAmount) || 0
                              } Online + ₹${
                                parseFloat(splitCashAmount) || 0
                              } Cash)`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Stock Modal (Theme-Aware Dark/Light) */}
      {showStockModal && (
        <div
          onClick={() => setShowStockModal(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-[999]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden border transition-colors ${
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
                <h3 className="text-lg font-extrabold">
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
              className={`flex-1 overflow-y-auto overscroll-contain py-3 divide-y ${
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

      <SessionReplacedDialog
        open={sessionReplaced}
        role="owner"
        onStayLoggedIn={async () => {
          if (!session?.restaurantId) return;
          await stayLoggedInHere(session.restaurantId, "owner");
          setSessionReplaced(false);
          fetchDashboardData();
        }}
        onComplete={async () => {
          if (session?.restaurantId) {
            await releaseRoleSessionIfOwner(session.restaurantId, "owner");
            clearLocalSessionToken(session.restaurantId, "owner");
          }
          localStorage.removeItem("restro_session");
          localStorage.removeItem(MALIK_VAULT_UNLOCKED_KEY);
          window.location.replace("/");
        }}
      />
    </div>
  );
}