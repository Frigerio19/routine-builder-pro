export default function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-background" style={{ paddingBottom: "8rem" }}>
      <style>{`
        @keyframes portalShimmer {
          0% { background-position: -400px 0; }
          100% { background-position: 400px 0; }
        }
        .skl {
          background: linear-gradient(90deg, rgba(214,207,200,0.35) 0%, rgba(214,207,200,0.55) 50%, rgba(214,207,200,0.35) 100%);
          background-size: 800px 100%;
          animation: portalShimmer 1.4s infinite linear;
          border-radius: 12px;
        }
      `}</style>
      <div className="px-5 pt-6 pb-3 flex items-center gap-3">
        <div className="h-10 w-10 rounded-full skl" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-32 skl" />
          <div className="h-2.5 w-24 skl" />
        </div>
      </div>
      <div className="px-5 pt-4 pb-6 max-w-2xl mx-auto space-y-3">
        <div className="h-4 w-28 skl" />
        <div className="h-10 w-44 skl" />
        <div className="h-14 w-full skl mt-3" />
      </div>
      <div className="px-5 max-w-2xl mx-auto">
        <div className="h-44 w-full skl rounded-3xl" style={{ borderRadius: 24 }} />
      </div>
      <div className="px-5 mt-5 max-w-2xl mx-auto">
        <div className="h-24 w-full skl rounded-2xl" style={{ borderRadius: 16 }} />
      </div>
      <div className="px-5 mt-5 max-w-2xl mx-auto">
        <div className="h-20 w-full skl rounded-2xl" style={{ borderRadius: 16 }} />
      </div>
    </div>
  );
}
