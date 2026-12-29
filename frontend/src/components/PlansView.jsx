import { Check } from 'lucide-react';

export default function PlansView({ plans = [], user, onChoosePlan }) {
  const paidPlans = plans.filter((p) => p.id !== 'FREE');

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 pt-28 pb-24 animate-cinema-fade-up">
      <header className="max-w-2xl pb-12 border-b border-white/[0.08]">
        <p className="text-[12px] uppercase tracking-[0.18em] text-[#d9a441] mb-4">
          Membership
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-[1.12] text-[#f4f3ef]">
          Choose the viewing tier that suits your screen.
        </h1>
        <p className="text-[15.5px] text-[#9e9b95] mt-4 leading-relaxed">
          Every plan includes the complete open-license catalog. Upgrade anytime for Full HD, 4K Ultra HD, multiple simultaneous devices, offline downloads, and higher upload limits.
        </p>
      </header>

      <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {paidPlans.map((plan) => {
          const isCurrent = user?.plan === plan.id;
          const isRecommended = plan.id === 'STANDARD';
          return (
            <div
              key={plan.id}
              className={`flex flex-col rounded-lg p-6 border transition-colors ${
                isRecommended
                  ? 'bg-[#17171d] border-[#d9a441]/55'
                  : 'bg-[#141418] border-white/[0.09] hover:border-white/[0.22]'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-[#f4f3ef]">
                  {plan.name}
                </h2>
                {isRecommended && (
                  <span className="text-[11px] uppercase tracking-[0.12em] text-[#d9a441]">
                    Popular
                  </span>
                )}
              </div>

              <div className="mt-4 pb-5 border-b border-white/[0.08]">
                <span className="font-mono-num text-3xl font-medium text-[#f4f3ef]">
                  ₹{plan.priceInr}
                </span>
                <span className="text-[13px] text-[#9e9b95] ml-1.5">/ month</span>
                <p className="text-[12.5px] text-[#9e9b95] mt-2 font-mono-num">
                  {plan.maxResolution} · {plan.screens} {plan.screens === 1 ? 'screen' : 'screens'}
                </p>
              </div>

              <ul className="mt-5 space-y-3 flex-1">
                {plan.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5 text-[13.5px] text-[#d5d2cc]">
                    <Check className="w-4 h-4 text-[#d9a441] shrink-0 mt-0.5" />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled={isCurrent}
                onClick={() => onChoosePlan(plan)}
                className={`mt-7 w-full py-2.5 rounded-md text-[13.5px] font-medium cursor-pointer transition-colors ${
                  isCurrent
                    ? 'bg-white/[0.06] text-[#9e9b95] border border-white/[0.1] cursor-default'
                    : isRecommended
                    ? 'bg-[#c81e2c] hover:bg-[#dc2636] text-[#f4f3ef]'
                    : 'bg-[#f4f3ef] hover:bg-white text-[#0d0d0f]'
                }`}
              >
                {isCurrent ? 'Current Plan' : `Select ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Concise comparison table */}
      <div className="mt-16 overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-white/[0.12] text-left text-[11.5px] uppercase tracking-[0.14em] text-[#9e9b95]">
              <th className="py-3.5 pr-4 font-medium">Plan</th>
              <th className="py-3.5 px-4 font-medium">Resolution</th>
              <th className="py-3.5 px-4 font-medium">Screens</th>
              <th className="py-3.5 px-4 font-medium">Downloads</th>
              <th className="py-3.5 px-4 font-medium">Devices</th>
              <th className="py-3.5 pl-4 font-medium text-right">Upload Limit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.07]">
            {plans.map((p) => (
              <tr key={p.id} className="text-[#d5d2cc]">
                <td className="py-4 pr-4 font-medium text-[#f4f3ef]">{p.name}</td>
                <td className="py-4 px-4 font-mono-num">{p.maxResolution}</td>
                <td className="py-4 px-4 font-mono-num">{p.screens}</td>
                <td className="py-4 px-4 font-mono-num">{p.downloads}</td>
                <td className="py-4 px-4 text-[#9e9b95]">{p.devices}</td>
                <td className="py-4 pl-4 text-right font-mono-num">
                  {p.maxUploadMb >= 1024 ? `${(p.maxUploadMb / 1024).toFixed(0)} GB` : `${p.maxUploadMb} MB`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
