import React from 'react';

export const AmbientBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {/* Top-left luminous primary orb */}
      <div
        className="animate-orb-a absolute -top-28 -left-24 w-[42vw] h-[42vw] min-w-[320px] min-h-[320px] max-w-[680px] max-h-[680px] rounded-full blur-[110px] opacity-80"
        style={{ background: 'radial-gradient(circle, var(--orb-1) 0%, transparent 70%)' }}
      />
      {/* Bottom-right deep secondary orb */}
      <div
        className="animate-orb-b absolute -bottom-32 -right-20 w-[46vw] h-[46vw] min-w-[340px] min-h-[340px] max-w-[740px] max-h-[740px] rounded-full blur-[120px] opacity-80"
        style={{ background: 'radial-gradient(circle, var(--orb-2) 0%, transparent 70%)' }}
      />
      {/* Mid-canvas subtle highlight bloom */}
      <div
        className="animate-orb-c absolute top-1/3 left-1/2 -translate-x-1/2 w-[36vw] h-[36vw] min-w-[260px] min-h-[260px] max-w-[540px] max-h-[540px] rounded-full blur-[130px] opacity-65"
        style={{ background: 'radial-gradient(circle, var(--orb-3) 0%, transparent 72%)' }}
      />
    </div>
  );
};
