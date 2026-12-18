import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { trpc } from "@/lib/trpc";
import { MERCHANT_CATEGORIES } from "@shared/const";
import { ArrowLeft, Star, Store } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type Category = (typeof MERCHANT_CATEGORIES)[number];

export default function MerchantRegister() {
  useDocumentTitle("List Your Business | Local Rewards");
  const { refresh } = useAuth();
  const [, navigate] = useLocation();
  const { data: communities } = trpc.communities.list.useQuery();

  const [form, setForm] = useState({
    businessName: "",
    category: "" as Category | "",
    description: "",
    address: "",
    city: "",
    state: "NC",
    postalCode: "",
    phone: "",
    website: "",
  });
  const [communitySlugs, setCommunitySlugs] = useState<string[]>([]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const register = trpc.merchant.register.useMutation({
    onSuccess: async () => {
      await refresh();
      toast.success("Application submitted! We'll review it shortly.");
      navigate("/merchant");
    },
    onError: (e) => toast.error(e.message),
  });

  const canSubmit = form.businessName.trim() && form.category && communitySlugs.length > 0 && !register.isPending;

  const submit = () => {
    if (!canSubmit || !form.category) return;
    register.mutate({ ...form, category: form.category, communitySlugs });
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-10">
          <button onClick={() => navigate("/onboarding")} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Star className="w-4 h-4 text-primary-foreground fill-current" />
            </div>
            <span className="font-serif text-xl font-semibold text-foreground">Local Rewards</span>
          </div>
        </div>

        <div className="flex items-center gap-3 mb-2">
          <Store className="w-6 h-6 text-primary" />
          <h1 className="font-serif text-3xl font-semibold text-foreground">List your business</h1>
        </div>
        <p className="text-muted-foreground mb-8">
          Tell us about your business. Every listing is reviewed before it appears in the directory — usually within a
          couple of business days.
        </p>

        <div className="bg-card rounded-2xl border border-border p-6 shadow-card space-y-5">
          <div>
            <Label htmlFor="businessName" className="mb-1.5 block">Business name *</Label>
            <Input id="businessName" value={form.businessName} maxLength={120} onChange={set("businessName")} />
          </div>
          <div>
            <Label className="mb-1.5 block">Category *</Label>
            <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v as Category }))}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choose a category" /></SelectTrigger>
              <SelectContent>
                {MERCHANT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="description" className="mb-1.5 block">Short description</Label>
            <Textarea id="description" value={form.description} maxLength={2000} onChange={set("description")} rows={3} />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Label htmlFor="address" className="mb-1.5 block">Street address</Label>
              <Input id="address" value={form.address} maxLength={200} onChange={set("address")} />
            </div>
            <div>
              <Label htmlFor="city" className="mb-1.5 block">City</Label>
              <Input id="city" value={form.city} maxLength={80} onChange={set("city")} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="state" className="mb-1.5 block">State</Label>
                <Input id="state" value={form.state} maxLength={40} onChange={set("state")} />
              </div>
              <div>
                <Label htmlFor="postalCode" className="mb-1.5 block">ZIP</Label>
                <Input id="postalCode" value={form.postalCode} maxLength={20} onChange={set("postalCode")} />
              </div>
            </div>
            <div>
              <Label htmlFor="phone" className="mb-1.5 block">Business phone</Label>
              <Input id="phone" type="tel" value={form.phone} maxLength={32} onChange={set("phone")} />
            </div>
            <div>
              <Label htmlFor="website" className="mb-1.5 block">Website</Label>
              <Input id="website" type="url" placeholder="https://" value={form.website} maxLength={200} onChange={set("website")} />
            </div>
          </div>
          <div>
            <Label className="mb-2 block">Which communities do you serve? *</Label>
            <div className="flex flex-wrap gap-4">
              {(communities ?? []).map((c) => (
                <label key={c.slug} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={communitySlugs.includes(c.slug)}
                    onCheckedChange={(v) =>
                      setCommunitySlugs((s) => (v === true ? [...s, c.slug] : s.filter((x) => x !== c.slug)))
                    }
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            By applying you agree to the <a href="/terms" target="_blank" className="underline">Terms</a>. You'll only
            ever receive contact details from customers who explicitly choose to share them with your business.
          </p>
          <Button className="w-full rounded-full h-11" disabled={!canSubmit} onClick={submit}>
            {register.isPending ? "Submitting..." : "Submit for review"}
          </Button>
        </div>
      </div>
    </div>
  );
}
