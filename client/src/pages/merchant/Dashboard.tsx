import { useAuth } from "@/_core/hooks/useAuth";
import AppLayout from "@/components/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { MERCHANT_CATEGORIES } from "@shared/const";
import { AlertCircle, CheckCircle2, Clock, Gift, Plus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type Category = (typeof MERCHANT_CATEGORIES)[number];
type OfferType = "giveaway" | "discount" | "service" | "other";

const STATUS_COPY: Record<string, { label: string; tone: string; icon: React.ReactNode; text: string }> = {
  pending_review: {
    label: "Pending review",
    tone: "bg-amber-50 border-amber-200 text-amber-900",
    icon: <Clock className="w-4 h-4" />,
    text: "Your application is being reviewed. You can prepare offers now; they go public once you're approved.",
  },
  approved: {
    label: "Approved",
    tone: "bg-emerald-50 border-emerald-200 text-emerald-900",
    icon: <CheckCircle2 className="w-4 h-4" />,
    text: "Your business is approved.",
  },
  suspended: {
    label: "Suspended",
    tone: "bg-rose-50 border-rose-200 text-rose-900",
    icon: <AlertCircle className="w-4 h-4" />,
    text: "Your listing is suspended and hidden from the directory. Contact support for details.",
  },
  closed: { label: "Closed", tone: "bg-muted border-border", icon: <AlertCircle className="w-4 h-4" />, text: "This listing is closed." },
  rejected: {
    label: "Not approved",
    tone: "bg-rose-50 border-rose-200 text-rose-900",
    icon: <AlertCircle className="w-4 h-4" />,
    text: "This application was not approved.",
  },
};

const dollars = (cents: number | null | undefined) => (cents == null ? "" : `$${(cents / 100).toFixed(2)}`);
const toCents = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));
const toInt = (v: string) => (v.trim() === "" ? null : Math.trunc(Number(v)));
const toDate = (v: string) => (v ? new Date(`${v}T23:59:59`) : null);

