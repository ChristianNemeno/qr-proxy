interface BarChartProps {
  data: Array<{ date: string; count: number }>;
}

export function BarChart({ data }: BarChartProps) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const labelEvery = data.length > 45 ? 10 : data.length > 14 ? 5 : 1;

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex h-44 min-w-[360px] items-end gap-1 pt-4">
        {data.map((point, idx) => {
          const pct = (point.count / max) * 100;
          const showLabel = idx % labelEvery === 0 || idx === data.length - 1;
          return (
            <div
              key={point.date}
              className="group flex h-full flex-1 flex-col items-center justify-end"
            >
              <div className="relative flex w-full flex-1 items-end justify-center">
                <div
                  title={`${point.date}: ${point.count} scan${point.count === 1 ? "" : "s"}`}
                  style={{ height: point.count > 0 ? `${Math.max(4, pct)}%` : "2px" }}
                  className={`w-full max-w-[24px] rounded-t transition ${
                    point.count > 0
                      ? "bg-slate-900 group-hover:bg-slate-700"
                      : "bg-slate-200"
                  }`}
                />
              </div>
              <span className="mt-2 h-4 text-[10px] text-slate-400">
                {showLabel ? point.date.slice(5) : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
