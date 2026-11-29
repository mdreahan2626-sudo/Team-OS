export function PlaceholderPage({ title, phase, description }) {
  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center space-y-2">
        <span className="inline-block text-xs px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 font-medium">
          {phase}
        </span>
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-sm text-slate-400">{description}</p>
      </div>
    </div>
  );
}