export default function MerchantDashboard() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const memberships = user?.merchants ?? [];
  const [merchantId, setMerchantId] = useState<string>(memberships[0]?.merchantId ?? "");

  useEffect(() => {
    if (!merchantId && memberships[0]) setMerchantId(memberships[0].merchantId);
  }, [merchantId, memberships]);

  const { data, isLoading, refetch } = trpc.merchant.getDashboard.useQuery({ merchantId }, { enabled: !!merchantId });

  if (!merchantId || isLoading || !data) {
    return (
      <AppLayout title="Business Dashboard">
        <Skeleton className="h-40 rounded-2xl" />
      </AppLayout>
    );
  }

  const { merchant, stats, offers, role } = data;
  const status = STATUS_COPY[merchant.status] ?? STATUS_COPY.pending_review;
  const canManage = role === "owner" || role === "manager";

  return (
    <AppLayout title="Business Dashboard">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-foreground">{merchant.businessName}</h2>
          <p className="text-sm text-muted-foreground">{merchant.category} · your role: {role}</p>
        </div>
        <div className="flex gap-2">
          {memberships.length > 1 && (
            <Select value={merchantId} onValueChange={setMerchantId}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                {memberships.map((m) => <SelectItem key={m.merchantId} value={m.merchantId}>{m.businessName}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button variant="outline" className="rounded-full" onClick={() => navigate("/merchant/register")}>
            <Plus className="w-4 h-4 mr-1" /> Add business
          </Button>
        </div>
      </div>

      <div className={`rounded-xl border p-4 mb-8 flex gap-3 items-start ${status.tone}`}>
        {status.icon}
        <div className="text-sm">
          <div className="font-semibold">{status.label}{merchant.status === "approved" && !merchant.isPublished ? " — not yet published" : ""}</div>
          <div>{status.text}</div>
          {merchant.reviewNote && <div className="mt-1 italic">Note from reviewer: {merchant.reviewNote}</div>}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-10">
        {[
          { label: "Members enrolled", value: stats.customerCount, icon: <Users className="w-5 h-5" /> },
          { label: "Active offers", value: stats.activeOffers, icon: <Gift className="w-5 h-5" /> },
          { label: "Confirmed redemptions", value: stats.redemptionCount, icon: <CheckCircle2 className="w-5 h-5" /> },
        ].map((s) => (
          <div key={s.label} className="bg-card rounded-2xl border border-border p-5 shadow-card">
            <div className="text-primary mb-3">{s.icon}</div>
            <div className="text-2xl font-semibold text-foreground">{s.value}</div>
            <div className="text-sm text-muted-foreground mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {canManage ? (
        <Tabs defaultValue="offers">
          <TabsList className="mb-6">
            <TabsTrigger value="offers">Offers</TabsTrigger>
            <TabsTrigger value="profile">Profile</TabsTrigger>
          </TabsList>
          <TabsContent value="offers">
            <OffersPanel merchantId={merchantId} offers={offers} onChange={() => refetch()} />
          </TabsContent>
          <TabsContent value="profile">
            <ProfilePanel merchantId={merchantId} merchant={merchant} onSaved={() => refetch()} />
          </TabsContent>
        </Tabs>
      ) : (
        <p className="text-muted-foreground">Cashier tools (reward redemption) are coming in the next release.</p>
      )}
    </AppLayout>
  );
}

// ─── Offers ───────────────────────────────────────────────────────────────────
type OfferRow = {
  id: string;
  title: string;
  description: string | null;
  terms: string | null;
  offerType: OfferType;
  valueCents: number | null;
  maxTotalUses: number | null;
  totalRedeemed: number;
  expiresAt: Date | null;
  status: "draft" | "active" | "paused" | "archived";
};

function OffersPanel({ merchantId, offers, onChange }: { merchantId: string; offers: OfferRow[]; onChange: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", terms: "", offerType: "giveaway" as OfferType, value: "", maxTotalUses: "", expires: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const create = trpc.merchant.offers.create.useMutation({
    onSuccess: () => {
      toast.success("Offer saved as a draft");
      setShowForm(false);
      setForm({ title: "", description: "", terms: "", offerType: "giveaway", value: "", maxTotalUses: "", expires: "" });
      onChange();
    },
    onError: (e) => toast.error(e.message),
  });
  const setStatus = trpc.merchant.offers.setStatus.useMutation({ onSuccess: onChange, onError: (e) => toast.error(e.message) });

  const submit = () =>
    create.mutate({
      merchantId,
      offer: {
        title: form.title,
        description: form.description,
        terms: form.terms,
        offerType: form.offerType,
        valueCents: toCents(form.value),
        maxTotalUses: toInt(form.maxTotalUses),
        perConsumerLimit: 1,
        expiresAt: toDate(form.expires),
      },
    });

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted-foreground max-w-xl">
          Offers are what you give a new customer to introduce your business. Only active offers from approved,
          published businesses are shown to the public.
        </p>
        {!showForm && (
          <Button className="rounded-full" onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4 mr-1" /> New offer
          </Button>
        )}
      </div>

      {showForm && (
        <div className="bg-card rounded-2xl border border-border p-6 shadow-card mb-6 space-y-4">
          <div>
            <Label className="mb-1.5 block">Title *</Label>
            <Input value={form.title} maxLength={120} onChange={set("title")} placeholder="Free coffee on your first visit" />
          </div>
          <div>
            <Label className="mb-1.5 block">Description</Label>
            <Textarea value={form.description} maxLength={2000} rows={2} onChange={set("description")} />
          </div>
          <div>
            <Label className="mb-1.5 block">Terms & restrictions</Label>
            <Textarea value={form.terms} maxLength={4000} rows={2} onChange={set("terms")} placeholder="One per customer. Not valid with other offers." />
          </div>
          <div className="grid sm:grid-cols-4 gap-4">
            <div>
              <Label className="mb-1.5 block">Type</Label>
              <Select value={form.offerType} onValueChange={(v) => setForm((f) => ({ ...f, offerType: v as OfferType }))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="giveaway">Free item</SelectItem>
                  <SelectItem value="discount">Discount</SelectItem>
                  <SelectItem value="service">Free service</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block">Retail value ($)</Label>
              <Input type="number" min="0" step="0.01" value={form.value} onChange={set("value")} />
            </div>
            <div>
              <Label className="mb-1.5 block">Quantity available</Label>
              <Input type="number" min="1" step="1" value={form.maxTotalUses} onChange={set("maxTotalUses")} placeholder="Unlimited" />
            </div>
            <div>
              <Label className="mb-1.5 block">Expires</Label>
              <Input type="date" value={form.expires} onChange={set("expires")} />
            </div>
          </div>
          <div className="flex gap-2">
            <Button className="rounded-full" disabled={!form.title.trim() || create.isPending} onClick={submit}>
              {create.isPending ? "Saving..." : "Save draft"}
            </Button>
            <Button variant="ghost" className="rounded-full" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {offers.length === 0 ? (
        <div className="text-center py-12 bg-card rounded-2xl border border-border text-muted-foreground">No offers yet.</div>
      ) : (
        <div className="space-y-3">
          {offers.map((o) => (
            <div key={o.id} className="bg-card rounded-2xl border border-border p-5 flex flex-wrap items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><Gift className="w-5 h-5" /></div>
              <div className="flex-1 min-w-[200px]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{o.title}</span>
                  <Badge variant={o.status === "active" ? "default" : "secondary"} className="capitalize">{o.status}</Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {[dollars(o.valueCents) && `Value ${dollars(o.valueCents)}`, o.maxTotalUses ? `${o.totalRedeemed}/${o.maxTotalUses} used` : `${o.totalRedeemed} used`, o.expiresAt && `Expires ${new Date(o.expiresAt).toLocaleDateString()}`]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <div className="flex gap-2">
                {o.status !== "active" && o.status !== "archived" && (
                  <Button size="sm" className="rounded-full" onClick={() => setStatus.mutate({ merchantId, offerId: o.id, status: "active" })}>Activate</Button>
                )}
                {o.status === "active" && (
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => setStatus.mutate({ merchantId, offerId: o.id, status: "paused" })}>Pause</Button>
                )}
                {o.status !== "archived" && (
                  <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setStatus.mutate({ merchantId, offerId: o.id, status: "archived" })}>Archive</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Profile ──────────────────────────────────────────────────────────────────
type ProfileMerchant = {
  businessName: string;
  category: string;
  description: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  phone: string | null;
  website: string | null;
};

function ProfilePanel({ merchantId, merchant, onSaved }: { merchantId: string; merchant: ProfileMerchant; onSaved: () => void }) {
  const [form, setForm] = useState({
    businessName: merchant.businessName,
    category: merchant.category as Category,
    description: merchant.description ?? "",
    address: merchant.address ?? "",
    city: merchant.city ?? "",
    state: merchant.state ?? "",
    postalCode: merchant.postalCode ?? "",
    phone: merchant.phone ?? "",
    website: merchant.website ?? "",
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = trpc.merchant.updateProfile.useMutation({
    onSuccess: () => {
      toast.success("Profile saved");
      onSaved();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="bg-card rounded-2xl border border-border p-6 shadow-card space-y-4 max-w-2xl">
      <div>
        <Label className="mb-1.5 block">Business name</Label>
        <Input value={form.businessName} maxLength={120} onChange={set("businessName")} />
      </div>
      <div>
        <Label className="mb-1.5 block">Category</Label>
        <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v as Category }))}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{MERCHANT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div>
        <Label className="mb-1.5 block">Description</Label>
        <Textarea value={form.description} maxLength={2000} rows={3} onChange={set("description")} />
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2"><Label className="mb-1.5 block">Street address</Label><Input value={form.address} onChange={set("address")} /></div>
        <div><Label className="mb-1.5 block">City</Label><Input value={form.city} onChange={set("city")} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div><Label className="mb-1.5 block">State</Label><Input value={form.state} onChange={set("state")} /></div>
          <div><Label className="mb-1.5 block">ZIP</Label><Input value={form.postalCode} onChange={set("postalCode")} /></div>
        </div>
        <div><Label className="mb-1.5 block">Phone</Label><Input value={form.phone} onChange={set("phone")} /></div>
        <div><Label className="mb-1.5 block">Website</Label><Input value={form.website} placeholder="https://" onChange={set("website")} /></div>
      </div>
      <Button className="rounded-full" disabled={!form.businessName.trim() || save.isPending} onClick={() => save.mutate({ merchantId, profile: form })}>
        {save.isPending ? "Saving..." : "Save profile"}
      </Button>
    </div>
  );
}
