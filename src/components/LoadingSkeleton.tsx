export function JobCardSkeleton() {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-[#E2E8F0]" />
        <div className="space-y-2 flex-1">
          <div className="h-3.5 w-32 bg-[#E2E8F0] rounded" />
          <div className="h-3 w-20 bg-[#F1F5F9] rounded" />
        </div>
      </div>
      <div className="mt-4 h-5 w-3/4 bg-[#E2E8F0] rounded" />
      <div className="mt-2 h-3.5 w-2/3 bg-[#F1F5F9] rounded" />
      <div className="mt-4 space-y-2">
        <div className="h-3.5 w-full bg-[#F1F5F9] rounded" />
        <div className="h-3.5 w-5/6 bg-[#F1F5F9] rounded" />
      </div>
      <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex justify-between">
        <div className="h-4 w-28 bg-[#E2E8F0] rounded" />
        <div className="h-4 w-20 bg-[#E2E8F0] rounded" />
      </div>
    </div>
  );
}

export function TableRowSkeleton({ cols = 5 }: { cols?: number }) {
  return (
    <tr className="animate-pulse">
      {Array.from({ length: cols }).map((_, idx) => (
        <td key={idx} className="py-3.5 px-4 border-b border-[#F1F5F9]">
          <div className="h-3.5 bg-[#E2E8F0] rounded w-3/4" />
        </td>
      ))}
    </tr>
  );
}
