import { trpc } from "@/lib/trpc";
import AppLayout from "@/components/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Store, MapPin } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Status = "pending_review" | "approved" | "suspended" | "closed" | "rejected";

const FILTERS: { label: string; value: Status | undefined }[] = [
  { label: "Pending review", value: "pending_review" },
  { label: "Approved", value: "approved" },
  { label: "Suspended", value: "suspended" },
  { label: "Rejected", value: "rejected" },
  { label: "All", value: undefined },
];

export default function AdminMerchants() {
  const [filter, setFilter] = useState<Status | undefined>("pending_review");
  const utils = trpc.useUtils();
  const { data: merchants, isLoading } = trpc.admin.getAllMerchants.useQuery({ limit: 100, offset: 0, status: filter });
  const setStatus = trpc.admin.setMerchantStatus.useMutation({
    onSuccess: (r) => {
      toast.success(`Updated: ${r.status.replace("_", " ")}${r.isPublished ? " (published)" : ""}`);
      utils.admin.getAllMerchants.invalidate();
      utils.admin.getStats.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const act = (merchantId: string, status: Status, isPublished: boolean) => {
    let note: string | null = null;
    if (status === "rejected" || status === "suspended") {
      note = window.prompt("Reason (shown to the business):") ?? null;
    }
    setStatus.mutate({ merchantId, status, isPublished, note });
  };

  return (
    <AppLayout title="Merchants">
      <div className="mb-6">
        <h2 className="font-serif text-2xl font-semibold text-foreground mb-1">Merchants</h2>
        <p className="text-muted-foreground">Review business applications. Only approved, published businesses appear in the public directory.</p>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {FILTERS.map((f) => (
          <Button key={f.label} size="sm" variant={filter === f.value ? "default" : "outline"} className="rounded-full" onClick={() => setFilter(f.value)}>
            {f.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : merchants && merchants.length > 0 ? (
        <div className="space-y-3">
          {merchants.map((m) => (
            <div key={m.id} className="bg-card rounded-2xl border border-border p-5 shadow-card flex flex-wrap items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-serif text-xl font-bold flex-shrink-0">
                {m.businessName[0]}
              </div>
              <div className="flex-1 min-w-[220px]">
                <div className="flex items-center gap-2 mb-0.5">
                  <h3 className="font-semibold text-foreground">{m.businessName}</h3>
                  <Badge variant="secondary" className="text-xs capitalize">{m.status.replace("_", " ")}</Badge>
                  {m.isPublished && <Badge className="text-xs">Published</Badge>}
                </div>
                <div className="text-sm text-muted-foreground">{m.category} · applied {new Date(m.createdAt).toLocaleDateString()}</div>
                {(m.address || m.city) && (
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                    <MapPin className="w-3 h-3" />{[m.address, m.city].filter(Boolean).join(", ")}
                  </div>
                )}
                {m.reviewNote && <div className="text-xs text-muted-foreground italic mt-0.5">Note: {m.reviewNote}</div>}
              </div>
              <div className="flex flex-wrap gap-2">
                {m.status !== "approved" && (
                  <Button size="sm" className="rounded-full" disabled={setStatus.isPending} onClick={() => act(m.id, "approved", true)}>Approve & publish</Button>
                )}
                {m.status === "approved" && (
                  <Button size="sm" variant="outline" className="rounded-full" disabled={setStatus.isPending} onClick={() => act(m.id, "approved", !m.isPublished)}>
                    {m.isPublished ? "Unpublish" : "Publish"}
                  </Button>
                )}
                {m.status === "pending_review" && (
                  <Button size="sm" variant="ghost" className="rounded-full" disabled={setStatus.isPending} onClick={() => act(m.id, "rejected", false)}>Reject</Button>
                )}
                {m.status === "approved" && (
                  <Button size="sm" variant="ghost" className="rounded-full text-destructive" disabled={setStatus.isPending} onClick={() => act(m.id, "suspended", false)}>Suspend</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 bg-card rounded-2xl border border-border text-muted-foreground">
          <Store className="w-8 h-8 mx-auto mb-2" />No merchants in this list.
        </div>
      )}
    </AppLayout>
  );
}
