'use client';

import React, { useState, useRef } from 'react';
import { ShieldAlert, ArrowRight, ShieldCheck } from 'lucide-react';

interface SessionReplacedDialogProps {
  open: boolean;
  role: 'owner' | 'staff';
  onComplete: () => void;
  onStayLoggedIn?: () => Promise<void> | void;
}

export default function SessionReplacedDialog({
  open,
  role,
  onComplete,
  onStayLoggedIn,
}: SessionReplacedDialogProps) {
  const [stayingHere, setStayingHere] = useState(false);
  const onCompleteRef = useRef(onComplete);
  const onStayLoggedInRef = useRef(onStayLoggedIn);

  onCompleteRef.current = onComplete;
  onStayLoggedInRef.current = onStayLoggedIn;

  if (!open) return null;

  const roleLabel = role === 'owner' ? 'Owner' : 'Staff';

  const handleStayClick = async () => {
    if (!onStayLoggedInRef.current || stayingHere) return;
    setStayingHere(true);
    try {
      await onStayLoggedInRef.current();
    } finally {
      setStayingHere(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-replaced-title"
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-[1000]"
    >
      <div className="bg-white text-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h3
            id="session-replaced-title"
            className="text-lg font-extrabold text-slate-900"
          >
            {roleLabel} Session Logged Out
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            This {roleLabel.toLowerCase()} account was signed in somewhere else.
            Only one active session is allowed—you can stay logged in here (which
            logs out the other session) or login again. Please update your PIN or
            password if this wasn&apos;t you.
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          {onStayLoggedIn && (
            <button
              type="button"
              disabled={stayingHere}
              onClick={handleStayClick}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold py-3 rounded-xl text-xs shadow-xs transition flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {stayingHere ? 'Claiming Session...' : 'Stay Logged In Here'}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={stayingHere}
            onClick={() => onCompleteRef.current()}
            className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold py-3 rounded-xl text-xs shadow-xs transition flex items-center justify-center gap-1.5"
          >
            <span>Login Again</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}