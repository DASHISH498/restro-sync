'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { claimSingleRoleSession } from '@/lib/roleSessionGuard';
import {
  getMaxOutletsForPlan,
  getCalendarExpiryDate,
  isTrialExpiredRecord,
  TRIAL_DURATION_DAYS,
} from '@/lib/planFeatures';
import {
  UtensilsCrossed,
  Lock,
  X,
  ArrowRight,
  QrCode,
  ChefHat,
  Receipt,
  Building2,
  Phone,
  KeyRound,
  CheckCircle2,
  MapPin,
  Hash,
  Check,
  Sparkles,
  Store,
  AlertTriangle,
  Crown,
  ShieldCheck,
  LogIn,
  UserPlus,
  Mail,
  Monitor,
  Laptop,
  Coffee,
  Flame,
  Wine,
  Layers,
  ChevronDown,
  Sun,
  Moon,
  LayoutDashboard,
  TrendingUp,
  Bell,
  Menu,
  Wallet,
  ShoppingBag,
  Activity,
  BarChart3,
} from 'lucide-react';

interface Restaurant {
  id: string;
  name: string;
  city: string;
  total_tables: number;
  owner_pin?: string | null;
  staff_pin?: string | null;
  phone?: string | null;
  owner_phone?: string | null;
  email?: string | null;
  login_password?: string | null;
  master_password?: string | null;
  outlet_mode?: 'single' | 'multiple' | null;
  outlet_label?: string | null;
  subscription_status?: string | null;
  plan_type?: string | null;
  selected_plan?: string | null;
  trial_ends_at?: string | null;
}

type ResetTargetRole = 'owner' | 'staff';
type OutletTabMode = 'single' | 'multiple';
type LoginStep = 'choose_role' | 'branch_pin' | 'malik_master';
type UiThemeMode = 'dark' | 'light';

interface PricingPlan {
  id: string;
  duration: string;
  subtitle: string;
  price: string;
  perMonth?: string;
  amount: number;
  maxOutlets: number | null;
  badge: string | null;
  popular: boolean;
  features: string[];
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const MASTER_PASS_STORAGE_KEY = 'restro_master_sales_password';
const MALIK_VAULT_UNLOCKED_KEY = 'restro_malik_vault_unlocked';
const ACCOUNT_PASSWORDS_STORAGE_KEY = 'restro_account_passwords_map';
const THEME_STORAGE_KEY = 'restrosync_ui_theme';

const GENERIC_LOGIN_ERROR =
  'Incorrect Email/Mobile or Password. Please check and try again.';

const RESTAURANT_SELECT_FIELDS =
  'id, name, city, total_tables, phone, owner_phone, email, login_password, master_password, outlet_mode, outlet_label, subscription_status, plan_type, selected_plan, trial_ends_at';

const FAQ_ITEMS = [
  {
    q: 'How does the 7-day free trial work?',
    a: 'Each 10-digit mobile number gets one 7-day free trial so you can test QR ordering, live KDS, and billing before choosing a paid plan.',
  },
  {
    q: 'How do owners and branch managers sign in?',
    a: 'Sign in using your registered Email or Mobile Number and Password. Multi-outlet owners can also turn on Super Admin to use the Master Password.',
  },
  {
    q: 'Can I manage multiple outlets under one account?',
    a: 'Yes, switch to the Multiple Outlets tab in Plans & Pricing to link outlets under your owner account and manage branch passwords from Settings.',
  },
  {
    q: 'What happens if I purchase a Lifetime plan?',
    a: 'Your restaurant gets one-time lifetime access without recurring renewal prompts or upgrade nudges for that tier.',
  },
];

const MONTHLY_CHART_DATA = [
  { label: 'Jan', sales: 42, orders: 28 },
  { label: 'Feb', sales: 34, orders: 46 },
  { label: 'Mar', sales: 56, orders: 22 },
  { label: 'Apr', sales: 38, orders: 31 },
  { label: 'May', sales: 32, orders: 25 },
  { label: 'Jun', sales: 26, orders: 29 },
  { label: 'Jul', sales: 44, orders: 39 },
  { label: 'Aug', sales: 36, orders: 24 },
  { label: 'Sep', sales: 28, orders: 32 },
];

function isLifetimePlanRecord(rest: Restaurant | null): boolean {
  if (!rest) return false;
  const planType = (rest.plan_type || '').toLowerCase();
  const selectedPlan = (rest.selected_plan || '').toLowerCase();
  const subStatus = (rest.subscription_status || '').toLowerCase();
  return (
    planType.includes('lifetime') ||
    selectedPlan.includes('lifetime') ||
    subStatus === 'lifetime' ||
    selectedPlan.includes('19,999') ||
    selectedPlan.includes('37,199')
  );
}

function isMultiOutletAccount(rest: Restaurant): boolean {
  if (rest.outlet_mode === 'multiple') return true;
  const planType = (rest.plan_type || '').toLowerCase();
  const selectedPlan = (rest.selected_plan || '').toLowerCase();
  return (
    planType.startsWith('multi_') ||
    selectedPlan.includes('multiple') ||
    selectedPlan.includes('up to 2 outlets') ||
    selectedPlan.includes('up to 5 outlets') ||
    selectedPlan.includes('up to 8 outlets') ||
    selectedPlan.includes('up to 15 outlets') ||
    selectedPlan.includes('unlimited outlets')
  );
}

function readLocalPasswordMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ACCOUNT_PASSWORDS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveLocalPasswordForRestaurant(
  restaurantId: string,
  email: string,
  phone: string,
  password: string
) {
  if (typeof window === 'undefined' || !password) return;
  const current = readLocalPasswordMap();
  current[`id:${restaurantId}`] = password;
  if (email.trim()) {
    current[`email:${email.trim().toLowerCase()}`] = password;
  }
  const cleanPhone = phone.replace(/\D/g, '');
  if (cleanPhone.length === 10) {
    current[`phone:${cleanPhone}`] = password;
  }
  localStorage.setItem(ACCOUNT_PASSWORDS_STORAGE_KEY, JSON.stringify(current));
}

const SINGLE_OUTLET_PLANS: PricingPlan[] = [
  {
    id: '1_month',
    duration: '1 Month',
    subtitle: 'Starter Monthly',
    price: '₹599',
    perMonth: '₹599 / month',
    amount: 599,
    maxOutlets: 1,
    badge: null,
    popular: false,
    features: [
      'QR Table Menu & Instant Cart',
      'Live Kitchen Display (KDS)',
      'Owner Password Login',
      'Daily Table Bill Settlement',
    ],
  },
  {
    id: '3_months',
    duration: '3 Months',
    subtitle: 'Quarterly Operations',
    price: '₹1,699',
    perMonth: '₹566 / month',
    amount: 1699,
    maxOutlets: 1,
    badge: 'Save ₹98',
    popular: false,
    features: [
      '1-Click Dish Stock Toggle',
      'Cash & UPI Payment Split View',
      'Invoice, Bill & UTR Search',
      'Direct Dashboard Access',
    ],
  },
  {
    id: '6_months',
    duration: '6 Months',
    subtitle: 'Half-Yearly Analytics',
    price: '₹3,299',
    perMonth: '₹550 / month',
    amount: 3299,
    maxOutlets: 1,
    badge: 'Save ₹295',
    popular: false,
    features: [
      'Custom Date Range Sales Filter',
      'Last 7 Days & All-Time History',
      'Customer Name & Phone on Bills',
      'Printable Digital Bill Receipts',
    ],
  },
  {
    id: 'yearly',
    duration: 'Yearly',
    subtitle: '12 Months Pro',
    price: '₹5,499',
    perMonth: '₹458 / month',
    amount: 5499,
    maxOutlets: 1,
    badge: 'Save ₹1,689',
    popular: true,
    features: [
      'Full 12-Month Billing Archive',
      'Best Annual Savings (23% Off)',
      'Priority Menu & QR Onboarding',
      'All Standard Updates Included',
    ],
  },
  {
    id: 'lifetime',
    duration: 'Lifetime',
    subtitle: 'One-Time License',
    price: '₹19,999',
    perMonth: 'Pay once, use forever',
    amount: 19999,
    maxOutlets: 1,
    badge: 'Zero Renewal',
    popular: false,
    features: [
      'Lifetime Access • Zero Renewal',
      'All Future POS & KDS Releases',
      'Dedicated VIP Support Line',
      'Permanent Single-Outlet License',
    ],
  },
];

const MULTIPLE_OUTLET_PLANS: PricingPlan[] = [
  {
    id: 'multi_1_month',
    duration: '1 Month',
    subtitle: 'Up to 2 Outlets • Starter Chain',
    price: '₹1,115',
    perMonth: '₹1,115 / month',
    amount: 1115,
    maxOutlets: 2,
    badge: 'Up to 2 Outlets',
    popular: false,
    features: [
      'Link up to 2 Outlets Under 1 Account',
      'Combined Sales & Cash/UPI Split',
      'Super Admin Master Password Vault',
      'Individual Branch Passwords in Settings',
    ],
  },
  {
    id: 'multi_3_months',
    duration: '3 Months',
    subtitle: 'Up to 5 Outlets • Branch Drilldown',
    price: '₹11,159',
    perMonth: '₹3,720 / month',
    amount: 11159,
    maxOutlets: 5,
    badge: 'Up to 5 Outlets',
    popular: false,
    features: [
      'Link up to 5 Outlets Under 1 Owner',
      'Outlet Dropdown Drilldown View',
      'Customer Name, Phone & Dish List',
      'Invoice & UTR Search per Branch',
    ],
  },
  {
    id: 'multi_6_months',
    duration: '6 Months',
    subtitle: 'Up to 8 Outlets • Custom Reports',
    price: '₹18,599',
    perMonth: '₹3,100 / month',
    amount: 18599,
    maxOutlets: 8,
    badge: 'Up to 8 Outlets',
    popular: false,
    features: [
      'Link up to 8 Active Outlets',
      'Custom Date Range (From–To) Filter',
      'Deleted Outlets Sales Archive',
      'Historical Orders Saved on Delete',
    ],
  },
  {
    id: 'multi_yearly',
    duration: 'Yearly',
    subtitle: 'Up to 15 Outlets • Full Chain Pro',
    price: '₹27,899',
    perMonth: '₹2,325 / month',
    amount: 27899,
    maxOutlets: 15,
    badge: 'Up to 15 Outlets',
    popular: true,
    features: [
      'Link up to 15 Outlets Under 1 Owner',
      '1-Click Restore Deleted Outlets',
      'Active-Sale Priority Card Sorting',
      'Priority Multi-Branch Setup Help',
    ],
  },
  {
    id: 'multi_lifetime',
    duration: 'Lifetime',
    subtitle: 'Unlimited Outlets • One-Time',
    price: '₹37,199',
    perMonth: 'Pay once, use forever',
    amount: 37199,
    maxOutlets: null,
    badge: 'Unlimited Outlets',
    popular: false,
    features: [
      'Unlimited Outlets • Zero Renewal',
      'All Multi-Outlet Tools Unlocked',
      'Future Chain Features Included',
      'Dedicated VIP Brand Support',
    ],
  },
];

function getPlanMaxOutlets(
  planId: string,
  planLabel: string,
  mode: OutletTabMode
): number | null {
  return getMaxOutletsForPlan(planId, planLabel, mode);
}

function formatRestaurantDisplayName(rest: Restaurant): string {
  const label = rest.outlet_label?.trim();
  if (rest.outlet_mode === 'multiple' && label) {
    return `${rest.name} — ${label}`;
  }
  return rest.name;
}

export default function HomePage() {
  const router = useRouter();

  const [uiTheme, setUiTheme] = useState<UiThemeMode>('dark');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [pricingTab, setPricingTab] = useState<OutletTabMode>('single');
  const [planErrorMsg, setPlanErrorMsg] = useState<string | null>(null);
  const [appDownloadNotice, setAppDownloadNotice] = useState<string | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [limitDialog, setLimitDialog] = useState<{
    open: boolean;
    phone: string;
    existingCount: number;
    maxOutlets: number;
    planLabel: string;
  }>({
    open: false,
    phone: '',
    existingCount: 0,
    maxOutlets: 2,
    planLabel: '1 Month (₹1,115)',
  });

  // Login Modal States
  const [showLoginLookupModal, setShowLoginLookupModal] = useState(false);
  const [isSuperAdminLoginToggle, setIsSuperAdminLoginToggle] = useState(false);
  const [loginLookupId, setLoginLookupId] = useState('');
  const [loginAccountPassword, setLoginAccountPassword] = useState('');
  const [loginLookupError, setLoginLookupError] = useState('');
  const [loginMatchedLifetime, setLoginMatchedLifetime] = useState(false);
  const [loggingInDirect, setLoggingInDirect] = useState(false);
  const [candidateOutletsForPicker, setCandidateOutletsForPicker] = useState<
    Restaurant[]
  >([]);

  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [loginStep, setLoginStep] = useState<LoginStep>('branch_pin');
  const [malikMasterPass, setMalikMasterPass] = useState('');
  const [isSettingMalikPass] = useState(false);
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Forgot PIN States
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [resetTargetRole, setResetTargetRole] = useState<ResetTargetRole>('owner');
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [newPin, setNewPin] = useState('');
  const [resettingPin, setResettingPin] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');

  // Register (Sign Up) Restaurant Modal States
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [isTrialFlow, setIsTrialFlow] = useState(true);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('1_month');
  const [selectedPlanLabel, setSelectedPlanLabel] = useState<string>('7-Day Trial • 1 Month');
  const [selectedPlanAmount, setSelectedPlanAmount] = useState<number>(599);
  const [outletMode, setOutletMode] = useState<OutletTabMode>('single');
  const [outletLabel, setOutletLabel] = useState('');
  const [regName, setRegName] = useState('');
  const [regCity, setRegCity] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regTables, setRegTables] = useState<number>(10);
  const [, setRegOwnerPin] = useState('');
  const [, setRegStaffPin] = useState('');
  const [regMalikPassword, setRegMalikPassword] = useState('');
  const [registering, setRegistering] = useState(false);
  const [regError, setRegError] = useState('');

