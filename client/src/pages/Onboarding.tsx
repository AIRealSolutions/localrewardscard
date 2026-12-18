import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getLoginUrl } from "@/const";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { trpc } from "@/lib/trpc";
import { CONSUMER_TERMS_VERSION } from "@shared/const";
import { ArrowRight, CreditCard, Shield, Star, Store } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

/**
 * Local onboarding. A signed-in user can create their free member card and/or
 * apply to list a business. Nothing here depends on any other product.
 */
export default function Onboarding() {
  useDocumentTitle("Get Started | Local Rewards");
  const { user, loading, refresh } = useAuth();
  const [, navigate] = useLocation();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (!loading && !user) window.location.href = getLoginUrl();
  }, [loading, user]);

  useEffect(() => {
    if (user?.name && !fullName) setFullName(user.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.name]);

  const register = trpc.consumer.register.useMutation({
    onSuccess: async () => {
      await refresh();
      toast.success("Your Local Rewards card is ready!");
      navigate("/dashboard");
    },
    onError: (e) => toast.error(e.message),
  });

  if (loading || !user) return null;

  const submit = () => {
    if (!fullName.trim() || !accepted) return;
    register.mutate({
      fullName: fullName.trim(),
      phone: phone.trim() || null,
      acceptTerms: true,
      termsVersion: CONSUMER_TERMS_VERSION,
    });
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-3xl">
        <div className="flex items-center justify-center gap-2 mb-10">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
            <Star className="w-5 h-5 text-primary-foreground fill-current" />
          </div>
          <span className="font-serif text-2xl font-semibold text-foreground">Local Rewards</span>
        </div>

        <h1 className="font-serif text-3xl font-semibold text-foreground text-center mb-2">Welcome{user.name ? `, ${user.name}` : ""}</h1>
        <p className="text-muted-foreground text-center mb-10">What would you like to do?</p>

        <div className="grid md:grid-cols-2 gap-6">
          {/* ─── Member card ─────────────────────────────────────────────── */}
          <div className="bg-card rounded-2xl border border-border p-6 shadow-card flex flex-col">
            <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
              <CreditCard className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-xl font-semibold text-foreground mb-1">Get my free rewards card</h2>
            {user.consumer ? (
              <>
                <p className="text-sm text-muted-foreground mb-6">Your card is active.</p>
                <Button className="mt-auto rounded-full" onClick={() => navigate("/dashboard")}>
                  Go to my card <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-5">
                  Free forever. We never share your contact details with a business unless you choose to.
                </p>
                <div className="space-y-4 mb-5">
                  <div>
                    <Label htmlFor="fullName" className="text-sm mb-1.5 block">Full name</Label>
                    <Input id="fullName" value={fullName} maxLength={120} onChange={(e) => setFullName(e.target.value)} className="h-10 rounded-xl" />
                  </div>
                  <div>
                    <Label htmlFor="phone" className="text-sm mb-1.5 block">Mobile phone <span className="text-muted-foreground">(optional)</span></Label>
                    <Input id="phone" type="tel" value={phone} maxLength={32} onChange={(e) => setPhone(e.target.value)} className="h-10 rounded-xl" />
                  </div>
                  <label className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Checkbox checked={accepted} onCheckedChange={(v) => setAccepted(v === true)} className="mt-0.5" />
                    <span>
                      I agree to the <a href="/terms" target="_blank" className="text-primary underline">Terms</a> and{" "}
                      <a href="/privacy" target="_blank" className="text-primary underline">Privacy Policy</a>.
                    </span>
                  </label>
                </div>
                <Button
                  className="mt-auto rounded-full"
                  disabled={!fullName.trim() || !accepted || register.isPending}
                  onClick={submit}
                >
                  {register.isPending ? "Creating your card..." : "Create my card"}
                </Button>
              </>
            )}
          </div>

          {/* ─── Business ────────────────────────────────────────────────── */}
          <div className="bg-card rounded-2xl border border-border p-6 shadow-card flex flex-col">
            <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
              <Store className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-xl font-semibold text-foreground mb-1">List my business</h2>
            <p className="text-sm text-muted-foreground mb-6">
              Offer a reward to introduce yourself to local customers. Applications are reviewed before going live.
            </p>
            {user.merchants.length > 0 ? (
              <div className="mt-auto space-y-2">
                <Button className="w-full rounded-full" onClick={() => navigate("/merchant")}>
                  Go to business dashboard <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
                <Button variant="ghost" className="w-full rounded-full" onClick={() => navigate("/merchant/register")}>
                  Add another business
                </Button>
              </div>
            ) : (
              <Button variant="outline" className="mt-auto rounded-full" onClick={() => navigate("/merchant/register")}>
                Apply as a business <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            )}
          </div>
        </div>

        {user.isAdmin && (
          <div className="text-center mt-8">
            <Button variant="ghost" className="rounded-full" onClick={() => navigate("/admin")}>
              <Shield className="w-4 h-4 mr-2" /> Admin panel
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
