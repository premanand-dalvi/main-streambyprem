import { useState } from 'react';
import { X, ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiFetch, loadRazorpayScript } from '../lib/api.js';

export default function PaymentModal({ plan, user, config, onClose, onSuccess }) {
  const [method, setMethod] = useState('UPI');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);

  if (!plan) return null;

  const handlePay = async () => {
    setError('');
    setProcessing(true);
    try {
      const order = await apiFetch('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({ planId: plan.id }),
      });

      if (order.mode === 'RAZORPAY') {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay checkout script.');
        }
        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency,
          name: config?.merchantName || 'StreamVerse',
          description: `${plan.name} Monthly Membership`,
          order_id: order.orderId,
          prefill: {
            name: user?.displayName || user?.username || '',
            email: user?.email || '',
          },
          theme: { color: '#c81e2c' },
          handler: async (resp) => {
            try {
              const verified = await apiFetch('/api/payments/verify', {
                method: 'POST',
                body: JSON.stringify({ ...resp, method }),
              });
              setReceipt(verified.receipt);
              onSuccess?.(verified.user, verified.receipt);
            } catch (err) {
              setError(err.message);
            } finally {
              setProcessing(false);
            }
          },
          modal: {
            ondismiss: () => setProcessing(false),
          },
        });
        rzp.open();
        return;
      }

      // Sandbox test checkout when live keys are not set
      const verified = await apiFetch('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderId: order.orderId,
          method,
        }),
      });
      setReceipt(verified.receipt);
      onSuccess?.(verified.user, verified.receipt);
      setProcessing(false);
    } catch (err) {
      setError(err.message || 'Payment could not be completed.');
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-cinema-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-xl bg-[#131317] border border-white/[0.12] p-6 sm:p-7 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#d9a441] mb-1">
              Membership Checkout
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#f4f3ef]">
              {plan.name} Plan
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="w-8 h-8 rounded-md text-[#9e9b95] hover:text-[#f4f3ef] hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {receipt ? (
          <div className="py-6 space-y-4">
            <div className="flex items-center gap-3 text-[#d9a441]">
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <h3 className="font-display text-xl text-[#f4f3ef]">Membership activated</h3>
            </div>
            <p className="text-[14px] text-[#9e9b95] leading-relaxed">
              Your {receipt.planName} plan is active. Receipt ID:{' '}
              <span className="font-mono-num text-[#f4f3ef]">{receipt.paymentId}</span>
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-md bg-[#f4f3ef] hover:bg-white text-[#0d0d0f] text-[14px] font-medium cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="pt-5 space-y-5">
            <div className="flex items-baseline justify-between">
              <span className="text-[14px] text-[#9e9b95]">Monthly total</span>
              <span className="font-mono-num text-2xl font-medium text-[#f4f3ef]">
                ₹{plan.priceInr}
              </span>
            </div>

            {!config?.razorpayEnabled && (
              <div className="rounded-md border border-[#d9a441]/30 bg-[#d9a441]/[0.06] px-3.5 py-2.5 text-[12.5px] text-[#e8c67d]">
                Test checkout mode is active. No real card or UPI account will be charged.
              </div>
            )}

            <div>
              <p className="text-[11.5px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
                Payment method
              </p>
              <div className="grid grid-cols-3 gap-2">
                {['UPI', 'CARD', 'NETBANKING'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`py-2 rounded-md border text-[12.5px] font-medium cursor-pointer transition-colors ${
                      method === m
                        ? 'border-[#d9a441] text-[#f4f3ef] bg-[#d9a441]/10'
                        : 'border-white/[0.1] text-[#9e9b95] hover:border-white/[0.25]'
                    }`}
                  >
                    {m === 'NETBANKING' ? 'Net Banking' : m}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="rounded-md border border-[#c81e2c]/40 bg-[#c81e2c]/10 px-3.5 py-2.5 text-[13px] text-[#f5b4ba] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e05260]" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={processing}
              onClick={handlePay}
              className="w-full py-3 rounded-md bg-[#c81e2c] hover:bg-[#dc2636] disabled:opacity-50 text-[#f4f3ef] text-[14px] font-medium cursor-pointer transition-colors"
            >
              {processing ? 'Processing…' : `Pay ₹${plan.priceInr} & Activate`}
            </button>

            <p className="text-[12px] text-[#6b6862] flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Verified checkout · Cancel anytime</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