  // Load saved theme preference
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        setUiTheme(saved);
      }
    } catch {
      // Ignore storage read error
    }
  }, []);

  const handleToggleTheme = (nextTheme?: UiThemeMode) => {
    setUiTheme((prev) => {
      const target: UiThemeMode = nextTheme ?? (prev === 'dark' ? 'light' : 'dark');
      try {
        localStorage.setItem(THEME_STORAGE_KEY, target);
      } catch {
        // Ignore storage write error
      }
      return target;
    });
  };

  // PWA install prompt listener
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setAppDownloadNotice('RestroSync installed on your system!');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!appDownloadNotice) return;
    const timer = setTimeout(() => {
      setAppDownloadNotice(null);
    }, 3000);
    return () => clearTimeout(timer);
  }, [appDownloadNotice]);

  useEffect(() => {
    const anyModalOpen =
      showRegisterModal ||
      showLoginLookupModal ||
      limitDialog.open ||
      selectedRestaurant !== null;

    if (anyModalOpen) {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, [showRegisterModal, showLoginLookupModal, limitDialog.open, selectedRestaurant]);

  useEffect(() => {
    try {
      const existingRaw = localStorage.getItem('restro_session');
      if (existingRaw) {
        const existingSession = JSON.parse(existingRaw) as {
          restaurantId?: string;
          role?: 'owner' | 'staff';
        };
        if (existingSession?.restaurantId) {
          if (existingSession.role === 'staff') {
            router.replace(`/kitchen/${existingSession.restaurantId}`);
            return;
          }
          router.replace('/dashboard');
          return;
        }
      }
    } catch {
      // Ignore malformed stored session
    }

    setSelectedRestaurant(null);
    setShowLoginLookupModal(false);
    setIsSuperAdminLoginToggle(false);
    setCandidateOutletsForPicker([]);
    setPin('');
    setVerifying(false);
    setErrorMsg('');
    setIsForgotMode(false);
    setResetTargetRole('owner');
    setShowRegisterModal(false);

    const fetchRestaurants = async () => {
      const { data, error } = await supabase
        .from('restaurants')
        .select(RESTAURANT_SELECT_FIELDS)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setRestaurants(data as Restaurant[]);
      } else {
        const { data: fallbackData } = await supabase
          .from('restaurants')
          .select('id, name, city, total_tables, owner_phone')
          .order('created_at', { ascending: false });
        if (fallbackData) {
          setRestaurants(fallbackData as Restaurant[]);
        }
      }
    };

    fetchRestaurants();
  }, [router]);

  const handleDesktopAppDownload = async (platform: 'windows' | 'mac') => {
    const platformLabel = platform === 'windows' ? 'Windows' : 'Mac';

    if (deferredInstallPrompt) {
      try {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        setDeferredInstallPrompt(null);

        if (choice.outcome === 'accepted') {
          setAppDownloadNotice(`Installing RestroSync for ${platformLabel}...`);
        } else {
          setAppDownloadNotice(`${platformLabel} app installation cancelled.`);
        }
        return;
      } catch {
        // Fallback notice below
      }
    }

    setAppDownloadNotice(
      platform === 'windows'
        ? 'Open in Chrome/Edge and click Install in the address bar (or menu → Install RestroSync).'
        : 'Open in Chrome/Safari and choose Install / Add to Dock from the browser menu.'
    );
  };

  const checkTrialEligibilityForPhone = async (
    phoneDigits: string
  ): Promise<{ allowed: boolean; message?: string }> => {
    const cleanPhone = phoneDigits.replace(/\D/g, '');
    if (cleanPhone.length !== 10) return { allowed: true };

    const [{ data: byOwner }, { data: byPhone }] = await Promise.all([
      supabase
        .from('restaurants')
        .select('id, subscription_status, selected_plan')
        .eq('owner_phone', cleanPhone),
      supabase
        .from('restaurants')
        .select('id, subscription_status, selected_plan')
        .eq('phone', cleanPhone),
    ]);

    const dbRecords = [
      ...(Array.isArray(byOwner) ? byOwner : []),
      ...(Array.isArray(byPhone) ? byPhone : []),
    ];

    const localRecords = restaurants.filter((r) => {
      const p1 = (r.owner_phone || '').replace(/\D/g, '');
      const p2 = (r.phone || '').replace(/\D/g, '');
      return p1 === cleanPhone || p2 === cleanPhone;
    });

    const combined = [...dbRecords, ...localRecords];
    const hasUsedTrial = combined.some((rec) => {
      const status = (rec.subscription_status || '').toLowerCase();
      const planText = (rec.selected_plan || '').toLowerCase();
      return status === 'free_trial' || planText.includes('trial');
    });

    if (hasUsedTrial || combined.length > 0) {
      return {
        allowed: false,
        message: `Mobile number ${cleanPhone} has already used its 7-day free trial. Please choose a paid plan to register.`,
      };
    }

    return { allowed: true };
  };

  const checkOutletLimitBeforeProceed = async (
    phoneDigits: string,
    mode: OutletTabMode,
    planId: string,
    planLabel: string
  ): Promise<boolean> => {
    if (mode !== 'multiple') return true;

    const maxOutlets = getPlanMaxOutlets(planId, planLabel, mode);
    if (maxOutlets === null) return true;

    const cleanPhone = phoneDigits.replace(/\D/g, '');
    if (cleanPhone.length !== 10) return true;

    const { data, error } = await supabase
      .from('restaurants')
      .select('id')
      .eq('owner_phone', cleanPhone);

    const dbCount = !error && Array.isArray(data) ? data.length : 0;
    const localCount = restaurants.filter(
      (r) => (r.owner_phone || '').replace(/\D/g, '') === cleanPhone
    ).length;
    const existingCount = Math.max(dbCount, localCount);

    if (existingCount + 1 > maxOutlets) {
      setLimitDialog({
        open: true,
        phone: cleanPhone,
        existingCount,
        maxOutlets,
        planLabel,
      });
      return false;
    }

    return true;
  };

  const checkLoginTrialNotExpired = async (
    rest: Restaurant,
    setErrFn: (msg: string) => void
  ): Promise<boolean> => {
    if (isLifetimePlanRecord(rest)) return true;

    const { data: freshRest } = await supabase
      .from('restaurants')
      .select('id, subscription_status, plan_type, selected_plan, trial_ends_at')
      .eq('id', rest.id)
      .single();

    const targetRecord = (freshRest as Restaurant) || rest;
    if (isLifetimePlanRecord(targetRecord)) return true;

    if (isTrialExpiredRecord(targetRecord)) {
      setErrFn(
        'Your 7-day free trial has ended (8th day). Please select a paid plan from Plans & Pricing to continue.'
      );
      return false;
    }
    return true;
  };

  const completeSessionAndNavigate = async (
    rest: Restaurant,
    role: 'owner' | 'staff',
    unlockMalikVault = false
  ) => {
    if (unlockMalikVault) {
      localStorage.setItem(MALIK_VAULT_UNLOCKED_KEY, '1');
    } else {
      localStorage.removeItem(MALIK_VAULT_UNLOCKED_KEY);
    }

    await claimSingleRoleSession(rest.id, role);

    const effectiveOutletMode: OutletTabMode =
      unlockMalikVault && isMultiOutletAccount(rest) ? 'multiple' : 'single';
    const displayName = formatRestaurantDisplayName(rest);

    localStorage.setItem(
      'restro_session',
      JSON.stringify({
        restaurantId: rest.id,
        restaurantName: displayName,
        brandName: rest.name,
        outletLabel: rest.outlet_label || null,
        outletMode: effectiveOutletMode,
        ownerPhone: rest.owner_phone || null,
        city: rest.city,
        totalTables: rest.total_tables,
        role,
      })
    );

    if (role === 'owner') {
      router.replace('/dashboard');
    } else {
      router.push(`/kitchen/${rest.id}`);
    }
  };

  const getStoredPasswordForOutlet = (
    outlet: Restaurant,
    passMap: Record<string, string>
  ): string | undefined => {
    const cleanPhone = (outlet.owner_phone || outlet.phone || '').replace(
      /\D/g,
      ''
    );
    const cleanEmail = (outlet.email || '').trim().toLowerCase();
    return (
      outlet.login_password ||
      passMap[`id:${outlet.id}`] ||
      (cleanEmail ? passMap[`email:${cleanEmail}`] : undefined) ||
      (cleanPhone ? passMap[`phone:${cleanPhone}`] : undefined)
    );
  };

  const finalizeBranchLoginForOutlet = async (
    outlet: Restaurant,
    enteredSecret: string
  ) => {
    const allowedByTrial = await checkLoginTrialNotExpired(outlet, (msg) => {
      setLoginLookupError(msg);
      setLoggingInDirect(false);
    });
    if (!allowedByTrial) return;

    const cleanPhoneMatch = (outlet.owner_phone || outlet.phone || '').replace(
      /\D/g,
      ''
    );
    const cleanEmailMatch = (outlet.email || '').trim().toLowerCase();
    if (cleanEmailMatch && enteredSecret) {
      saveLocalPasswordForRestaurant(
        outlet.id,
        cleanEmailMatch,
        cleanPhoneMatch,
        enteredSecret
      );
    }

    await completeSessionAndNavigate(outlet, 'owner', false);
  };

  const handleOpenLoginModal = () => {
    setMobileNavOpen(false);
    setIsSuperAdminLoginToggle(false);
    setCandidateOutletsForPicker([]);
    setLoginLookupId('');
    setLoginAccountPassword('');
    setLoginLookupError('');
    setLoginMatchedLifetime(false);
    setLoggingInDirect(false);
    setShowLoginLookupModal(true);
  };

  const handleLoginLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loggingInDirect) return;

    const rawInput = loginLookupId.trim();
    const enteredSecret = loginAccountPassword.trim();

    if (!rawInput) {
      setLoginLookupError('Enter your registered Email or 10-digit Mobile Number.');
      return;
    }
    if (!enteredSecret) {
      setLoginLookupError('Enter your Password.');
      return;
    }

    setLoggingInDirect(true);
    setLoginLookupError('');
    setCandidateOutletsForPicker([]);
    setLoginMatchedLifetime(false);

    const digitsOnly = rawInput.replace(/\D/g, '');
    const lowerInput = rawInput.toLowerCase();

    const findMatchingOutlets = (list: Restaurant[]) => {
      const contactMatches = list.filter((r) => {
        const p1 = (r.owner_phone || '').replace(/\D/g, '');
        const p2 = (r.phone || '').replace(/\D/g, '');
        const emailVal = (r.email || '').trim().toLowerCase();
        if (digitsOnly.length === 10 && (p1 === digitsOnly || p2 === digitsOnly)) {
          return true;
        }
        return Boolean(emailVal && emailVal === lowerInput);
      });

      if (contactMatches.length > 0) return contactMatches;

      return list.filter((r) => {
        const restName = (r.name || '').trim().toLowerCase();
        const fullDisplay = formatRestaurantDisplayName(r).toLowerCase();
        return restName === lowerInput || fullDisplay === lowerInput;
      });
    };

    let listToSearch = restaurants;
    let matches = findMatchingOutlets(listToSearch);

    if (matches.length === 0) {
      const { data: latestList } = await supabase
        .from('restaurants')
        .select(RESTAURANT_SELECT_FIELDS)
        .order('created_at', { ascending: false });

      if (Array.isArray(latestList)) {
        listToSearch = latestList as Restaurant[];
        setRestaurants(listToSearch);
        matches = findMatchingOutlets(listToSearch);
      } else {
        const { data: fallbackList } = await supabase
          .from('restaurants')
          .select('id, name, city, total_tables, phone, owner_phone')
          .order('created_at', { ascending: false });
        if (Array.isArray(fallbackList)) {
          listToSearch = fallbackList as Restaurant[];
          setRestaurants(listToSearch);
          matches = findMatchingOutlets(listToSearch);
        }
      }
    }

    if (matches.length === 0) {
      setLoggingInDirect(false);
      setLoginLookupError(GENERIC_LOGIN_ERROR);
      return;
    }

    const multiMatches = matches.filter((r) => isMultiOutletAccount(r));
    const singleMatches = matches.filter((r) => !isMultiOutletAccount(r));

    const anyLifetime = matches.some((r) => isLifetimePlanRecord(r));
    setLoginMatchedLifetime(anyLifetime);

    if (isSuperAdminLoginToggle && multiMatches.length === 0) {
      setLoggingInDirect(false);
      setLoginLookupError(GENERIC_LOGIN_ERROR);
      return;
    }

    const poolForTrialCheck = isSuperAdminLoginToggle
      ? multiMatches
      : singleMatches.length > 0
      ? singleMatches
      : multiMatches;

    for (const rec of poolForTrialCheck) {
      const allowedByTrial = await checkLoginTrialNotExpired(rec, (msg) => {
        setLoginLookupError(msg);
        setLoggingInDirect(false);
      });
      if (!allowedByTrial) return;
    }

    const passMap = readLocalPasswordMap();
    const savedMaster =
      typeof window !== 'undefined'
        ? localStorage.getItem(MASTER_PASS_STORAGE_KEY)
        : null;

    const primaryMulti = multiMatches[0] || null;
    const configuredMaster = primaryMulti?.master_password || savedMaster;
    const matchesMasterPassword =
      Boolean(primaryMulti) &&
      Boolean(configuredMaster) &&
      enteredSecret.length >= 4 &&
      enteredSecret === configuredMaster;

    if (isSuperAdminLoginToggle && primaryMulti) {
      if (matchesMasterPassword) {
        if (typeof window !== 'undefined') {
          localStorage.setItem(MASTER_PASS_STORAGE_KEY, enteredSecret);
        }
        await completeSessionAndNavigate(primaryMulti, 'owner', true);
        return;
      }

      const passwordMatchedOutlets = multiMatches.filter((out) => {
        const storedOutPass = getStoredPasswordForOutlet(out, passMap);
        return Boolean(storedOutPass && enteredSecret === storedOutPass);
      });

      if (passwordMatchedOutlets.length === 1) {
        await finalizeBranchLoginForOutlet(
          passwordMatchedOutlets[0],
          enteredSecret
        );
        return;
      }

      if (passwordMatchedOutlets.length > 1) {
        setLoggingInDirect(false);
        setCandidateOutletsForPicker(passwordMatchedOutlets);
        return;
      }

      setLoggingInDirect(false);
      setLoginLookupError(GENERIC_LOGIN_ERROR);
      return;
    }

    if (multiMatches.length > 0 && matchesMasterPassword) {
      setLoggingInDirect(false);
      setLoginLookupError(GENERIC_LOGIN_ERROR);
      return;
    }

    const normalPool = singleMatches.length > 0 ? singleMatches : multiMatches;
    const branchMatchedOutlets = normalPool.filter((out) => {
      const storedOutPass = getStoredPasswordForOutlet(out, passMap);
      return Boolean(storedOutPass && enteredSecret === storedOutPass);
    });

    if (branchMatchedOutlets.length === 1) {
      await finalizeBranchLoginForOutlet(branchMatchedOutlets[0], enteredSecret);
      return;
    }

    if (branchMatchedOutlets.length > 1) {
      setLoggingInDirect(false);
      setCandidateOutletsForPicker(branchMatchedOutlets);
      return;
    }

    setLoggingInDirect(false);
    setLoginLookupError(GENERIC_LOGIN_ERROR);
  };

  const handleClosePinModal = () => {
    setSelectedRestaurant(null);
    setLoginStep('branch_pin');
    setMalikMasterPass('');
    setPin('');
    setErrorMsg('');
    setVerifying(false);
    setIsForgotMode(false);
    setResetTargetRole('owner');
    setRecoveryPhone('');
    setNewPin('');
    setResetSuccessMsg('');
  };

  const handleStartForgotMode = (targetRole: ResetTargetRole) => {
    setResetTargetRole(targetRole);
    setIsForgotMode(true);
    setRecoveryPhone('');
    setNewPin('');
    setErrorMsg('');
    setResetSuccessMsg('');
  };

  const handleMalikMasterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestaurant || verifying) return;

    const cleanPass = malikMasterPass.trim();
    if (cleanPass.length < 4) {
      setErrorMsg('Master Password must be at least 4 characters.');
      return;
    }

    const savedMaster = localStorage.getItem(MASTER_PASS_STORAGE_KEY);
    const expectedMaster = selectedRestaurant.master_password || savedMaster;
    if (expectedMaster && cleanPass !== expectedMaster) {
      setErrorMsg('Incorrect Master Password!');
      return;
    }

    setVerifying(true);
    setErrorMsg('');

    const allowedByTrial = await checkLoginTrialNotExpired(selectedRestaurant, (msg) => {
      setErrorMsg(msg);
      setVerifying(false);
    });
    if (!allowedByTrial) return;

    localStorage.setItem(MASTER_PASS_STORAGE_KEY, cleanPass);
    await completeSessionAndNavigate(selectedRestaurant, 'owner', true);
  };

  const handlePinLogin = async (e?: React.FormEvent, enteredPin?: string) => {
    if (e) e.preventDefault();
    const activePin = enteredPin ?? pin;
    if (!selectedRestaurant || activePin.length !== 6 || verifying) return;

    setVerifying(true);
    setErrorMsg('');

    const allowedByTrial = await checkLoginTrialNotExpired(selectedRestaurant, (msg) => {
      setErrorMsg(msg);
      setVerifying(false);
    });
    if (!allowedByTrial) return;

    const isOwner =
      selectedRestaurant.owner_pin && activePin === selectedRestaurant.owner_pin;
    const isStaff =
      selectedRestaurant.staff_pin && activePin === selectedRestaurant.staff_pin;

    if (isOwner || isStaff) {
      const role: 'owner' | 'staff' = isOwner ? 'owner' : 'staff';
      await completeSessionAndNavigate(selectedRestaurant, role, false);
    } else {
      setErrorMsg('Incorrect PIN! Please enter a valid 6-digit PIN.');
      setPin('');
      setVerifying(false);
    }
  };

  const handlePinChange = (rawVal: string) => {
    const digitsOnly = rawVal.replace(/\D/g, '').slice(0, 6);
    setPin(digitsOnly);
    setErrorMsg('');

    if (digitsOnly.length === 6) {
      handlePinLogin(undefined, digitsOnly);
    }
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestaurant) return;
    setErrorMsg('');
    setResetSuccessMsg('');

    const roleLabel = resetTargetRole === 'owner' ? 'Branch' : 'Staff';
    const cleanPhone = recoveryPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit registered owner mobile number.');
      return;
    }
    if (newPin.length !== 6) {
      setErrorMsg(`Please enter a new 6-digit ${roleLabel} PIN.`);
      return;
    }

    if (!selectedRestaurant.owner_phone) {
      setErrorMsg(
        'No mobile number is linked with this restaurant. Please contact support.'
      );
      return;
    }

    if (cleanPhone !== selectedRestaurant.owner_phone) {
      setErrorMsg('Mobile number does not match! Enter the registered owner number.');
      return;
    }

    setResettingPin(true);

    const updatePayload =
      resetTargetRole === 'owner' ? { owner_pin: newPin } : { staff_pin: newPin };

    const { error } = await supabase
      .from('restaurants')
      .update(updatePayload)
      .eq('id', selectedRestaurant.id);

    setResettingPin(false);

    if (error) {
      setErrorMsg(`Failed to update ${roleLabel} PIN. Please try again.`);
      return;
    }

    const updatedRest: Restaurant = {
      ...selectedRestaurant,
      ...updatePayload,
    };
    setSelectedRestaurant(updatedRest);
    setRestaurants((prev) =>
      prev.map((r) => (r.id === updatedRest.id ? updatedRest : r))
    );

    setResetSuccessMsg(
      `${roleLabel} PIN has been reset! Please sign in with your new PIN.`
    );
    setTimeout(() => {
      setIsForgotMode(false);
      setPin('');
      setRecoveryPhone('');
      setNewPin('');
      setResetSuccessMsg('');
    }, 1500);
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

  const initiateRazorpayCheckout = async (params: {
    plan: PricingPlan;
    mode: OutletTabMode;
    phone?: string;
    restaurantName?: string;
    onSuccess: (paymentId?: string) => Promise<void> | void;
    onFinally: () => void;
    onErrorMessage: (msg: string) => void;
  }) => {
    const {
      plan,
      mode,
      phone,
      restaurantName,
      onSuccess,
      onFinally,
      onErrorMessage,
    } = params;
    const label = `${plan.duration} (${plan.price})`;

    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        onErrorMessage('Unable to load Razorpay gateway. Please check your connection.');
        onFinally();
        return;
      }

      const res = await fetch('/api/razorpay/create-subscription-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: plan.amount,
          planId: plan.id,
          planName: plan.duration,
          outletMode: mode,
          restaurantName: restaurantName || undefined,
          ownerPhone: phone || undefined,
        }),
      });

      const orderData = await res.json();
      if (!res.ok || !orderData.orderId) {
        onErrorMessage(orderData.error || 'Failed to create subscription order');
        onFinally();
        return;
      }

      const options = {
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'RestroSync POS',
        description: `${label} • ${
          mode === 'multiple' ? 'Multiple Outlets' : 'Single Outlet'
        }`,
        order_id: orderData.orderId,
        theme: {
          color: '#ea580c',
        },
        handler: async function (response: { razorpay_payment_id?: string }) {
          try {
            await onSuccess(response?.razorpay_payment_id);
          } finally {
            onFinally();
          }
        },
        modal: {
          ondismiss: function () {
            onFinally();
          },
        },
      };

      const RazorpayConstructor = (
        window as unknown as { Razorpay: new (opts: unknown) => { open: () => void } }
      ).Razorpay;
      const rzp = new RazorpayConstructor(options);
      rzp.open();
    } catch {
      onErrorMessage('Something went wrong while opening Razorpay.');
      onFinally();
    }
  };

  const handleSelectPlanOpenRegistration = (plan: PricingPlan, mode: OutletTabMode) => {
    setPlanErrorMsg(null);
    const label = `${plan.duration} (${plan.price})`;
    handleOpenRegisterModal(label, mode, plan.id, plan.amount, false);
  };

  const handleOpenRegisterModal = (
    planName = '7-Day Trial • 1 Month',
    mode: OutletTabMode = 'single',
    planId = '1_month',
    amount = 599,
    isTrial = true
  ) => {
    setMobileNavOpen(false);
    setIsTrialFlow(isTrial);
    setSelectedPlanId(planId);
    setSelectedPlanLabel(planName);
    setSelectedPlanAmount(amount);
    setOutletMode(mode);
    setOutletLabel('');
    setRegName('');
    setRegCity('');
    setRegPhone('');
    setRegEmail('');
    setRegPassword('');
    setRegConfirmPassword('');
    setRegTables(10);
    setRegOwnerPin('');
    setRegStaffPin('');
    setRegMalikPassword(
      typeof window !== 'undefined'
        ? localStorage.getItem(MASTER_PASS_STORAGE_KEY) || ''
        : ''
    );
    setRegError('');
    setShowRegisterModal(true);
  };

  const completeRestaurantInsertion = async (
    cleanPhone: string,
    cleanEmail: string,
    cleanPassword: string,
    cleanOutletLabel: string,
    isPaidForThisPlan: boolean
  ): Promise<boolean> => {
    setRegistering(true);

    const finalTables = regTables > 0 ? regTables : 10;
    const now = new Date();
    const expiryDate = isPaidForThisPlan
      ? getCalendarExpiryDate(selectedPlanId, selectedPlanLabel, now)
      : new Date(now.getTime() + TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000);

    const basePayload = {
      name: regName.trim(),
      city: regCity.trim(),
      phone: cleanPhone,
      owner_phone: cleanPhone,
      total_tables: finalTables,
      subscription_status: isPaidForThisPlan ? 'active' : 'free_trial',
      plan_type: selectedPlanId,
      selected_plan: selectedPlanLabel,
      trial_ends_at: expiryDate.toISOString(),
    };

    let savedOutletMode: OutletTabMode = outletMode;
    let savedOutletLabel: string | null =
      outletMode === 'multiple' ? cleanOutletLabel : null;
    const savedMasterPassword =
      outletMode === 'multiple' ? regMalikPassword.trim() || null : null;

    const fullPayload = {
      ...basePayload,
      email: cleanEmail || null,
      login_password: cleanPassword || null,
      master_password: savedMasterPassword,
      outlet_mode: outletMode,
      outlet_label: savedOutletLabel,
    };

    let insertResult = await supabase
      .from('restaurants')
      .insert([fullPayload])
      .select()
      .single();

    if (insertResult.error) {
      const errText = insertResult.error.message.toLowerCase();
      const isMissingColumnError =
        errText.includes('outlet_mode') ||
        errText.includes('outlet_label') ||
        errText.includes('email') ||
        errText.includes('login_password') ||
        errText.includes('master_password') ||
        errText.includes('column') ||
        errText.includes('schema cache');

      if (isMissingColumnError) {
        insertResult = await supabase
          .from('restaurants')
          .insert([basePayload])
          .select()
          .single();
        savedOutletMode = 'single';
        savedOutletLabel = null;
      }
    }

    const { data, error } = insertResult;
    setRegistering(false);

    if (error || !data) {
      setRegError(error?.message || 'Registration failed. Please try again.');
      return false;
    }

    if (cleanPassword) {
      saveLocalPasswordForRestaurant(data.id, cleanEmail, cleanPhone, cleanPassword);
    }

    await claimSingleRoleSession(data.id, 'owner');

    if (savedOutletMode === 'multiple') {
      const cleanMaster = regMalikPassword.trim();
      if (cleanMaster.length >= 4) {
        localStorage.setItem(MASTER_PASS_STORAGE_KEY, cleanMaster);
      }
      localStorage.setItem(MALIK_VAULT_UNLOCKED_KEY, '1');
    } else {
      localStorage.removeItem(MALIK_VAULT_UNLOCKED_KEY);
    }

    const createdRest: Restaurant = {
      ...(data as Restaurant),
      email: cleanEmail || null,
      login_password: cleanPassword || null,
      master_password: savedMasterPassword,
      outlet_mode: savedOutletMode,
      outlet_label: savedOutletLabel,
    };

    localStorage.setItem(
      'restro_session',
      JSON.stringify({
        restaurantId: data.id,
        restaurantName: formatRestaurantDisplayName(createdRest),
        brandName: data.name,
        outletLabel: createdRest.outlet_label,
        outletMode: savedOutletMode,
        ownerPhone: cleanPhone,
        city: data.city,
        totalTables: data.total_tables,
        role: 'owner',
      })
    );

    router.replace('/dashboard');
    return true;
  };

  const handleRegisterRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (registering) return;
    setRegError('');

    const cleanPhone = regPhone.replace(/\D/g, '');
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPassword = regPassword.trim();
    const cleanConfirmPassword = regConfirmPassword.trim();
    const cleanOutletLabel = outletLabel.trim();
    const cleanMasterPass = regMalikPassword.trim();

    if (!regName.trim() || !regCity.trim()) {
      setRegError('Restaurant name and city are required.');
      return;
    }
    if (outletMode === 'multiple' && !cleanOutletLabel) {
      setRegError('Please enter the Outlet / Location Name for multiple outlets.');
      return;
    }
    if (outletMode === 'multiple' && cleanMasterPass.length < 4) {
      setRegError('Please set a Malik Master Password (minimum 4 characters).');
      return;
    }
    if (cleanPhone.length !== 10 && !cleanEmail) {
      setRegError('Please enter a valid 10-digit Mobile Number or Email Address.');
      return;
    }
    if (cleanPhone && cleanPhone.length !== 10) {
      setRegError('Please enter a valid 10-digit Owner Mobile Number.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRegError('Please enter a valid email address.');
      return;
    }
    if (cleanPassword.length < 4) {
      setRegError('Please set an account password (minimum 4 characters) for login.');
      return;
    }
    if (cleanPassword !== cleanConfirmPassword) {
      setRegError('Password and Confirm Password do not match.');
      return;
    }

    const isPaidPlan =
      !isTrialFlow && !selectedPlanLabel.toLowerCase().includes('trial');

    setRegistering(true);

    if (!isPaidPlan && cleanPhone.length === 10) {
      const trialCheck = await checkTrialEligibilityForPhone(cleanPhone);
      if (!trialCheck.allowed) {
        setRegistering(false);
        setRegError(
          trialCheck.message ||
            'This mobile number has already used its 7-day free trial.'
        );
        return;
      }
    }

    const allowed = await checkOutletLimitBeforeProceed(
      cleanPhone,
      outletMode,
      selectedPlanId,
      selectedPlanLabel
    );

    if (!allowed) {
      setRegistering(false);
      const maxOut = getPlanMaxOutlets(selectedPlanId, selectedPlanLabel, outletMode);
      setRegError(
        `Outlet limit reached for ${cleanPhone}! This plan allows up to ${maxOut} outlet${
          maxOut === 1 ? '' : 's'
        }.`
      );
      return;
    }

    if (isPaidPlan && selectedPlanAmount > 0) {
      const planObj: PricingPlan = {
        id: selectedPlanId,
        duration: selectedPlanLabel.split(' (')[0],
        subtitle: '',
        price: `₹${selectedPlanAmount.toLocaleString('en-IN')}`,
        amount: selectedPlanAmount,
        maxOutlets: getPlanMaxOutlets(selectedPlanId, selectedPlanLabel, outletMode),
        badge: null,
        popular: false,
        features: [],
      };

      await initiateRazorpayCheckout({
        plan: planObj,
        mode: outletMode,
        phone: cleanPhone || undefined,
        restaurantName: regName.trim(),
        onFinally: () => setRegistering(false),
        onErrorMessage: (msg) => setRegError(msg),
        onSuccess: async () => {
          await completeRestaurantInsertion(
            cleanPhone,
            cleanEmail,
            cleanPassword,
            cleanOutletLabel,
            true
          );
        },
      });
      return;
    }

    await completeRestaurantInsertion(
      cleanPhone,
      cleanEmail,
      cleanPassword,
      cleanOutletLabel,
      false
    );
  };

  const isDark = uiTheme === 'dark';
  const activeResetLabel = resetTargetRole === 'owner' ? 'Branch' : 'Staff';
  const displayedPlans =
    pricingTab === 'single' ? SINGLE_OUTLET_PLANS : MULTIPLE_OUTLET_PLANS;
  const isSelectedMultiOutlet = selectedRestaurant?.outlet_mode === 'multiple';
  const isSelectedLifetimePlan = isLifetimePlanRecord(selectedRestaurant);

  const isPaidPlanSelected =
    !isTrialFlow && !selectedPlanLabel.toLowerCase().includes('trial');
  const isSingleLocked = isPaidPlanSelected && outletMode === 'multiple';
  const isMultipleLocked = isPaidPlanSelected && outletMode === 'single';

  const activeOutletCount = restaurants.length;
  const totalTablesCount = restaurants.reduce(
    (sum, r) => sum + (Number(r.total_tables) || 0),
    0
  );

  return (
    <div
      className={`min-h-screen w-full flex flex-col text-sm lg:text-[15px] transition-colors duration-200 overflow-x-clip ${
        isDark
          ? 'bg-[#0d1322] text-slate-100'
          : 'bg-gradient-to-b from-slate-50 via-white to-slate-100 text-slate-900'
      }`}
    >
      {/* Full-Width Sticky Top Bar */}
      <header
        className={`w-full sticky top-0 z-30 border-b backdrop-blur-md transition-colors ${
          isDark
            ? 'bg-[#121a2e]/95 border-slate-800/90'
            : 'bg-white/95 border-slate-200/90'
        }`}
      >
        <div className="w-full px-3 sm:px-6 h-16 lg:h-[68px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle Navigation Menu"
              className={`lg:hidden p-2 rounded-xl border transition shrink-0 ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-800'
                  : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="bg-orange-600 text-white p-2 rounded-xl shadow-sm">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <span className="text-lg sm:text-xl lg:text-2xl font-extrabold tracking-tight whitespace-nowrap">
                Restro<span className="text-orange-600">Sync</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Dark / Light Theme Switcher */}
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
                    ? 'bg-indigo-600 text-white shadow-sm'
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
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="hidden sm:inline">Light</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenLoginModal}
              className={`px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 border transition whitespace-nowrap shrink-0 cursor-pointer ${
                isDark
                  ? 'bg-[#18223a] hover:bg-[#202d4d] text-white border-slate-700'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
              }`}
            >
              <LogIn className="w-4 h-4 text-orange-500 shrink-0" />
              <span>Login</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleOpenRegisterModal('7-Day Trial', 'single', '1_month', 599, true)
              }
              className="bg-orange-600 hover:bg-orange-700 text-white px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Sign Up</span>
            </button>
          </div>
        </div>
      </header>

      {/* Full-Width Workspace Shell: Sticky Left Sidebar + Expanding Main Content */}
      <div className="flex-1 w-full flex items-stretch relative">
        {/* Mobile Sidebar Drawer */}
        {mobileNavOpen && (
          <div
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className={`w-64 h-full p-4 flex flex-col justify-between border-r overflow-y-auto ${
                isDark
                  ? 'bg-[#121a2e] border-slate-800 text-slate-200'
                  : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-orange-500">
                    Workspace Menu
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-slate-800/40"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <nav className="space-y-1 text-xs font-bold">
                  <a
                    href="#overview"
                    onClick={() => setMobileNavOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl ${
                      isDark
                        ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
                        : 'bg-orange-50 text-orange-700'
                    }`}
                  >
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    <span>Overview &amp; Sign In</span>
                  </a>
                  <a
                    href="#features"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-orange-500/10"
                  >
                    <ChefHat className="w-4 h-4 shrink-0" />
                    <span>POS, QR &amp; KDS</span>
                  </a>
                  <a
                    href="#pricing"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-orange-500/10"
                  >
                    <Crown className="w-4 h-4 shrink-0" />
                    <span>Plans &amp; Pricing</span>
                  </a>
                  <a
                    href="#faq"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-orange-500/10"
                  >
                    <Bell className="w-4 h-4 shrink-0" />
                    <span>Help &amp; FAQ</span>
                  </a>
                </nav>
              </div>

              <div className="space-y-2 pt-4 border-t border-slate-800/40">
                <button
                  type="button"
                  onClick={handleOpenLoginModal}
                  className="w-full py-2.5 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold transition"
                >
                  Account Login
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Sticky Desktop Left Sidebar */}
        <aside
          className={`hidden lg:flex w-64 xl:w-72 shrink-0 flex-col justify-between border-r p-4 xl:p-5 sticky top-16 lg:top-[68px] min-h-[calc(100vh-68px)] max-h-[calc(100vh-68px)] overflow-y-auto z-20 ${
            isDark
              ? 'bg-[#121a2e] border-slate-800/90'
              : 'bg-white border-slate-200/90'
          }`}
        >
          <div className="space-y-6">
            <div>
              <p
                className={`px-3 text-xs font-extrabold uppercase tracking-wider mb-2.5 ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Navigation
              </p>
              <nav className="space-y-1.5 text-sm font-bold">
                <a
                  href="#overview"
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition ${
                    isDark
                      ? 'bg-[#1b2744] text-white border border-indigo-500/30'
                      : 'bg-orange-50 text-orange-700 border border-orange-200/70'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4 text-orange-500 shrink-0" />
                  <span>Dashboard &amp; Auth</span>
                </a>
                <a
                  href="#features"
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition ${
                    isDark
                      ? 'text-slate-300 hover:bg-[#18223a] hover:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span>QR Menu &amp; Live KDS</span>
                </a>
                <a
                  href="#pricing"
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition ${
                    isDark
                      ? 'text-slate-300 hover:bg-[#18223a] hover:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Crown className="w-4 h-4 shrink-0" />
                  <span>Plans &amp; Pricing</span>
                </a>
                <a
                  href="#faq"
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition ${
                    isDark
                      ? 'text-slate-300 hover:bg-[#18223a] hover:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Activity className="w-4 h-4 shrink-0" />
                  <span>Quick FAQ</span>
                </a>
              </nav>
            </div>

            <div>
              <p
                className={`px-3 text-xs font-extrabold uppercase tracking-wider mb-2.5 ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Quick Actions
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleOpenLoginModal}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-extrabold transition cursor-pointer ${
                    isDark
                      ? 'bg-orange-600 hover:bg-orange-700 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  <span>Sign In to Account</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleOpenRegisterModal('7-Day Trial', 'single', '1_month', 599, true)
                  }
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs lg:text-sm font-bold border transition cursor-pointer ${
                    isDark
                      ? 'border-slate-700/80 text-slate-200 hover:bg-[#18223a]'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>Start 7-Day Trial</span>
                  <Sparkles className="w-4 h-4 text-orange-500 shrink-0" />
                </button>
              </div>
            </div>
          </div>

          <div
            className={`p-3.5 rounded-2xl border text-xs ${
              isDark
                ? 'bg-[#172138] border-slate-700/70 text-slate-300'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <p className="font-extrabold text-xs uppercase tracking-wider text-orange-500">
              Desktop Apps
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleDesktopAppDownload('windows')}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                  isDark
                    ? 'bg-[#121a2e] border-slate-700 hover:border-orange-500 text-slate-200'
                    : 'bg-white border-slate-200 hover:border-orange-500 text-slate-800'
                }`}
              >
                <Monitor className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                <span>Win</span>
              </button>
              <button
                type="button"
                onClick={() => handleDesktopAppDownload('mac')}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                  isDark
                    ? 'bg-[#121a2e] border-slate-700 hover:border-orange-500 text-slate-200'
                    : 'bg-white border-slate-200 hover:border-orange-500 text-slate-800'
                }`}
              >
                <Laptop className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                <span>Mac</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Expanding Main Content Area */}
        <main className="flex-1 min-w-0 px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
          {/* Header Banner & Instant Account Access */}
          <section id="overview" className="space-y-5">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    RestroSync Operations Console
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full ${
                      isDark
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" /> 7-Day Free Trial (1 Per Mobile)
                  </span>
                </div>
                <p
                  className={`text-sm lg:text-[15px] mt-1.5 ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Sign in with your registered Email or Mobile Number &amp; Password, or create a
                  new restaurant account to launch POS, QR Ordering &amp; Live KDS.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenLoginModal}
                  className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm transition cursor-pointer"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>Login to Dashboard</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleOpenRegisterModal('7-Day Trial', 'single', '1_month', 599, true)
                  }
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 border transition cursor-pointer ${
                    isDark
                      ? 'bg-[#18223a] hover:bg-[#202d4d] text-white border-slate-700'
                      : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-300'
                  }`}
                >
                  <UserPlus className="w-4 h-4 text-orange-500 shrink-0" />
                  <span>Create Account</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDesktopAppDownload('windows')}
                  className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                    isDark
                      ? 'bg-[#141d33] hover:bg-[#1c2845] text-slate-200 border-slate-700/80'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Monitor className="w-4 h-4 text-orange-500 shrink-0" />
                  <span>Windows</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDesktopAppDownload('mac')}
                  className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                    isDark
                      ? 'bg-[#141d33] hover:bg-[#1c2845] text-slate-200 border-slate-700/80'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Laptop className="w-4 h-4 text-orange-500 shrink-0" />
                  <span>Mac</span>
                </button>
              </div>
            </div>

            {appDownloadNotice && (
              <div
                className={`flex items-center justify-between gap-2 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold border ${
                  isDark
                    ? 'bg-orange-500/15 border-orange-500/40 text-orange-200'
                    : 'bg-orange-50 border-orange-200 text-orange-800'
                }`}
              >
                <span>{appDownloadNotice}</span>
                <button
                  type="button"
                  onClick={() => setAppDownloadNotice(null)}
                  className="font-extrabold px-1.5"
                >
                  ×
                </button>
              </div>
            )}

            {/* Top KPI Cards Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div
                className={`rounded-2xl p-5 border transition ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90 shadow-lg'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-extrabold">
                    {activeOutletCount > 0 ? `${activeOutletCount} Live` : '100% Cloud'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full">
                    <TrendingUp className="w-3.5 h-3.5" /> Real-time
                  </span>
                </div>
                <p
                  className={`text-xs lg:text-sm mt-1.5 ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Active Restaurants &amp; Outlets
                </p>
                <div className="mt-4 h-1.5 w-full rounded-full bg-indigo-500/15 overflow-hidden">
                  <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-orange-500" />
                </div>
              </div>

              <div
                className={`rounded-2xl p-5 border transition ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90 shadow-lg'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-extrabold">
                    {totalTablesCount > 0 ? `${totalTablesCount} Tables` : 'Instant QR'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full">
                    <QrCode className="w-3.5 h-3.5" /> Zero App
                  </span>
                </div>
                <p
                  className={`text-xs lg:text-sm mt-1.5 ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Configured Table Ordering Capacity
                </p>
                <div className="mt-4 h-1.5 w-full rounded-full bg-amber-500/15 overflow-hidden">
                  <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-amber-400 to-orange-500" />
                </div>
              </div>

              <div
                className={`rounded-2xl p-5 border transition ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90 shadow-lg'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-extrabold">Live KOT</span>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-cyan-400 bg-cyan-500/10 px-2.5 py-0.5 rounded-full">
                    <ChefHat className="w-3.5 h-3.5" /> Kitchen KDS
                  </span>
                </div>
                <p
                  className={`text-xs lg:text-sm mt-1.5 ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Instant Order Tickets &amp; Prep Status
                </p>
                <div className="mt-4 h-1.5 w-full rounded-full bg-cyan-500/15 overflow-hidden">
                  <div className="h-full w-5/6 rounded-full bg-gradient-to-r from-cyan-400 to-indigo-500" />
                </div>
              </div>

              <div
                className={`rounded-2xl p-5 border transition ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90 shadow-lg'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-extrabold">₹599 / mo</span>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-orange-400 bg-orange-500/10 px-2.5 py-0.5 rounded-full">
                    <Wallet className="w-3.5 h-3.5" /> Cash &amp; UPI
                  </span>
                </div>
                <p
                  className={`text-xs lg:text-sm mt-1.5 ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Transparent Billing &amp; Multi-Outlet Plans
                </p>
                <div className="mt-4 h-1.5 w-full rounded-full bg-orange-500/15 overflow-hidden">
                  <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-orange-500 to-pink-500" />
                </div>
              </div>
            </div>

            {/* Analytics & Order Status Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div
                className={`lg:col-span-8 rounded-2xl p-5 sm:p-6 border flex flex-col justify-between ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90 shadow-lg'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div>
                    <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-orange-500" />
                      <span>Order Volume &amp; Table Velocity</span>
                    </h2>
                    <p
                      className={`text-xs lg:text-sm mt-0.5 ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Dine-in tables, QR carts &amp; KOT throughput overview
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 text-pink-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-pink-500" /> Dine-In
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-lime-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-lime-400" /> QR / Takeaway
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-9 gap-2 sm:gap-3 items-end h-44 pt-4 border-b border-slate-700/30 pb-3">
                  {MONTHLY_CHART_DATA.map((col) => (
                    <div
                      key={col.label}
                      className="flex flex-col items-center justify-end h-full gap-1.5"
                    >
                      <div className="w-full flex items-end justify-center gap-0.5 sm:gap-1 h-32">
                        <div
                          style={{ height: `${Math.min(100, col.sales + 20)}%` }}
                          className="w-2 sm:w-2.5 rounded-t-md bg-pink-500/85 transition-all"
                        />
                        <div
                          style={{ height: `${Math.min(100, col.orders + 20)}%` }}
                          className="w-2 sm:w-2.5 rounded-t-md bg-lime-400/85 transition-all"
                        />
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {col.label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
                  <div
                    className={`p-4 rounded-xl border flex items-center justify-between ${
                      isDark
                        ? 'bg-[#11192c] border-slate-800'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-400">
                        Single Outlet Trial
                      </p>
                      <p className="text-base lg:text-lg font-extrabold mt-0.5">7 Days Free</p>
                      <p className="text-xs text-emerald-400 font-bold">
                        QR + KDS + Billing
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenRegisterModal('7-Day Trial', 'single', '1_month', 599, true)
                      }
                      className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-extrabold transition cursor-pointer"
                    >
                      Start →
                    </button>
                  </div>

                  <div
                    className={`p-4 rounded-xl border flex items-center justify-between ${
                      isDark
                        ? 'bg-[#11192c] border-slate-800'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-400">
                        Existing Account
                      </p>
                      <p className="text-base lg:text-lg font-extrabold mt-0.5">Owner / Super Admin</p>
                      <p className="text-xs text-indigo-400 font-bold">
                        Email or Mobile Login
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenLoginModal}
                      className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                        isDark
                          ? 'bg-[#19243f] border-slate-700 text-white hover:bg-[#223154]'
                          : 'bg-white border-slate-300 text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      Login →
                    </button>
                  </div>
                </div>
              </div>

              <div
                className={`lg:col-span-4 rounded-2xl p-5 sm:p-6 border flex flex-col justify-between ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90 shadow-lg'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold">
                    Kitchen &amp; Billing Split
                  </h2>
                  <p
                    className={`text-xs lg:text-sm mt-0.5 ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Streamlined sync from table order to final bill
                  </p>

                  <div className="mt-5 flex items-center justify-center">
                    <div
                      className={`w-36 h-36 rounded-full flex items-center justify-center border-8 ${
                        isDark
                          ? 'border-indigo-500/70 bg-[#11192c]'
                          : 'border-orange-500/80 bg-orange-50/40'
                      }`}
                    >
                      <div className="text-center">
                        <span className="text-2xl font-extrabold block">
                          {activeOutletCount}
                        </span>
                        <span className="text-xs font-bold text-slate-400">
                          Outlets Listed
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 space-y-2.5 text-xs lg:text-sm">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-bold">
                        <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                        QR Table Ordering
                      </span>
                      <span className="font-extrabold text-slate-400">Instant</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-bold">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                        Live Kitchen Display
                      </span>
                      <span className="font-extrabold text-slate-400">Real-Time</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-bold">
                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-400" />
                        Cash &amp; UPI Settlement
                      </span>
                      <span className="font-extrabold text-slate-400">Verified</span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-700/30">
                  <button
                    type="button"
                    onClick={handleOpenLoginModal}
                    className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-extrabold transition cursor-pointer"
                  >
                    Sign In to Manage Outlets →
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Core Features & 3-Step Setup */}
          <section id="features" className="space-y-6 scroll-mt-20">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              <div
                className={`p-5 sm:p-6 rounded-2xl border transition ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center mb-4">
                  <QrCode className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-base lg:text-lg">
                  1. Auto Table QR &amp; Cart
                </h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Dedicated QR code for every table. Customers scan and order directly without
                  installing an app.
                </p>
              </div>

              <div
                className={`p-5 sm:p-6 rounded-2xl border transition ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-4">
                  <ChefHat className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-base lg:text-lg">
                  2. Live Kitchen Display (KDS)
                </h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Get instant alerts and live KOT tickets on the kitchen screen as soon as an order
                  arrives.
                </p>
              </div>

              <div
                className={`p-5 sm:p-6 rounded-2xl border transition ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center mb-4">
                  <Receipt className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-base lg:text-lg">
                  3. Easy Menu &amp; Billing
                </h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Real-time dish availability toggle, Cash/UPI settlement, and daily sales tracking.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              <div
                className={`p-5 sm:p-6 rounded-2xl border ${
                  isDark
                    ? 'bg-[#141d33] border-slate-800/80'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-orange-400 bg-orange-500/15 px-3 py-0.5 rounded-full">
                  Step 01
                </span>
                <h3 className="font-extrabold text-base lg:text-lg mt-3">
                  Register &amp; Configure Tables
                </h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Create your restaurant account, set your login credentials &amp; passwords, and enter
                  your table count.
                </p>
              </div>

              <div
                className={`p-5 sm:p-6 rounded-2xl border ${
                  isDark
                    ? 'bg-[#141d33] border-slate-800/80'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-orange-400 bg-orange-500/15 px-3 py-0.5 rounded-full">
                  Step 02
                </span>
                <h3 className="font-extrabold text-base lg:text-lg mt-3">
                  Share QR &amp; Open Kitchen Screen
                </h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Guests scan table QRs to browse and place orders while kitchen staff track KOTs
                  live.
                </p>
              </div>

              <div
                className={`p-5 sm:p-6 rounded-2xl border ${
                  isDark
                    ? 'bg-[#141d33] border-slate-800/80'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-orange-400 bg-orange-500/15 px-3 py-0.5 rounded-full">
                  Step 03
                </span>
                <h3 className="font-extrabold text-base lg:text-lg mt-3">
                  Settle Bills &amp; Track Sales
                </h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Manage Cash/UPI payments, search invoices or UTRs, and monitor daily or multi-outlet
                  sales.
                </p>
              </div>
            </div>
          </section>

          {/* Pricing Section */}
          <section id="pricing" className="scroll-mt-20 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-1 rounded-full mb-2 ${
                    isDark
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" /> Simple &amp; Transparent Plans
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold">
                  Choose the Best Plan for Your Restaurant
                </h2>
                <p
                  className={`text-xs sm:text-sm lg:text-[15px] mt-1 ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Select a plan to open registration, fill details, complete payment, and launch your
                  dashboard.
                </p>
              </div>

              <div
                className={`inline-flex p-1 rounded-2xl border self-start md:self-auto shrink-0 max-w-full overflow-x-auto ${
                  isDark
                    ? 'bg-[#11192c] border-slate-700/80'
                    : 'bg-slate-200/80 border-slate-300/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setPricingTab('single');
                    setPlanErrorMsg(null);
                  }}
                  className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    pricingTab === 'single'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <Store className="w-4 h-4 shrink-0" />
                  <span>Single Outlet</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPricingTab('multiple');
                    setPlanErrorMsg(null);
                  }}
                  className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    pricingTab === 'multiple'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>Multiple Outlets</span>
                </button>
              </div>
            </div>

            {planErrorMsg && (
              <div className="bg-red-500/15 border border-red-500/40 text-red-400 px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold">
                {planErrorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4">
              {displayedPlans.map((plan) => {
                const isLifetime = plan.id.includes('lifetime');
                return (
                  <div
                    key={plan.id}
                    className={`rounded-3xl p-5 flex flex-col justify-between transition relative border ${
                      plan.popular
                        ? isDark
                          ? 'bg-[#1a2644] text-white border-2 border-orange-500 shadow-xl'
                          : 'bg-slate-900 text-white border-2 border-orange-500 shadow-xl'
                        : isLifetime
                        ? isDark
                          ? 'bg-[#1c1b29] text-white border-2 border-amber-500/60'
                          : 'bg-gradient-to-b from-amber-50/80 to-white text-slate-900 border-2 border-amber-300 shadow-xs'
                        : isDark
                        ? 'bg-[#162038]/90 text-white border-slate-800/90 hover:border-orange-500/50'
                        : 'bg-white text-slate-900 border-slate-200 shadow-xs hover:border-orange-300'
                    }`}
                  >
                    {plan.popular && (
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-orange-600 text-white text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full shadow whitespace-nowrap">
                        Most Popular
                      </span>
                    )}

                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <h3 className="text-base lg:text-lg font-extrabold">{plan.duration}</h3>
                        {plan.badge && (
                          <span
                            className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                              plan.popular
                                ? 'bg-orange-500/20 text-orange-300'
                                : isLifetime
                                ? 'bg-amber-500/20 text-amber-300'
                                : isDark
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {plan.badge}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs mt-0.5 ${
                          plan.popular || isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {plan.subtitle}
                      </p>

                      <div className="mt-4 pb-4 border-b border-slate-700/30">
                        <span className="text-2xl sm:text-3xl font-extrabold">{plan.price}</span>
                        <span
                          className={`block text-xs mt-1 ${
                            plan.popular || isDark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {plan.perMonth || `${plan.duration} Plan`}
                        </span>
                      </div>

                      <ul className="mt-4 space-y-2.5 text-xs lg:text-sm">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                plan.popular ? 'text-orange-400' : 'text-emerald-400'
                              }`}
                            />
                            <span
                              className={
                                plan.popular || isDark ? 'text-slate-200' : 'text-slate-600'
                              }
                            >
                              {feat}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-6 space-y-2">
                      <button
                        type="button"
                        onClick={() => handleSelectPlanOpenRegistration(plan, pricingTab)}
                        className={`w-full py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                          plan.popular
                            ? 'bg-orange-600 hover:bg-orange-700 text-white shadow-md'
                            : isLifetime
                            ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                            : isDark
                            ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        Select {plan.price} &amp; Sign Up →
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleOpenRegisterModal(
                            `7-Day Trial • ${plan.duration} (${plan.price})`,
                            pricingTab,
                            plan.id,
                            plan.amount,
                            true
                          )
                        }
                        className={`w-full py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                          plan.popular || isDark
                            ? 'text-slate-300 hover:text-white'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        Start 7-Day Free Trial
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Built For Every Food Business */}
          <section className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-extrabold">Built for Every Food Business</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div
                className={`p-5 rounded-2xl border ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-3.5">
                  <Coffee className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-sm lg:text-base">Cafes &amp; Bakeries</h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Fast table QR ordering, quick stock toggles, and smooth counter billing.
                </p>
              </div>

              <div
                className={`p-5 rounded-2xl border ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center mb-3.5">
                  <Flame className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-sm lg:text-base">QSR &amp; Fast Food</h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Rapid kitchen ticket flow during peak rush hours without missed orders.
                </p>
              </div>

              <div
                className={`p-5 rounded-2xl border ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center mb-3.5">
                  <Wine className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-sm lg:text-base">Dine-In Restaurants</h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Organized table-wise order tracking, digital receipts, and payment splits.
                </p>
              </div>

              <div
                className={`p-5 rounded-2xl border ${
                  isDark
                    ? 'bg-[#162038]/90 border-slate-800/90'
                    : 'bg-white border-slate-200/90 shadow-xs'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-3.5">
                  <Layers className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-sm lg:text-base">Multi-Outlet Brands</h3>
                <p
                  className={`text-xs lg:text-sm mt-1.5 leading-relaxed ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  Centralized owner oversight across branches with individual branch passwords.
                </p>
              </div>
            </div>
          </section>

          {/* FAQ Section */}
          <section id="faq" className="scroll-mt-20 space-y-3 max-w-4xl">
            <h2 className="text-xl sm:text-2xl font-extrabold">Frequently Asked Questions</h2>
            <div className="space-y-2.5">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    className={`rounded-2xl border overflow-hidden ${
                      isDark
                        ? 'bg-[#162038]/90 border-slate-800/90'
                        : 'bg-white border-slate-200/90 shadow-xs'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 transition cursor-pointer"
                    >
                      <span className="font-extrabold text-sm lg:text-[15px]">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-orange-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div
                        className={`px-5 pb-4 text-xs lg:text-sm leading-relaxed border-t pt-3 ${
                          isDark
                            ? 'text-slate-300 border-slate-800'
                            : 'text-slate-600 border-slate-100'
                        }`}
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Footer */}
          <footer
            className={`pt-6 border-t flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs lg:text-sm ${
              isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
            }`}
          >
            <div className="flex items-center gap-2">
              <div className="bg-orange-600 text-white p-1.5 rounded-lg">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <span className="font-extrabold">RestroSync</span>
              <span>• Smart Restaurant POS, QR Table Ordering &amp; Live Kitchen Display</span>
            </div>

            <div className="flex flex-wrap items-center gap-4 font-bold">
              <a href="#pricing" className="hover:text-orange-500 transition">
                Plans &amp; Pricing
              </a>
              <button
                type="button"
                onClick={handleOpenLoginModal}
                className="hover:text-orange-500 transition cursor-pointer"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() =>
                  handleOpenRegisterModal('7-Day Trial', 'single', '1_month', 599, true)
                }
                className="hover:text-orange-500 transition cursor-pointer"
              >
                Sign Up
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Account Login Modal (Theme-Aware Dark/Light + Transparent Inputs) */}
      {showLoginLookupModal && (
        <div
          onClick={() => !loggingInDirect && setShowLoginLookupModal(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-50 overscroll-contain"
        >
          <style jsx>{`
            .rs-login-input,
            .rs-login-input:-webkit-autofill,
            .rs-login-input:-webkit-autofill:hover,
            .rs-login-input:-webkit-autofill:focus {
              background: transparent !important;
              background-color: transparent !important;
              -webkit-box-shadow: 0 0 0 1000px transparent inset !important;
              -webkit-text-fill-color: ${isDark ? '#ffffff' : '#0f172a'} !important;
              color: ${isDark ? '#ffffff' : '#0f172a'} !important;
              caret-color: ${isDark ? '#ffffff' : '#0f172a'} !important;
              transition: background-color 5000s ease-in-out 0s;
            }
            .rs-login-input::placeholder {
              color: ${isDark ? '#64748b' : '#94a3b8'} !important;
              -webkit-text-fill-color: ${isDark ? '#64748b' : '#94a3b8'} !important;
              opacity: 1;
            }
          `}</style>

          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-sm w-full p-5 sm:p-7 shadow-2xl relative text-center max-h-[92vh] overflow-y-auto overscroll-contain border transition-colors ${
              isDark
                ? 'bg-[#162038] text-slate-100 border-slate-700/80'
                : 'bg-white text-slate-900 border-slate-200'
            }`}
          >
            <button
              type="button"
              disabled={loggingInDirect}
              onClick={() => setShowLoginLookupModal(false)}
              className={`absolute right-4 top-4 p-2 rounded-full disabled:opacity-40 transition ${
                isDark
                  ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
              }`}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center justify-between gap-2 pr-8 mb-3 text-left">
              <div className="flex items-center gap-1.5 min-w-0">
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    isSuperAdminLoginToggle ? 'text-orange-500' : 'text-slate-400'
                  }`}
                />
                <span
                  className={`text-xs font-extrabold truncate ${
                    isDark ? 'text-slate-100' : 'text-slate-800'
                  }`}
                >
                  Login as Super Admin
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isSuperAdminLoginToggle}
                disabled={loggingInDirect}
                onClick={() => {
                  setIsSuperAdminLoginToggle((prev) => !prev);
                  setCandidateOutletsForPicker([]);
                  setLoginLookupError('');
                  setLoginMatchedLifetime(false);
                  setLoginAccountPassword('');
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                  isSuperAdminLoginToggle
                    ? 'bg-orange-600'
                    : isDark
                    ? 'bg-slate-700'
                    : 'bg-slate-200'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                    isSuperAdminLoginToggle ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3 ${
                isSuperAdminLoginToggle
                  ? 'bg-slate-900 text-amber-400 border border-slate-700'
                  : isDark
                  ? 'bg-orange-500/15 text-orange-400 border border-orange-500/30'
                  : 'bg-orange-100 text-orange-600'
              }`}
            >
              {isSuperAdminLoginToggle ? (
                <ShieldCheck className="w-6 h-6" />
              ) : (
                <LogIn className="w-6 h-6" />
              )}
            </div>

            <h3 className="text-lg font-extrabold">
              {candidateOutletsForPicker.length > 0
                ? 'Select Outlet'
                : isSuperAdminLoginToggle
                ? 'Super Admin Login'
                : 'Account Login'}
            </h3>
            <p
              className={`text-xs mt-1 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {candidateOutletsForPicker.length > 0
                ? 'Multiple outlets matched this password. Choose which outlet to open:'
                : 'Enter your registered Email or Mobile Number and Password to sign in.'}
            </p>

            {candidateOutletsForPicker.length > 0 ? (
              <div className="mt-5 space-y-2.5 text-left">
                {candidateOutletsForPicker.map((out) => (
                  <button
                    key={out.id}
                    type="button"
                    disabled={loggingInDirect}
                    onClick={() => {
                      setLoggingInDirect(true);
                      finalizeBranchLoginForOutlet(
                        out,
                        loginAccountPassword.trim()
                      );
                    }}
                    className={`w-full p-3.5 rounded-2xl border-2 hover:border-orange-500 transition flex items-center justify-between gap-3 ${
                      isDark
                        ? 'bg-[#11192c] border-slate-700 hover:bg-[#1a2644]'
                        : 'bg-white border-slate-200 hover:bg-orange-50/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm truncate">
                        {formatRestaurantDisplayName(out)}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {out.city} • {out.total_tables} Tables
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-orange-500 shrink-0" />
                  </button>
                ))}

                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => setCandidateOutletsForPicker([])}
                    className="text-xs font-bold text-slate-400 hover:text-orange-400 transition"
                  >
                    &larr; Back to Credentials
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleLoginLookupSubmit}
                autoComplete="off"
                className="mt-5 space-y-3.5 text-left"
              >
                <div>
                  <label
                    className={`block text-xs font-bold mb-1 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Email or Mobile Number *
                  </label>
                  <div
                    className={`relative rounded-xl border transition ${
                      isDark
                        ? 'bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500'
                        : 'bg-transparent border-slate-200 focus-within:border-orange-500'
                    }`}
                  >
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      autoFocus
                      required
                      value={loginLookupId}
                      onChange={(e) => {
                        setLoginLookupId(e.target.value);
                        setLoginLookupError('');
                      }}
                      placeholder="e.g. owner@restro.com or 98XXXXXXXX"
                      className="rs-login-input appearance-none bg-transparent w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm font-medium outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-xs font-bold mb-1 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    {isSuperAdminLoginToggle
                      ? 'Master or Branch Password *'
                      : 'Password *'}
                  </label>
                  <div
                    className={`relative rounded-xl border transition ${
                      isDark
                        ? 'bg-[#11192c]/80 border-slate-700 focus-within:border-orange-500'
                        : 'bg-transparent border-slate-200 focus-within:border-orange-500'
                    }`}
                  >
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={loginAccountPassword}
                      onChange={(e) => {
                        setLoginAccountPassword(e.target.value);
                        setLoginLookupError('');
                      }}
                      placeholder="Enter your password"
                      className="rs-login-input appearance-none bg-transparent w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm font-medium outline-none"
                    />
                  </div>
                </div>

                {loginLookupError && (
                  <div
                    className={`text-xs font-bold py-2.5 px-3 rounded-xl space-y-2 text-center border ${
                      isDark
                        ? 'text-red-300 bg-red-500/15 border-red-500/30'
                        : 'text-red-600 bg-red-50 border-red-200'
                    }`}
                  >
                    <p>{loginLookupError}</p>
                    {isSuperAdminLoginToggle && !loginMatchedLifetime && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowLoginLookupModal(false);
                          setPricingTab('multiple');
                          document
                            .getElementById('pricing')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="w-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold py-2 rounded-xl text-xs transition"
                      >
                        Pay / Upgrade Plan Now →
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loggingInDirect}
                  className={`w-full disabled:opacity-50 text-white font-extrabold py-3.5 rounded-2xl text-sm shadow-md transition cursor-pointer ${
                    isSuperAdminLoginToggle
                      ? 'bg-slate-900 hover:bg-slate-800 border border-slate-700'
                      : 'bg-orange-600 hover:bg-orange-700'
                  }`}
                >
                  {loggingInDirect ? 'Signing In...' : 'Login to Dashboard →'}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowLoginLookupModal(false);
                      handleOpenRegisterModal('7-Day Trial', 'single', '1_month', 599, true);
                    }}
                    className={`text-xs font-bold transition cursor-pointer ${
                      isDark
                        ? 'text-slate-400 hover:text-orange-400'
                        : 'text-slate-500 hover:text-orange-600'
                    }`}
                  >
                    New here? Sign Up for Free Trial &rarr;
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Sign Up / Register Modal (Theme-Aware Dark/Light) */}
      {showRegisterModal && (
        <div
          onClick={() => !registering && setShowRegisterModal(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50 overscroll-contain"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-md w-full shadow-2xl relative max-h-[92vh] flex flex-col overflow-hidden border transition-colors ${
              isDark
                ? 'bg-[#162038] text-slate-100 border-slate-700/80'
                : 'bg-white text-slate-900 border-slate-200'
            }`}
          >
            <div
              className={`px-5 sm:px-7 pt-5 sm:pt-6 pb-3.5 border-b shrink-0 relative text-center ${
                isDark ? 'border-slate-800' : 'border-slate-100'
              }`}
            >
              <button
                type="button"
                disabled={registering}
                onClick={() => setShowRegisterModal(false)}
                className={`absolute right-4 top-4 p-2 rounded-full disabled:opacity-40 transition ${
                  isDark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                }`}
              >
                <X className="w-5 h-5" />
              </button>

              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-2 border ${
                  isDark
                    ? 'text-orange-300 bg-orange-500/15 border-orange-500/30'
                    : 'text-orange-700 bg-orange-50 border-orange-200'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />{' '}
                {isTrialFlow ? '7-Day Free Trial' : selectedPlanLabel}
              </span>
              <h3 className="text-lg sm:text-xl font-extrabold">
                Create Restaurant Account
              </h3>
              <p
                className={`text-xs mt-0.5 ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                {isTrialFlow
                  ? '7-day free trial (1 per mobile). Login anytime with Email or Mobile.'
                  : 'Fill your details below, complete payment, and open your dashboard.'}
              </p>
            </div>

            <form
              onSubmit={handleRegisterRestaurant}
              autoComplete="off"
              className="flex-1 min-h-0 flex flex-col"
            >
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-4 space-y-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <div>
                  <label
                    className={`block text-xs font-bold mb-1.5 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Restaurant Setup Type *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isSingleLocked || registering}
                      onClick={() => {
                        if (isSingleLocked) return;
                        setOutletMode('single');
                        setOutletLabel('');
                        setRegError('');
                      }}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition ${
                        outletMode === 'single'
                          ? isDark
                            ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                            : 'bg-orange-50 border-orange-500 text-orange-700'
                          : isDark
                          ? 'bg-[#11192c] border-slate-700 text-slate-300 hover:bg-[#1a2644]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      } ${isSingleLocked ? 'opacity-45 cursor-not-allowed' : ''}`}
                    >
                      Single Outlet
                    </button>
                    <button
                      type="button"
                      disabled={isMultipleLocked || registering}
                      onClick={() => {
                        if (isMultipleLocked) return;
                        setOutletMode('multiple');
                        setRegError('');
                      }}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition ${
                        outletMode === 'multiple'
                          ? isDark
                            ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                            : 'bg-orange-50 border-orange-500 text-orange-700'
                          : isDark
                          ? 'bg-[#11192c] border-slate-700 text-slate-300 hover:bg-[#1a2644]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      } ${isMultipleLocked ? 'opacity-45 cursor-not-allowed' : ''}`}
                    >
                      Multiple Outlets
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-xs font-bold mb-1 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    Restaurant / Brand Name *
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Spice Garden Cafe"
                      className={`w-full pl-10 pr-3.5 py-2.5 border focus:border-orange-500 rounded-xl text-sm outline-none transition ${
                        isDark
                          ? 'bg-[#11192c] border-slate-700 text-white placeholder:text-slate-500'
                          : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                  </div>
                </div>

                {outletMode === 'multiple' && (
                  <>
                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? 'text-slate-300' : 'text-slate-700'
                        }`}
                      >
                        1st Outlet / Location Name *
                      </label>
                      <div className="relative">
                        <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={outletLabel}
                          onChange={(e) => setOutletLabel(e.target.value)}
                          placeholder="e.g. Location A (Vaishali Nagar)"
                          className={`w-full pl-10 pr-3.5 py-2.5 border border-orange-400 focus:border-orange-500 rounded-xl text-sm outline-none transition ${
                            isDark
                              ? 'bg-[#11192c] text-white placeholder:text-slate-500'
                              : 'bg-white text-slate-900 placeholder:text-slate-400'
                          }`}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? 'text-slate-300' : 'text-slate-700'
                        }`}
                      >
                        Malik Master Password (Min 4 Chars) *
                      </label>
                      <div className="relative">
                        <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={4}
                          autoComplete="new-password"
                          value={regMalikPassword}
                          onChange={(e) => {
                            setRegMalikPassword(e.target.value);
                            setRegError('');
                          }}
                          placeholder="Master password for all outlets"
                          className={`w-full pl-10 pr-3.5 py-2.5 border border-orange-400 focus:border-orange-500 rounded-xl text-sm font-semibold outline-none transition ${
                            isDark
                              ? 'bg-[#11192c] text-white placeholder:text-slate-500'
                              : 'bg-white text-slate-900 placeholder:text-slate-400'
                          }`}
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      City *
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={regCity}
                        onChange={(e) => setRegCity(e.target.value)}
                        placeholder="e.g. Jaipur"
                        className={`w-full pl-10 pr-3.5 py-2.5 border focus:border-orange-500 rounded-xl text-sm outline-none transition ${
                          isDark
                            ? 'bg-[#11192c] border-slate-700 text-white placeholder:text-slate-500'
                            : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Number of Tables *
                    </label>
                    <div className="relative">
                      <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        min={1}
                        max={100}
                        required
                        value={regTables || ''}
                        onChange={(e) => setRegTables(parseInt(e.target.value, 10) || 0)}
                        className={`w-full pl-10 pr-3.5 py-2.5 border focus:border-orange-500 rounded-xl text-sm outline-none transition ${
                          isDark
                            ? 'bg-[#11192c] border-slate-700 text-white placeholder:text-slate-500'
                            : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                <div
                  className={`pt-1 border-t space-y-3 ${
                    isDark ? 'border-slate-800' : 'border-slate-100'
                  }`}
                >
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Login Credentials
                  </p>

                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Owner Mobile Number (10-Digit) *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        required
                        value={regPhone}
                        onChange={(e) => {
                          setRegPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                          setRegError('');
                        }}
                        placeholder="10-digit mobile number"
                        className={`w-full pl-10 pr-3.5 py-2.5 border focus:border-orange-500 rounded-xl text-sm outline-none transition ${
                          isDark
                            ? 'bg-[#11192c] border-slate-700 text-white placeholder:text-slate-500'
                            : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      Email Address *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => {
                          setRegEmail(e.target.value);
                          setRegError('');
                        }}
                        placeholder="e.g. owner@restro.com"
                        className={`w-full pl-10 pr-3.5 py-2.5 border focus:border-orange-500 rounded-xl text-sm outline-none transition ${
                          isDark
                            ? 'bg-[#11192c] border-slate-700 text-white placeholder:text-slate-500'
                            : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? 'text-slate-300' : 'text-slate-700'
                        }`}
                      >
                        Password (Min 4 Chars) *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={4}
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => {
                            setRegPassword(e.target.value);
                            setRegError('');
                          }}
                          placeholder="Create password"
                          className={`w-full pl-9 pr-3 py-2.5 border focus:border-orange-500 rounded-xl text-sm outline-none transition ${
                            isDark
                              ? 'bg-[#11192c] border-slate-700 text-white placeholder:text-slate-500'
                              : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                          }`}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? 'text-slate-300' : 'text-slate-700'
                        }`}
                      >
                        Confirm Password *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={4}
                          autoComplete="new-password"
                          value={regConfirmPassword}
                          onChange={(e) => {
                            setRegConfirmPassword(e.target.value);
                            setRegError('');
                          }}
                          placeholder="Re-enter password"
                          className={`w-full pl-9 pr-3 py-2.5 border focus:border-orange-500 rounded-xl text-sm outline-none transition ${
                            isDark
                              ? 'bg-[#11192c] border-slate-700 text-white placeholder:text-slate-500'
                              : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {isPaidPlanSelected && (
                  <div
                    className={`border rounded-2xl p-3 flex items-center justify-between gap-2 text-xs ${
                      isDark
                        ? 'bg-[#11192c] border-slate-700'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold">Selected Plan</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {outletMode === 'multiple' ? 'Multiple Outlets' : 'Single Outlet'} •{' '}
                        {selectedPlanLabel}
                      </p>
                    </div>
                    <span className="text-base font-extrabold text-orange-500 shrink-0">
                      ₹{selectedPlanAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
              </div>

              <div
                className={`px-5 sm:px-7 pt-3 pb-5 sm:pb-6 border-t shrink-0 space-y-2.5 ${
                  isDark ? 'border-slate-800 bg-[#162038]' : 'border-slate-100 bg-white'
                }`}
              >
                {regError && (
                  <p className="text-xs font-bold text-red-400 bg-red-500/15 border border-red-500/30 py-2 px-3 rounded-xl text-center">
                    {regError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={registering}
                  className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white font-extrabold py-3.5 rounded-2xl text-sm shadow-md transition cursor-pointer"
                >
                  {registering
                    ? isPaidPlanSelected
                      ? 'Processing Payment & Setup...'
                      : 'Creating Restaurant...'
                    : isPaidPlanSelected
                    ? `Pay ₹${selectedPlanAmount.toLocaleString('en-IN')} & Open Dashboard →`
                    : 'Start Free Trial & Open Dashboard →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Outlet Limit Dialog */}
      {limitDialog.open && (
        <div
          onClick={() => setLimitDialog((prev) => ({ ...prev, open: false }))}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-[60] overscroll-contain"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border text-center space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain ${
              isDark
                ? 'bg-[#162038] text-slate-100 border-red-500/40'
                : 'bg-white text-slate-900 border-red-200'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-lg font-extrabold">
                Outlet Limit Exceeded for This Number
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Mobile number <strong>{limitDialog.phone}</strong> already has{' '}
                <strong>{limitDialog.existingCount}</strong> outlet(s). Selected plan{' '}
                <strong>{limitDialog.planLabel}</strong> allows up to{' '}
                <strong>{limitDialog.maxOutlets}</strong> outlet(s).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setLimitDialog((prev) => ({ ...prev, open: false }))}
                className={`flex-1 py-2.5 px-4 rounded-xl border text-xs font-extrabold transition ${
                  isDark
                    ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setLimitDialog((prev) => ({ ...prev, open: false }));
                  setShowRegisterModal(false);
                  setPricingTab('multiple');
                  document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>Choose Higher Outlet Plan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legacy PIN / Master Password / Forgot PIN Modal */}
      {selectedRestaurant && (
        <div
          onClick={handleClosePinModal}
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-50 overscroll-contain"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-3xl max-w-sm w-full p-5 sm:p-7 shadow-2xl relative text-center max-h-[92vh] overflow-y-auto overscroll-contain border ${
              isDark
                ? 'bg-[#162038] text-slate-100 border-slate-700/80'
                : 'bg-white text-slate-900 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={handleClosePinModal}
              className="absolute right-4 top-4 p-2 rounded-full text-slate-400 hover:bg-slate-800/40 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-orange-500/15 text-orange-400 flex items-center justify-center mx-auto mb-3">
              {isForgotMode ? (
                <KeyRound className="w-6 h-6" />
              ) : loginStep === 'malik_master' ? (
                <ShieldCheck className="w-6 h-6" />
              ) : (
                <Lock className="w-6 h-6" />
              )}
            </div>

            <h3 className="text-lg font-extrabold break-words px-4">
              {formatRestaurantDisplayName(selectedRestaurant)}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{selectedRestaurant.city}</p>

            {isSelectedLifetimePlan && (
              <span className="inline-flex items-center gap-1 mt-2 text-[11px] font-extrabold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-3 py-0.5 rounded-full">
                <Crown className="w-3 h-3" /> Lifetime Plan Active
              </span>
            )}

            {isSelectedMultiOutlet && loginStep === 'choose_role' && !isForgotMode ? (
              <div className="mt-5 space-y-3 text-left">
                <p className="text-xs text-slate-400 text-center">
                  Select how you want to login:
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setLoginStep('branch_pin');
                    setErrorMsg('');
                  }}
                  className={`w-full p-4 rounded-2xl border-2 hover:border-orange-500 transition flex items-center justify-between gap-3 ${
                    isDark
                      ? 'bg-[#11192c] border-slate-700'
                      : 'bg-white border-slate-200 hover:bg-orange-50/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm">
                      Branch Manager / Staff
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Login with 6-digit Branch or Staff PIN
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-orange-500 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLoginStep('malik_master');
                    setErrorMsg('');
                  }}
                  className="w-full p-4 rounded-2xl border-2 border-slate-700 bg-slate-900 text-white hover:bg-slate-800 transition flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm">Outlets Owner</p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Master Password for all outlets &amp; sales report
                    </p>
                  </div>
                  <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
                </button>
              </div>
            ) : isForgotMode ? (
              <form
                onSubmit={handleResetPin}
                autoComplete="off"
                className="mt-5 space-y-3.5 text-left"
              >
                <p className="text-xs text-slate-400 text-center">
                  Verify your registered <strong>Owner Mobile Number</strong> to set a new
                  6-digit <strong>{activeResetLabel} PIN</strong>.
                </p>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Registered Owner Mobile Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={recoveryPhone}
                      onChange={(e) =>
                        setRecoveryPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile number"
                      className="w-full pl-9 pr-3 py-2.5 bg-white text-slate-900 border border-slate-200 focus:border-orange-500 rounded-xl text-sm outline-none transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Set New 6-Digit {activeResetLabel} PIN
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      autoComplete="new-password"
                      value={newPin}
                      onChange={(e) =>
                        setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="••••••"
                      className="w-full pl-9 pr-3 py-2.5 bg-white text-slate-900 border border-slate-200 focus:border-orange-500 rounded-xl text-sm font-bold tracking-widest outline-none transition"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs font-bold text-red-400 bg-red-500/15 py-2 px-3 rounded-xl text-center">
                    {errorMsg}
                  </p>
                )}

                {resetSuccessMsg && (
                  <p className="text-xs font-bold text-emerald-400 bg-emerald-500/15 py-2 px-3 rounded-xl flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" /> {resetSuccessMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={resettingPin}
                  className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-slate-600 text-white font-extrabold py-3 rounded-2xl text-sm shadow-md transition"
                >
                  {resettingPin
                    ? `Updating ${activeResetLabel} PIN...`
                    : `Verify & Set New ${activeResetLabel} PIN`}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsForgotMode(false);
                      setErrorMsg('');
                    }}
                    className="text-xs font-bold text-slate-400 hover:text-white transition"
                  >
                    &larr; Back to PIN Login
                  </button>
                </div>
              </form>
            ) : isSelectedMultiOutlet && loginStep === 'malik_master' ? (
              <form
                onSubmit={handleMalikMasterLogin}
                autoComplete="off"
                className="mt-5 space-y-4"
              >
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  {isSettingMalikPass
                    ? 'Set Malik Master Password (min 4 chars)'
                    : 'Enter Malik Master Password'}
                </label>

                <input
                  type="password"
                  autoFocus
                  value={malikMasterPass}
                  onChange={(e) => {
                    setMalikMasterPass(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="Enter master password"
                  className="w-full text-center text-base font-extrabold py-3 px-4 bg-white text-slate-900 border-2 border-slate-200 focus:border-orange-500 rounded-2xl outline-none transition"
                />

                {errorMsg && (
                  <div className="text-xs font-bold text-red-400 bg-red-500/15 py-2.5 px-3 rounded-xl space-y-2">
                    <p>{errorMsg}</p>
                    {!isSelectedLifetimePlan && (
                      <button
                        type="button"
                        onClick={() => {
                          handleClosePinModal();
                          setPricingTab('multiple');
                          document
                            .getElementById('pricing')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="w-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold py-2 rounded-xl text-xs transition"
                      >
                        Pay / Upgrade Plan Now →
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold py-3.5 rounded-2xl text-sm shadow-md transition"
                >
                  {verifying
                    ? 'Opening Dashboard...'
                    : isSettingMalikPass
                    ? 'Save & Open Malik Dashboard'
                    : 'Open Outlets Owner Dashboard'}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginStep('choose_role');
                      setErrorMsg('');
                    }}
                    className="text-xs font-bold text-slate-400 hover:text-white transition"
                  >
                    &larr; Switch Login Type
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handlePinLogin} autoComplete="off" className="mt-5 space-y-4">
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Enter 6-Digit Branch or Staff PIN
                </label>

                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  autoComplete="new-password"
                  name="restro_pin_code"
                  value={pin}
                  onChange={(e) => handlePinChange(e.target.value)}
                  placeholder="••••••"
                  className="w-full text-center text-2xl tracking-[0.45em] sm:tracking-[0.65em] font-extrabold py-3.5 px-3 bg-white text-slate-900 border-2 border-slate-200 focus:border-orange-500 rounded-2xl outline-none transition"
                />

                {errorMsg && (
                  <div className="text-xs font-bold text-red-400 bg-red-500/15 py-2.5 px-3 rounded-xl space-y-2">
                    <p>{errorMsg}</p>
                    {!isSelectedLifetimePlan && (
                      <button
                        type="button"
                        onClick={() => {
                          handleClosePinModal();
                          setPricingTab(isSelectedMultiOutlet ? 'multiple' : 'single');
                          document
                            .getElementById('pricing')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="w-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold py-2 rounded-xl text-xs transition"
                      >
                        Pay / Upgrade Plan Now →
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={pin.length !== 6 || verifying}
                  className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white font-extrabold py-3.5 rounded-2xl text-sm shadow-md transition"
                >
                  {verifying ? 'Checking PIN...' : 'Unlock Dashboard'}
                </button>

                <div className="pt-1 flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStartForgotMode('owner')}
                    className="text-xs font-bold text-slate-400 hover:text-orange-400 transition"
                  >
                    Forgot Branch PIN? Reset Here &rarr;
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartForgotMode('staff')}
                    className="text-xs font-bold text-slate-400 hover:text-orange-400 transition"
                  >
                    Forgot Staff PIN? Reset Here &rarr;
                  </button>
                  {isSelectedMultiOutlet && (
                    <button
                      type="button"
                      onClick={() => {
                        setLoginStep('choose_role');
                        setErrorMsg('');
                      }}
                      className="text-xs font-bold text-slate-400 hover:text-white transition mt-1"
                    >
                      &larr; Switch Login Type
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}