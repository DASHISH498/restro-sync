'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  UtensilsCrossed,
  Search,
  ShoppingBag,
  Plus,
  Minus,
  X,
  CheckCircle2,
  MessageSquarePlus,
  BookOpen,
  Flame,
  MapPin,
  ShieldCheck,
  User,
  Phone,
  Printer,
  AlertCircle,
  Sun,
  Moon,
} from 'lucide-react';

interface RestaurantInfo {
  id: string;
  name: string;
  city: string;
  outlet_mode?: 'single' | 'multiple' | string | null;
  outlet_label?: string | null;
  upi_id?: string | null;
  bank_account_name?: string | null;
  razorpay_key_id?: string | null;
  gst_enabled?: boolean | null;
  gst_rate?: number | null;
  cgst_rate?: number | null;
  sgst_rate?: number | null;
  gstin?: string | null;
}

interface GstConfig {
  gstEnabled: boolean;
  gstRate: number;
  cgstRate: number;
  sgstRate: number;
  gstin: string;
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

interface CartItem {
  menuItem: MenuItem;
  quantity: number;
  notes: string;
}

interface ActiveOrder {
  id: string;
  status: 'pending' | 'preparing' | 'ready' | 'served' | 'completed';
  total_amount: number;
  payment_status?: string;
  payment_method?: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  invoice_number?: string | null;
  razorpay_payment_id?: string | null;
  created_at: string;
  order_items: {
    id: string;
    item_name: string;
    quantity: number;
    price: number;
  }[];
}

type UiThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'restrosync_ui_theme';

function generateInvoiceNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INV-${y}${m}${d}-${rand}`;
}

function getShortBillNumber(orderId: string): string {
  return `BILL-${orderId.slice(0, 6).toUpperCase()}`;
}

function getGstStorageKey(restaurantId: string): string {
  return `restro_gst_config_${restaurantId}`;
}

function computeBillTaxBreakdown(subtotal: number, cfg: GstConfig) {
  const cleanSubtotal = Math.max(0, Number(subtotal) || 0);
  if (!cfg.gstEnabled) {
    return {
      subtotal: cleanSubtotal,
      cgstAmount: 0,
      sgstAmount: 0,
      totalGstAmount: 0,
      grandTotal: cleanSubtotal,
    };
  }

  const effectiveGstRate =
    Number(cfg.gstRate) > 0
      ? Number(cfg.gstRate)
      : Number(cfg.cgstRate || 0) + Number(cfg.sgstRate || 0);

  const halfRate = effectiveGstRate / 2;
  const cgstRate = Number(cfg.cgstRate) >= 0 ? Number(cfg.cgstRate) : halfRate;
  const sgstRate = Number(cfg.sgstRate) >= 0 ? Number(cfg.sgstRate) : halfRate;

  const cgstAmount = Math.round(((cleanSubtotal * cgstRate) / 100) * 100) / 100;
  const sgstAmount = Math.round(((cleanSubtotal * sgstRate) / 100) * 100) / 100;
  const totalGstAmount =
    Math.round(((cleanSubtotal * effectiveGstRate) / 100) * 100) / 100;
  const grandTotal =
    Math.round((cleanSubtotal + totalGstAmount) * 100) / 100;

  return {
    subtotal: cleanSubtotal,
    cgstAmount,
    sgstAmount,
    totalGstAmount,
    grandTotal,
  };
}

function CustomerOrderContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const restaurantId = params?.restaurantId as string;
  const tableNumber = Number(params?.tableNumber);

  const [uiTheme, setUiTheme] = useState<UiThemeMode>('dark');
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [gstConfig, setGstConfig] = useState<GstConfig>({
    gstEnabled: false,
    gstRate: 5,
    cgstRate: 2.5,
    sgstRate: 2.5,
    gstin: '',
  });
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasStaffSession, setHasStaffSession] = useState(false);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Customer Details (Mandatory for QR Order)
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Cart & Checkout States
  const [cart, setCart] = useState<Record<string, CartItem>>({});
  const [showCartModal, setShowCartModal] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderSuccessToast, setOrderSuccessToast] = useState(false);

  // Printable Digital Receipt Modal
  const [receiptOrder, setReceiptOrder] = useState<ActiveOrder | null>(null);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setUiTheme(savedTheme);
        document.documentElement.setAttribute('data-theme', savedTheme);
      }
    } catch {
      // Ignore storage read error
    }
  }, []);

  const handleToggleTheme = (nextTheme?: UiThemeMode) => {
    setUiTheme((prev) => {
      const target: UiThemeMode =
        nextTheme ?? (prev === 'dark' ? 'light' : 'dark');
      try {
        localStorage.setItem(THEME_STORAGE_KEY, target);
        document.documentElement.setAttribute('data-theme', target);
      } catch {
        // Ignore storage write error
      }
      return target;
    });
  };

  const isDark = uiTheme === 'dark';

  useEffect(() => {
    const isStaffUrl =
      searchParams?.get('staff') === '1' ||
      searchParams?.get('mode') === 'staff';
    const isStaffFlag =
      sessionStorage.getItem('restro_staff_mode') === 'true' ||
      localStorage.getItem('restro_staff_mode') === 'true';

    setHasStaffSession(Boolean(isStaffUrl || isStaffFlag));

    const savedCust = sessionStorage.getItem('restro_customer_info');
    if (savedCust) {
      try {
        const parsed = JSON.parse(savedCust);
        if (parsed.name) setCustomerName(parsed.name);
        if (parsed.phone) setCustomerPhone(parsed.phone);
      } catch {
        // Ignore parse error
      }
    }
  }, [searchParams]);

  const fetchPageData = useCallback(async () => {
    if (!restaurantId) {
      setLoading(false);
      return;
    }

    let localFallbackGst: GstConfig = {
      gstEnabled: false,
      gstRate: 5,
      cgstRate: 2.5,
      sgstRate: 2.5,
      gstin: '',
    };

    try {
      const rawGst = localStorage.getItem(getGstStorageKey(restaurantId));
      if (rawGst) {
        const parsedGst = JSON.parse(rawGst) as Partial<GstConfig>;
        localFallbackGst = {
          gstEnabled: Boolean(parsedGst.gstEnabled),
          gstRate: Number(parsedGst.gstRate ?? 5),
          cgstRate: Number(parsedGst.cgstRate ?? 2.5),
          sgstRate: Number(parsedGst.sgstRate ?? 2.5),
          gstin: parsedGst.gstin || '',
        };
      }
    } catch {
      // Ignore storage error
    }

    let restData: RestaurantInfo | null = null;
    const { data: fullRest, error: restErr } = await supabase
      .from('restaurants')
      .select(
        'id, name, city, outlet_mode, outlet_label, upi_id, bank_account_name, razorpay_key_id, gst_enabled, gst_rate, cgst_rate, sgst_rate, gstin'
      )
      .eq('id', restaurantId)
      .single();

    if (!restErr && fullRest) {
      restData = fullRest as RestaurantInfo;
    } else {
      const { data: basicRest } = await supabase
        .from('restaurants')
        .select(
          'id, name, city, outlet_mode, outlet_label, upi_id, bank_account_name, razorpay_key_id'
        )
        .eq('id', restaurantId)
        .single();
      if (basicRest) {
        restData = basicRest as RestaurantInfo;
      }
    }

    if (restData) {
      setRestaurant(restData);
      if (typeof restData.gst_enabled === 'boolean') {
        const dbGst: GstConfig = {
          gstEnabled: restData.gst_enabled,
          gstRate: Number(restData.gst_rate ?? 5),
          cgstRate: Number(restData.cgst_rate ?? 2.5),
          sgstRate: Number(restData.sgst_rate ?? 2.5),
          gstin: restData.gstin || '',
        };
        setGstConfig(dbGst);
        try {
          localStorage.setItem(
            getGstStorageKey(restaurantId),
            JSON.stringify(dbGst)
          );
        } catch {
          // Ignore storage error
        }
      } else {
        setGstConfig(localFallbackGst);
      }
    } else {
      setGstConfig(localFallbackGst);
    }

    const { data: itemsData } = await supabase
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('category', { ascending: true });

    if (itemsData) {
      setMenuItems(itemsData);
    }

    setLoading(false);
  }, [restaurantId]);

  useEffect(() => {
    setLoading(true);
    fetchPageData();
  }, [fetchPageData]);

  const addToCart = (item: MenuItem) => {
    if (!item.is_available) return;
    setCart((prev) => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          menuItem: item,
          quantity: existing ? existing.quantity + 1 : 1,
          notes: existing ? existing.notes : '',
        },
      };
    });
  };

  const removeFromCart = (itemId: string) => {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const updated = { ...prev };
        delete updated[itemId];
        return updated;
      }
      return {
        ...prev,
        [itemId]: { ...existing, quantity: existing.quantity - 1 },
      };
    });
  };

  const updateItemNote = (itemId: string, note: string) => {
    setCart((prev) => {
      if (!prev[itemId]) return prev;
      return {
        ...prev,
        [itemId]: { ...prev[itemId], notes: note },
      };
    });
  };

  const validateCustomerDetails = (): boolean => {
    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return false;
    }

    if (cleanPhone.length !== 10) {
      setFormError('Please enter a valid 10-digit mobile number.');
      return false;
    }

    setFormError(null);
    sessionStorage.setItem(
      'restro_customer_info',
      JSON.stringify({ name: cleanName, phone: cleanPhone })
    );
    return true;
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const saveOrderToDatabase = async (
    paymentStatus: 'paid' | 'unpaid',
    paymentMethod: string,
    paymentReferenceId?: string
  ) => {
    const cartValues = Object.values(cart);
    if (cartValues.length === 0 || !restaurantId) return;

    const subtotalAmount = cartValues.reduce(
      (sum, entry) => sum + Number(entry.menuItem.price) * entry.quantity,
      0
    );
    const totalAmount = computeBillTaxBreakdown(
      subtotalAmount,
      gstConfig
    ).grandTotal;

    const invoiceNo = generateInvoiceNumber();
    const cleanName = customerName.trim() || 'Walk-in Guest';
    const cleanPhone = customerPhone.replace(/\D/g, '') || null;

    let createdOrder = null;

    const { data: fullInserted, error: fullErr } = await supabase
      .from('orders')
      .insert([
        {
          restaurant_id: restaurantId,
          table_number: tableNumber,
          status: 'pending',
          total_amount: totalAmount,
          payment_method: paymentMethod,
          payment_status: paymentStatus,
          customer_name: cleanName,
          customer_phone: cleanPhone,
          invoice_number: invoiceNo,
          razorpay_payment_id: paymentReferenceId || null,
        },
      ])
      .select()
      .single();

    if (!fullErr && fullInserted) {
      createdOrder = fullInserted;
    } else {
      const { data: basicInserted, error: basicErr } = await supabase
        .from('orders')
        .insert([
          {
            restaurant_id: restaurantId,
            table_number: tableNumber,
            status: 'pending',
            total_amount: totalAmount,
            payment_method: paymentMethod,
          },
        ])
        .select()
        .single();

      if (!basicErr && basicInserted) {
        createdOrder = basicInserted;
      }
    }

    if (!createdOrder) {
      setFormError('Failed to place your order. Please try again.');
      setPlacingOrder(false);
      return;
    }

    const orderItemsPayload = cartValues.map((entry) => ({
      order_id: createdOrder.id,
      menu_item_id: entry.menuItem.id,
      item_name: entry.menuItem.name,
      quantity: entry.quantity,
      price: Number(entry.menuItem.price),
      notes: entry.notes.trim() || null,
    }));

    const { data: insertedItems, error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItemsPayload)
      .select();

    setPlacingOrder(false);

    if (!itemsError) {
      const instantOrder: ActiveOrder = {
        id: createdOrder.id,
        status: 'pending',
        total_amount: totalAmount,
        payment_status: paymentStatus,
        payment_method: paymentMethod,
        customer_name: cleanName,
        customer_phone: cleanPhone,
        invoice_number: invoiceNo,
        razorpay_payment_id: paymentReferenceId || null,
        created_at: createdOrder.created_at,
        order_items: (insertedItems || []).map((i) => ({
          id: i.id,
          item_name: i.item_name,
          quantity: i.quantity,
          price: i.price,
        })),
      };

      setCart({});
      setShowCartModal(false);
      setOrderSuccessToast(true);
      setTimeout(() => setOrderSuccessToast(false), 5000);

      if (paymentStatus === 'paid') {
        setReceiptOrder(instantOrder);
      }
    }
  };

  const handleStartCustomerCheckout = async () => {
    const cartValues = Object.values(cart);
    if (cartValues.length === 0 || !restaurantId || !restaurant) return;

    if (!validateCustomerDetails()) return;

    const hasRazorpay = Boolean(
      restaurant.razorpay_key_id && restaurant.razorpay_key_id.trim()
    );

    if (hasRazorpay) {
      const subtotalAmount = cartValues.reduce(
        (sum, entry) => sum + Number(entry.menuItem.price) * entry.quantity,
        0
      );
      const totalAmount = computeBillTaxBreakdown(
        subtotalAmount,
        gstConfig
      ).grandTotal;

      setPlacingOrder(true);

      try {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
          setFormError(
            'Unable to load payment gateway. Please check your connection.'
          );
          setPlacingOrder(false);
          return;
        }

        const res = await fetch('/api/razorpay/create-table-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: totalAmount,
            restaurantId,
            tableNumber,
          }),
        });

        const orderData = await res.json();
        if (!res.ok || !orderData.orderId || !orderData.keyId) {
          setFormError(orderData.error || 'Unable to start payment.');
          setPlacingOrder(false);
          return;
        }

        setShowCartModal(false);

        const options = {
          key: orderData.keyId,
          amount: orderData.amount,
          currency: orderData.currency,
          name: displayOutletTitle,
          description: `Table ${tableNumber} • ${customerName.trim()}`,
          order_id: orderData.orderId,
          prefill: {
            name: customerName.trim(),
            contact: customerPhone.replace(/\D/g, ''),
          },
          theme: {
            color: '#ea580c',
          },
          handler: async function (response: { razorpay_payment_id: string }) {
            await saveOrderToDatabase(
              'paid',
              'upi',
              response.razorpay_payment_id
            );
          },
          modal: {
            ondismiss: function () {
              setPlacingOrder(false);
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
        setFormError('Something went wrong during payment. Please try again.');
        setPlacingOrder(false);
      }
      return;
    }

    setPlacingOrder(true);
    await saveOrderToDatabase('unpaid', 'cash');
  };

  const handlePayAtCounterCustomer = async () => {
    if (!validateCustomerDetails()) return;
    setPlacingOrder(true);
    await saveOrderToDatabase('unpaid', 'cash');
  };

  const handleDirectStaffOrder = async () => {
    if (!hasStaffSession) return;
    setFormError(null);
    setPlacingOrder(true);
    await saveOrderToDatabase('unpaid', 'unpaid');
  };

  if (loading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${
          isDark ? 'bg-[#0d1322] text-slate-300' : 'bg-slate-50 text-slate-500'
        }`}
      >
        <p className="text-sm lg:text-base font-medium">
          Loading Digital Menu...
        </p>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-4 text-center ${
          isDark ? 'bg-[#0d1322] text-slate-300' : 'bg-slate-50 text-slate-600'
        }`}
      >
        <p className="text-sm lg:text-base font-semibold">
          Invalid QR Code. Restaurant not found.
        </p>
      </div>
    );
  }

  const cleanOutletLabel = restaurant.outlet_label?.trim() || '';
  const isMultiOutletBranch =
    restaurant.outlet_mode === 'multiple' && cleanOutletLabel.length > 0;

  const displayOutletTitle = isMultiOutletBranch
    ? `${restaurant.name} — ${cleanOutletLabel}`
    : restaurant.name;

  const locationSubtitle = isMultiOutletBranch
    ? `${cleanOutletLabel}, ${restaurant.city}`
    : restaurant.city;

  const categories = [
    'All',
    ...Array.from(new Set(menuItems.map((i) => i.category))),
  ];

  const filteredItems = menuItems.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description &&
        item.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesVeg = vegOnly ? item.is_veg : true;
    const matchesCat =
      selectedCategory === 'All' ? true : item.category === selectedCategory;
    return matchesSearch && matchesVeg && matchesCat;
  });

  const cartEntries = Object.values(cart);
  const totalCartItems = cartEntries.reduce((sum, c) => sum + c.quantity, 0);
  const subtotalCartPrice = cartEntries.reduce(
    (sum, c) => sum + Number(c.menuItem.price) * c.quantity,
    0
  );
  const cartTaxBreakdown = computeBillTaxBreakdown(subtotalCartPrice, gstConfig);
  const totalCartPrice = cartTaxBreakdown.grandTotal;

  const hasRazorpayOnlinePayment = Boolean(
    restaurant.razorpay_key_id && restaurant.razorpay_key_id.trim()
  );

  const receiptSubtotal = receiptOrder
    ? receiptOrder.order_items?.reduce(
        (sum, it) => sum + Number(it.price) * Number(it.quantity),
        0
      ) || Number(receiptOrder.total_amount)
    : 0;
  const receiptTaxBreakdown = computeBillTaxBreakdown(receiptSubtotal, gstConfig);

  return (
    <div
      className={`min-h-screen w-full pb-28 lg:pb-16 text-sm lg:text-[15px] overflow-x-clip transition-colors ${
        isDark
          ? 'bg-[#0d1322] text-slate-100'
          : 'bg-slate-50 text-slate-900'
      }`}
    >
      <style jsx>{`
        .rs-order-input,
        .rs-order-input:-webkit-autofill,
        .rs-order-input:-webkit-autofill:hover,
        .rs-order-input:-webkit-autofill:focus {
          background: transparent !important;
          background-color: transparent !important;
          -webkit-box-shadow: 0 0 0 1000px transparent inset !important;
          -webkit-text-fill-color: ${isDark ? '#ffffff' : '#0f172a'} !important;
          color: ${isDark ? '#ffffff' : '#0f172a'} !important;
          caret-color: ${isDark ? '#ffffff' : '#0f172a'} !important;
          transition: background-color 5000s ease-in-out 0s;
        }
        .rs-order-input::placeholder {
          color: ${isDark ? '#64748b' : '#94a3b8'} !important;
          -webkit-text-fill-color: ${isDark ? '#64748b' : '#94a3b8'} !important;
          opacity: 1;
        }
      `}</style>

      <style jsx global>{`
        @media print {
          @page {
            size: auto;
            margin: 10mm;
          }
          html,
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            overflow: visible !important;
          }
          header,
          main,
          .no-print {
            display: none !important;
          }
          #receipt-modal-backdrop {
            position: static !important;
            background: #ffffff !important;
            padding: 0 !important;
            display: block !important;
          }
          #printable-customer-receipt {
            position: static !important;
            width: 100% !important;
            max-width: 420px !important;
            max-height: none !important;
            height: auto !important;
            overflow: visible !important;
            box-shadow: none !important;
            border: 1px solid #cbd5e1 !important;
            border-radius: 16px !important;
            padding: 20px !important;
            margin: 0 auto !important;
            background: #ffffff !important;
            color: #0f172a !important;
          }
        }
      `}</style>

      {/* Full-Width Sticky Header */}
      <header
        className={`w-full border-b sticky top-0 z-30 backdrop-blur-md transition-colors ${
          isDark
            ? 'bg-[#121a2e]/95 border-slate-800/90'
            : 'bg-white/95 border-slate-200'
        }`}
      >
        <div className="w-full px-3 sm:px-6 min-h-16 lg:min-h-[68px] py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex lg:hidden items-center gap-2.5 text-left select-none cursor-default min-w-0 max-w-[65%]">
            <div className="bg-gradient-to-br from-orange-500 to-orange-600 text-white p-2.5 rounded-xl shadow-sm shrink-0">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold leading-tight truncate">
                {displayOutletTitle}
              </h1>
              <p className="text-xs text-slate-400 flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />{' '}
                <span className="truncate">{locationSubtitle}</span>
              </p>
            </div>
          </div>

          <Link
            href="/dashboard"
            className="hidden lg:flex items-center gap-2.5 text-left group cursor-pointer min-w-0 max-w-md"
          >
            <div className="bg-gradient-to-br from-orange-500 to-orange-600 text-white p-2.5 rounded-xl shadow-sm group-hover:scale-105 transition shrink-0">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg lg:text-xl font-extrabold leading-tight group-hover:text-orange-500 transition truncate">
                {displayOutletTitle}
              </h1>
              <p className="text-xs text-slate-400 flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />{' '}
                <span className="truncate">{locationSubtitle}</span>
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 order-3 lg:order-2 w-full lg:w-auto lg:flex-1 lg:max-w-lg">
            <div
              className={`relative flex-1 rounded-xl border transition ${
                isDark
                  ? 'bg-[#11192c]/90 border-slate-700/80 focus-within:border-orange-500'
                  : 'bg-slate-50 border-slate-200 focus-within:border-orange-500'
              }`}
            >
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes, starters, drinks..."
                className="rs-order-input appearance-none bg-transparent w-full pl-9 pr-3 py-2 rounded-xl text-sm outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setVegOnly(!vegOnly)}
              className={`px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                vegOnly
                  ? isDark
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-500 text-emerald-700'
                  : isDark
                  ? 'bg-[#162038] border-slate-700/80 text-slate-300 hover:bg-[#1e2b4b]'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="w-3 h-3 border border-emerald-600 flex items-center justify-center">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
              </span>
              Veg Only
            </button>
          </div>

          <div className="flex items-center gap-2 order-2 lg:order-3 shrink-0">
            <div
              role="group"
              aria-label="Theme Switcher"
              className={`inline-flex items-center p-1 rounded-xl border shrink-0 ${
                isDark
                  ? 'bg-[#18223a] border-slate-700/80'
                  : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => handleToggleTheme('dark')}
                title="Dark Theme"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  isDark
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Dark</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleTheme('light')}
                title="Light Theme"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  !isDark
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="hidden sm:inline">Light</span>
              </button>
            </div>

            <div
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold tracking-wide shadow-sm ${
                isDark
                  ? 'bg-[#162038] text-white border border-slate-700'
                  : 'bg-slate-900 text-white'
              }`}
            >
              TABLE {tableNumber}
            </div>
          </div>
        </div>

        {menuItems.length > 0 && (
          <div className="w-full px-3 sm:px-6 pb-3 flex gap-2 overflow-x-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-orange-600 text-white shadow-sm'
                    : isDark
                    ? 'bg-[#162038] text-slate-300 hover:bg-[#1e2b4b] border border-slate-800'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="w-full px-3 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 xl:col-span-9 space-y-5">
          <section
            className={`rounded-2xl p-5 sm:p-6 shadow-md flex items-center justify-between gap-4 border ${
              isDark
                ? 'bg-gradient-to-r from-[#162038] via-[#1a2644] to-[#162038] text-white border-slate-800'
                : 'bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white border-slate-800'
            }`}
          >
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-400 bg-orange-500/10 border border-orange-500/20 px-3 py-0.5 rounded-full mb-2">
                <Flame className="w-3.5 h-3.5" /> Freshly Prepared • Table{' '}
                {tableNumber}
              </span>
              <h2 className="text-lg sm:text-xl lg:text-2xl font-extrabold leading-snug">
                Welcome to {displayOutletTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {hasRazorpayOnlinePayment
                  ? 'Select your favorite dishes, pay online, and download your digital invoice.'
                  : 'Select your favorite dishes and place your order; payment will be settled at the counter or reception.'}
                {gstConfig.gstEnabled
                  ? ` • GST ${gstConfig.gstRate}% applicable`
                  : ''}
              </p>
            </div>
            <div className="hidden sm:flex w-14 h-14 rounded-2xl bg-orange-500/20 text-orange-400 items-center justify-center shrink-0">
              <UtensilsCrossed className="w-7 h-7" />
            </div>
          </section>

          {orderSuccessToast && (
            <div className="bg-emerald-600 text-white p-4 rounded-2xl shadow-lg flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <p className="font-bold text-sm lg:text-base">
                    Order Sent to Kitchen!
                  </p>
                  <p className="text-xs sm:text-sm text-emerald-100">
                    {hasRazorpayOnlinePayment
                      ? 'Your order has been received by the kitchen.'
                      : 'Your order has been placed! Please settle payment at the counter or reception.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {menuItems.length === 0 ? (
            <div
              className={`rounded-3xl p-10 sm:p-14 text-center border shadow-sm ${
                isDark
                  ? 'bg-[#162038]/90 border-slate-800/90'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-orange-500/15 text-orange-400 flex items-center justify-center mx-auto mb-3">
                <BookOpen className="w-7 h-7" />
              </div>
              <h3 className="text-base lg:text-lg font-extrabold">
                {displayOutletTitle}&apos;s Menu Is Empty
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                {hasStaffSession
                  ? 'No dishes have been added to this restaurant yet. Click below to add dishes and prices.'
                  : 'The digital menu is currently being updated. Please ask our staff for assistance.'}
              </p>

              {hasStaffSession && (
                <Link
                  href="/dashboard/menu"
                  className="mt-5 inline-flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs sm:text-sm px-5 py-3 rounded-xl shadow-sm transition"
                >
                  <Plus className="w-4 h-4" /> Add Dishes to Menu
                </Link>
              )}
            </div>
          ) : filteredItems.length === 0 ? (
            <div
              className={`rounded-2xl p-10 text-center border ${
                isDark
                  ? 'bg-[#162038]/90 border-slate-800/90'
                  : 'bg-white border-slate-200'
              }`}
            >
              <p className="text-sm lg:text-base font-semibold text-slate-400">
                No dishes match your current filter or search.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVegOnly(false);
                  setSelectedCategory('All');
                }}
                className="mt-3 text-xs sm:text-sm font-bold text-orange-500 hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredItems.map((item) => {
                const inCart = cart[item.id];

                return (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex items-center justify-between gap-3 transition ${
                      isDark
                        ? 'bg-[#162038]/90 border-slate-800/90 hover:border-orange-500/50'
                        : 'bg-white border-slate-200 hover:border-orange-200'
                    } ${!item.is_available ? 'opacity-55' : ''}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`w-3.5 h-3.5 border flex items-center justify-center shrink-0 ${
                            item.is_veg
                              ? 'border-emerald-600'
                              : 'border-red-600'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              item.is_veg ? 'bg-emerald-600' : 'bg-red-600'
                            }`}
                          ></span>
                        </span>
                        <span
                          className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded truncate ${
                            isDark
                              ? 'text-slate-300 bg-[#11192c]'
                              : 'text-slate-500 bg-slate-100'
                          }`}
                        >
                          {item.category}
                        </span>
                      </div>

                      <h3 className="font-bold text-base lg:text-lg truncate">
                        {item.name}
                      </h3>
                      <p className="font-extrabold text-orange-500 text-sm lg:text-base mt-0.5">
                        ₹{item.price}
                      </p>
                      {item.description && (
                        <p className="text-xs lg:text-sm text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0">
                      {!item.is_available ? (
                        <span
                          className={`text-xs font-bold px-3 py-1.5 rounded-xl ${
                            isDark
                              ? 'text-slate-400 bg-[#11192c]'
                              : 'text-slate-400 bg-slate-100'
                          }`}
                        >
                          Sold Out
                        </span>
                      ) : inCart ? (
                        <div className="flex items-center bg-orange-600 text-white rounded-xl overflow-hidden shadow-sm">
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            className="p-2 hover:bg-orange-700 transition cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="px-2.5 font-extrabold text-sm">
                            {inCart.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => addToCart(item)}
                            className="p-2 hover:bg-orange-700 transition cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(item)}
                          className="px-4 py-2 rounded-xl border-2 border-orange-600 text-orange-500 hover:bg-orange-600 hover:text-white font-extrabold text-xs sm:text-sm transition cursor-pointer"
                        >
                          + ADD
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </div>

        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-32 lg:flex lg:flex-col lg:max-h-[calc(100vh-9rem)]">
          <section
            className={`hidden lg:flex lg:flex-col lg:flex-1 lg:min-h-0 border rounded-2xl p-5 shadow-sm overflow-hidden transition-colors ${
              isDark
                ? 'bg-[#162038]/95 border-slate-800/90'
                : 'bg-white border-slate-200'
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 border-b shrink-0 ${
                isDark ? 'border-slate-800' : 'border-slate-100'
              }`}
            >
              <h3 className="font-extrabold text-base lg:text-lg flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-orange-500" /> Table{' '}
                {tableNumber} Cart
              </h3>
              <span className="text-xs font-bold text-slate-400">
                {totalCartItems} item(s)
              </span>
            </div>

            {cartEntries.length === 0 ? (
              <div className="py-10 text-center">
                <ShoppingBag className="w-9 h-9 text-slate-400/50 mx-auto mb-2" />
                <p className="text-xs sm:text-sm font-semibold text-slate-400">
                  Your cart is empty
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tap + ADD on dishes to add items
                </p>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col pt-3">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3 pr-1 pb-2">
                  <div className="space-y-2.5">
                    {cartEntries.map(({ menuItem, quantity, notes }) => (
                      <div
                        key={menuItem.id}
                        className={`p-3 rounded-xl space-y-2 border ${
                          isDark
                            ? 'bg-[#11192c] border-slate-800'
                            : 'bg-slate-50 border-slate-200/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-xs sm:text-sm">
                              {menuItem.name}
                            </p>
                            <p className="text-xs font-semibold text-slate-400">
                              ₹{menuItem.price} × {quantity} = ₹
                              {menuItem.price * quantity}
                            </p>
                          </div>

                          <div
                            className={`flex items-center border rounded-lg overflow-hidden ${
                              isDark
                                ? 'bg-[#162038] border-slate-700'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => removeFromCart(menuItem.id)}
                              className="p-1.5 hover:bg-orange-500/15 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2 font-bold text-xs">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => addToCart(menuItem)}
                              className="p-1.5 hover:bg-orange-500/15 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div
                          className={`rounded-lg border ${
                            isDark
                              ? 'bg-[#162038]/80 border-slate-700 focus-within:border-orange-500'
                              : 'bg-transparent border-slate-200 focus-within:border-orange-500'
                          }`}
                        >
                          <input
                            type="text"
                            value={notes}
                            onChange={(e) =>
                              updateItemNote(menuItem.id, e.target.value)
                            }
                            placeholder="Chef note (e.g. Less spicy)..."
                            className="rs-order-input appearance-none bg-transparent w-full px-2.5 py-1.5 rounded-lg text-xs outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div
                    className={`p-3 rounded-xl space-y-2 border ${
                      isDark
                        ? 'bg-orange-500/10 border-orange-500/30'
                        : 'bg-orange-50/70 border-orange-200'
                    }`}
                  >
                    <p className="text-xs font-extrabold">
                      Your Details (For Bill &amp; Invoice) *
                    </p>
                    <div
                      className={`relative rounded-lg border ${
                        isDark
                          ? 'bg-[#11192c]/90 border-slate-700 focus-within:border-orange-500'
                          : 'bg-transparent border-slate-300 focus-within:border-orange-500'
                      }`}
                    >
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder="Your Full Name *"
                        className="rs-order-input appearance-none bg-transparent w-full pl-8 pr-3 py-1.5 rounded-lg text-xs font-semibold outline-none"
                      />
                    </div>
                    <div
                      className={`relative rounded-lg border ${
                        isDark
                          ? 'bg-[#11192c]/90 border-slate-700 focus-within:border-orange-500'
                          : 'bg-transparent border-slate-300 focus-within:border-orange-500'
                      }`}
                    >
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        maxLength={10}
                        value={customerPhone}
                        onChange={(e) => {
                          setCustomerPhone(e.target.value.replace(/\D/g, ''));
                          if (formError) setFormError(null);
                        }}
                        placeholder="10-Digit Mobile Number *"
                        className="rs-order-input appearance-none bg-transparent w-full pl-8 pr-3 py-1.5 rounded-lg text-xs font-semibold outline-none"
                      />
                    </div>
                    {formError && (
                      <p className="text-xs font-bold text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />{' '}
                        {formError}
                      </p>
                    )}
                  </div>

                  {!hasRazorpayOnlinePayment && (
                    <p
                      className={`text-xs rounded-xl px-3 py-2 border ${
                        isDark
                          ? 'text-slate-300 bg-[#11192c] border-slate-800'
                          : 'text-slate-600 bg-slate-50 border-slate-200'
                      }`}
                    >
                      Order will be placed directly and payment will be made at
                      the <strong>counter / reception</strong>.
                    </p>
                  )}
                </div>

                <div
                  className={`pt-2.5 border-t space-y-2 shrink-0 ${
                    isDark ? 'border-slate-800' : 'border-slate-200'
                  }`}
                >
                  {gstConfig.gstEnabled && (
                    <>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Items Subtotal</span>
                        <span className="font-bold">₹{subtotalCartPrice}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>CGST ({gstConfig.cgstRate}%)</span>
                        <span className="font-bold">
                          ₹{cartTaxBreakdown.cgstAmount}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>SGST ({gstConfig.sgstRate}%)</span>
                        <span className="font-bold">
                          ₹{cartTaxBreakdown.sgstAmount}
                        </span>
                      </div>
                    </>
                  )}

                  <div className="flex items-center justify-between font-extrabold text-sm lg:text-base">
                    <span>
                      {hasRazorpayOnlinePayment
                        ? 'Total Payable'
                        : 'Order Total'}
                    </span>
                    <span>₹{totalCartPrice}</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartCustomerCheckout}
                    disabled={placingOrder}
                    className={`w-full ${
                      hasRazorpayOnlinePayment
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-orange-600 hover:bg-orange-700'
                    } text-white font-extrabold py-2.5 rounded-xl text-xs sm:text-sm shadow-md transition disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {placingOrder
                        ? 'Placing Order...'
                        : hasRazorpayOnlinePayment
                        ? `Pay Online & Place Order (₹${totalCartPrice})`
                        : `Place Order (₹${totalCartPrice})`}
                    </span>
                  </button>

                  {hasRazorpayOnlinePayment && (
                    <button
                      type="button"
                      onClick={handlePayAtCounterCustomer}
                      disabled={placingOrder}
                      className={`w-full font-bold py-2 rounded-xl text-xs transition disabled:opacity-50 cursor-pointer ${
                        isDark
                          ? 'bg-[#11192c] hover:bg-slate-800 text-slate-200 border border-slate-700'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      Place Order &amp; Pay at Counter
                    </button>
                  )}

                  {hasStaffSession && (
                    <button
                      type="button"
                      onClick={handleDirectStaffOrder}
                      disabled={placingOrder}
                      className={`w-full font-bold py-2 rounded-xl text-xs transition disabled:opacity-50 cursor-pointer ${
                        isDark
                          ? 'bg-orange-500/15 hover:bg-orange-500/25 text-orange-300'
                          : 'bg-orange-50 hover:bg-orange-100 text-orange-700'
                      }`}
                    >
                      Staff KOT Only (Skip Details)
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        </aside>
      </main>

      {totalCartItems > 0 && (
        <div className="lg:hidden fixed bottom-4 left-0 right-0 px-4 z-40">
          <button
            type="button"
            onClick={() => setShowCartModal(true)}
            className="w-full bg-orange-600 hover:bg-orange-700 text-white p-4 rounded-2xl shadow-xl flex items-center justify-between transition cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2 rounded-xl">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div className="text-left">
                <p className="text-xs font-semibold text-orange-100">
                  {totalCartItems} Item{totalCartItems > 1 ? 's' : ''} Added
                </p>
                <p className="text-base font-extrabold">₹{totalCartPrice}</p>
              </div>
            </div>

            <span className="font-extrabold text-sm flex items-center gap-1">
              {hasRazorpayOnlinePayment
                ? 'Proceed to Pay →'
                : 'Review & Place Order →'}
            </span>
          </button>
        </div>
      )}

      {showCartModal && (
        <div
          onClick={() => setShowCartModal(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl max-h-[92vh] flex flex-col border transition-colors ${
              isDark
                ? 'bg-[#162038] text-slate-100 border-slate-700/80'
                : 'bg-white text-slate-900 border-slate-200'
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 border-b shrink-0 ${
                isDark ? 'border-slate-800' : 'border-slate-200'
              }`}
            >
              <div>
                <h3 className="text-lg font-extrabold">
                  Your Order • Table {tableNumber}
                </h3>
                <p className="text-xs text-slate-400">
                  Enter your name and mobile number for your bill and invoice
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCartModal(false)}
                className={`p-2 rounded-full transition ${
                  isDark
                    ? 'hover:bg-slate-800 text-slate-400 hover:text-white'
                    : 'hover:bg-slate-100 text-slate-500'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3.5 space-y-3.5">
              <div
                className={`p-3.5 rounded-2xl space-y-2.5 border ${
                  isDark
                    ? 'bg-orange-500/10 border-orange-500/30'
                    : 'bg-orange-50/80 border-orange-200'
                }`}
              >
                <p className="text-xs font-extrabold">
                  Customer Details (Mandatory) *
                </p>

                <div
                  className={`relative rounded-xl border ${
                    isDark
                      ? 'bg-[#11192c]/90 border-slate-700 focus-within:border-orange-500'
                      : 'bg-transparent border-slate-300 focus-within:border-orange-500'
                  }`}
                >
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Enter Your Full Name *"
                    className="rs-order-input appearance-none bg-transparent w-full pl-9 pr-3 py-2 rounded-xl text-xs sm:text-sm font-semibold outline-none"
                  />
                </div>

                <div
                  className={`relative rounded-xl border ${
                    isDark
                      ? 'bg-[#11192c]/90 border-slate-700 focus-within:border-orange-500'
                      : 'bg-transparent border-slate-300 focus-within:border-orange-500'
                  }`}
                >
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    maxLength={10}
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value.replace(/\D/g, ''));
                      if (formError) setFormError(null);
                    }}
                    placeholder="Enter 10-Digit Mobile Number *"
                    className="rs-order-input appearance-none bg-transparent w-full pl-9 pr-3 py-2 rounded-xl text-xs sm:text-sm font-semibold outline-none"
                  />
                </div>

                {formError && (
                  <p className="text-xs font-bold text-red-400 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" /> {formError}
                  </p>
                )}
              </div>

              {cartEntries.map(({ menuItem, quantity, notes }) => (
                <div
                  key={menuItem.id}
                  className={`p-3.5 rounded-2xl space-y-2.5 border ${
                    isDark
                      ? 'bg-[#11192c] border-slate-800'
                      : 'bg-slate-50 border-slate-200/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm">{menuItem.name}</p>
                      <p className="text-xs font-semibold text-slate-400">
                        ₹{menuItem.price} × {quantity} = ₹
                        {menuItem.price * quantity}
                      </p>
                    </div>

                    <div
                      className={`flex items-center border rounded-xl overflow-hidden ${
                        isDark
                          ? 'bg-[#162038] border-slate-700'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => removeFromCart(menuItem.id)}
                        className="p-1.5 hover:bg-orange-500/15 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 font-bold text-xs">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => addToCart(menuItem)}
                        className="p-1.5 hover:bg-orange-500/15 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`relative rounded-lg border ${
                      isDark
                        ? 'bg-[#162038]/80 border-slate-700 focus-within:border-orange-500'
                        : 'bg-transparent border-slate-200 focus-within:border-orange-500'
                    }`}
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) =>
                        updateItemNote(menuItem.id, e.target.value)
                      }
                      placeholder="Add note for chef (e.g., Less spicy, No onion)..."
                      className="rs-order-input appearance-none bg-transparent w-full pl-8 pr-3 py-1.5 rounded-lg text-xs outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div
              className={`pt-3 border-t space-y-2 shrink-0 ${
                isDark ? 'border-slate-800' : 'border-slate-200'
              }`}
            >
              {!hasRazorpayOnlinePayment && (
                <p
                  className={`text-xs rounded-xl px-3 py-2 border ${
                    isDark
                      ? 'text-slate-300 bg-[#11192c] border-slate-800'
                      : 'text-slate-600 bg-slate-50 border-slate-200'
                  }`}
                >
                  Order will be placed directly and payment will be made at the{' '}
                  <strong>counter / reception</strong>.
                </p>
              )}

              {gstConfig.gstEnabled && (
                <>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Items Subtotal</span>
                    <span className="font-bold">₹{subtotalCartPrice}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>CGST ({gstConfig.cgstRate}%)</span>
                    <span className="font-bold">
                      ₹{cartTaxBreakdown.cgstAmount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>SGST ({gstConfig.sgstRate}%)</span>
                    <span className="font-bold">
                      ₹{cartTaxBreakdown.sgstAmount}
                    </span>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between text-base font-extrabold">
                <span>
                  {hasRazorpayOnlinePayment ? 'Total Payable' : 'Order Total'}
                </span>
                <span>₹{totalCartPrice}</span>
              </div>

              <button
                type="button"
                onClick={handleStartCustomerCheckout}
                disabled={placingOrder}
                className={`w-full ${
                  hasRazorpayOnlinePayment
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-orange-600 hover:bg-orange-700'
                } text-white font-extrabold py-3.5 rounded-2xl shadow-lg transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {placingOrder
                    ? 'Placing Order...'
                    : hasRazorpayOnlinePayment
                    ? `Pay Online & Place Order (₹${totalCartPrice})`
                    : `Place Order (₹${totalCartPrice})`}
                </span>
              </button>

              {hasRazorpayOnlinePayment && (
                <button
                  type="button"
                  onClick={handlePayAtCounterCustomer}
                  disabled={placingOrder}
                  className={`w-full font-bold py-2.5 rounded-xl text-xs transition disabled:opacity-50 cursor-pointer ${
                    isDark
                      ? 'bg-[#11192c] hover:bg-slate-800 text-slate-200 border border-slate-700'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Place Order &amp; Pay at Counter
                </button>
              )}

              {hasStaffSession && (
                <button
                  type="button"
                  onClick={handleDirectStaffOrder}
                  disabled={placingOrder}
                  className={`w-full font-bold py-2 rounded-xl text-xs transition disabled:opacity-50 cursor-pointer ${
                    isDark
                      ? 'bg-orange-500/15 hover:bg-orange-500/25 text-orange-300'
                      : 'bg-orange-50 hover:bg-orange-100 text-orange-700'
                  }`}
                >
                  Staff KOT Only (Skip Details)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {receiptOrder && (
        <div
          id="receipt-modal-backdrop"
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <div
            id="printable-customer-receipt"
            className="bg-white text-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-4"
          >
            <div className="text-center border-b border-dashed border-slate-300 pb-4 relative">
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="no-print absolute right-0 top-0 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                {displayOutletTitle}
              </h3>
              <p className="text-xs text-slate-500">{locationSubtitle}</p>
              {gstConfig.gstEnabled && gstConfig.gstin && (
                <p className="text-xs font-mono font-bold text-slate-600 mt-1">
                  GSTIN: {gstConfig.gstin}
                </p>
              )}
              <span className="inline-block mt-2 text-xs font-extrabold uppercase tracking-wider px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                {receiptOrder.payment_status === 'paid'
                  ? 'PAID TAX INVOICE ✓'
                  : 'ORDER RECEIPT'}
              </span>
            </div>

            <div className="bg-slate-50 rounded-2xl p-3.5 text-xs space-y-1.5 border border-slate-200/80">
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice No:</span>
                <span className="font-extrabold text-slate-900">
                  {receiptOrder.invoice_number ||
                    `INV-${receiptOrder.id.slice(0, 8).toUpperCase()}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bill No:</span>
                <span className="font-extrabold text-slate-900">
                  {getShortBillNumber(receiptOrder.id)}
                </span>
              </div>
              {receiptOrder.razorpay_payment_id && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">Payment Ref:</span>
                  <span className="font-mono font-bold text-slate-800 text-xs break-all text-right">
                    {receiptOrder.razorpay_payment_id}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Table:</span>
                <span className="font-bold text-slate-900">
                  Table {tableNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-bold text-slate-900">
                  {receiptOrder.customer_name ||
                    customerName ||
                    'Walk-in Guest'}
                </span>
              </div>
              {(receiptOrder.customer_phone || customerPhone) && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Mobile:</span>
                  <span className="font-bold text-slate-900">
                    +91 {receiptOrder.customer_phone || customerPhone}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Date &amp; Time:</span>
                <span className="font-semibold text-slate-700">
                  {new Date(receiptOrder.created_at).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>

            <div className="border-t border-b border-dashed border-slate-300 py-3 space-y-2">
              <div className="flex justify-between text-xs font-extrabold uppercase text-slate-400">
                <span>Item</span>
                <span>Amount</span>
              </div>
              {receiptOrder.order_items?.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between text-xs sm:text-sm text-slate-800"
                >
                  <span>
                    <strong>{item.quantity}×</strong> {item.item_name}
                  </span>
                  <span className="font-bold">
                    ₹{item.price * item.quantity}
                  </span>
                </div>
              ))}

              {gstConfig.gstEnabled && (
                <div className="pt-2 border-t border-slate-200 space-y-1 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-bold">₹{receiptSubtotal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>CGST ({gstConfig.cgstRate}%)</span>
                    <span className="font-bold">
                      ₹{receiptTaxBreakdown.cgstAmount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>SGST ({gstConfig.sgstRate}%)</span>
                    <span className="font-bold">
                      ₹{receiptTaxBreakdown.sgstAmount}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-base font-extrabold text-slate-900">
              <span>
                {receiptOrder.payment_status === 'paid'
                  ? 'Grand Total Paid'
                  : 'Grand Total'}
              </span>
              <span
                className={
                  receiptOrder.payment_status === 'paid'
                    ? 'text-emerald-700'
                    : 'text-slate-900'
                }
              >
                ₹{receiptOrder.total_amount}
              </span>
            </div>

            <p className="text-xs text-center text-slate-400">
              {receiptOrder.payment_status === 'paid'
                ? `Thank you for dining at ${displayOutletTitle}! Save or screenshot this receipt for your reference.`
                : `Thank you for dining at ${displayOutletTitle}! Please settle your bill at the counter / reception.`}
            </p>

            <div className="no-print grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="bg-slate-900 hover:bg-slate-800 text-white font-extrabold py-3 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow transition cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold py-3 rounded-xl text-xs sm:text-sm transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CustomerOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <p className="text-slate-500 font-medium">Loading Digital Menu...</p>
        </div>
      }
    >
      <CustomerOrderContent />
    </Suspense>
  );
}