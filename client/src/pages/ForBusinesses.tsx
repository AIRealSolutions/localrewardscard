import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import {
  ArrowRight, Star, Users,
  BarChart3, Gift, TrendingUp, CheckCircle, MapPin, ShieldCheck
} from "lucide-react";
import { useLocation } from "wouter";

const SIGNUP_URL = "/login?mode=signup";

const features = [
  {
    icon: <Gift className="w-6 h-6" />,
    title: "Offer a Welcome Reward",
    desc: "Introduce your business with a free item, service or discount. You set the quantity, dates and terms.",
  },
  {
    icon: <MapPin className="w-6 h-6" />,
    title: "Community Directory",
    desc: "Approved businesses are listed in their local community directory, starting with Southport, Oak Island and Brunswick County.",
  },
  {
    icon: <ShieldCheck className="w-6 h-6" />,
    title: "Permission-Based Contacts",
    desc: "Customers choose whether to share their contact details with your business. No purchased lists, no surprises.",
  },
  {
    icon: <TrendingUp className="w-6 h-6" />,
    title: "Loyalty & Milestones",
    desc: "Recognize repeat customers with points and visit milestones that celebrate their loyalty.",
  },
  {
    icon: <Users className="w-6 h-6" />,
    title: "Team Access",
    desc: "Owners and managers run offers; cashiers get a limited view to confirm rewards in-store.",
  },
  {
    icon: <BarChart3 className="w-6 h-6" />,
    title: "Simple Reporting",
    desc: "See enrolled members, active offers and confirmed redemptions from your business dashboard.",
  },
  {
    icon: <CheckCircle className="w-6 h-6" />,
    title: "Use Any CRM — or None",
    desc: "Local Rewards stands on its own. Keep using whatever tools you already have.",
  },
  {
    icon: <Star className="w-6 h-6" />,
    title: "Free During the Pilot",
    desc: "Enrollment is free while we launch in Southport. Any future pricing will be agreed with you in advance.",
  },
];

const steps = [
  { step: "01", title: "Create an Account", desc: "Sign up with your email right here on Local Rewards." },
  { step: "02", title: "Apply", desc: "Tell us about your business and which communities you serve." },
  { step: "03", title: "Get Approved", desc: "We review every listing before it goes live in the directory." },
  { step: "04", title: "Publish Your Reward", desc: "Create your welcome offer and start meeting new local customers." },
];

export default function ForBusinesses() {
  useDocumentTitle("For Businesses — Build Customer Loyalty | Local Rewards");
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen bg-background">
      {/* ─── Nav ─────────────────────────────────────────────────────────────── */}
      <nav className="sticky top-0 z-50 glass border-b border-border/60">
        <div className="container flex items-center justify-between h-16">
          <button onClick={() => navigate("/")} className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Star className="w-4 h-4 text-primary-foreground fill-current" />
            </div>
            <span className="font-serif text-xl font-semibold text-foreground">Local Rewards</span>
          </button>
          <div className="flex items-center gap-3">
            <button onClick={() => navigate("/")} className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden sm:block">
              For Consumers
            </button>
            <Button asChild size="sm" className="rounded-full px-5">
              <a href={SIGNUP_URL}>List Your Business</a>
            </Button>
          </div>
        </div>
      </nav>

      {/* ─── Hero ─────────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/6 via-transparent to-accent/8 pointer-events-none" />
        <div className="container py-24 md:py-32">
          <div className="max-w-2xl">
            <Badge variant="secondary" className="mb-6 rounded-full px-4 py-1.5 text-xs font-medium tracking-widest uppercase">
              For Local Businesses
            </Badge>
            <h1 className="text-5xl md:text-6xl font-serif font-semibold text-foreground mb-6 leading-[1.1]">
              Turn Every Visit<br />
              <span className="text-primary">Into a Loyal Customer</span>
            </h1>
            <p className="text-lg text-muted-foreground mb-10 max-w-lg leading-relaxed">
              Offer a meaningful welcome reward and meet new customers in your community — customers who
              choose to hear from you.
            </p>
            <div className="flex flex-wrap gap-4">
              <Button asChild size="lg" className="rounded-full px-8 h-12 text-base font-semibold shadow-lg">
                <a href={SIGNUP_URL}>
                  List Your Business <ArrowRight className="ml-2 w-4 h-4" />
                </a>
              </Button>
              <Button asChild variant="outline" size="lg" className="rounded-full px-8 h-12 text-base">
                <a href="/directory">See the Directory</a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Why Local Rewards ────────────────────────────────────────────────── */}
      <section className="py-6 border-y border-border bg-secondary/20">
        <div className="container">
          <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-sm text-muted-foreground">
            {["Free during the pilot", "Every listing reviewed", "Customers opt in to hear from you", "Works with any CRM"].map(item => (
              <div key={item} className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-primary flex-shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Features Grid ────────────────────────────────────────────────────── */}
      <section className="py-24">
        <div className="container">
          <div className="text-center mb-16">
            <Badge variant="outline" className="mb-4 rounded-full text-xs uppercase tracking-widest">What You Get</Badge>
            <h2 className="text-3xl md:text-4xl font-serif font-semibold text-foreground mb-4">
              A Better Way to<br />Meet Local Customers
            </h2>
            <p className="text-muted-foreground max-w-md mx-auto">
              Local Rewards is a community network: your reward introduces you, and customers decide how they hear from you next.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map((f, i) => (
              <div key={i} className="bg-card rounded-2xl p-6 shadow-card border border-border/60 hover:shadow-md transition-shadow">
                <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
                  {f.icon}
                </div>
                <h3 className="text-sm font-semibold text-foreground mb-2">{f.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── How to Join ──────────────────────────────────────────────────────── */}
      <section className="py-24 bg-secondary/30">
        <div className="container">
          <div className="text-center mb-16">
            <Badge variant="outline" className="mb-4 rounded-full text-xs uppercase tracking-widest">Getting Started</Badge>
            <h2 className="text-3xl md:text-4xl font-serif font-semibold text-foreground mb-4">
              How to Join the Network
            </h2>
            <p className="text-muted-foreground max-w-md mx-auto">
              Apply in a few minutes — no other accounts or platforms required.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((s, i) => (
              <div key={i} className="bg-card rounded-2xl p-7 shadow-card border border-border/60">
                <div className="text-5xl font-serif font-bold text-primary/10 mb-4 leading-none">{s.step}</div>
                <h3 className="text-base font-semibold text-foreground mb-2">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Call to Action ───────────────────────────────────────────────────── */}
      <section className="py-20">
        <div className="container">
          <div className="bg-primary rounded-3xl p-10 md:p-14 text-primary-foreground text-center max-w-3xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-primary-foreground/10 flex items-center justify-center mx-auto mb-6">
              <MapPin className="w-8 h-8 text-primary-foreground" />
            </div>
            <h2 className="text-3xl md:text-4xl font-serif font-semibold mb-4">
              Ready to Join the Network?
            </h2>
            <p className="text-primary-foreground/80 mb-8 text-base leading-relaxed max-w-xl mx-auto">
              Create a free account, tell us about your business, and publish your welcome reward once you're approved.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Button asChild size="lg" variant="secondary" className="rounded-full px-8 h-12 text-base font-semibold">
                <a href={SIGNUP_URL}>
                  Start Your Application <ArrowRight className="ml-2 w-4 h-4" />
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Footer ───────────────────────────────────────────────────────────── */}
      <footer className="border-t border-border py-10 bg-secondary/10">
        <div className="container flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-primary flex items-center justify-center">
              <Star className="w-3 h-3 text-primary-foreground fill-current" />
            </div>
            <span className="font-serif text-sm font-medium text-foreground">Local Rewards</span>
          </div>
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} Local Rewards. Supporting local commerce, one visit at a time.
          </p>
          <div className="flex gap-5 text-xs text-muted-foreground">
            <button onClick={() => navigate("/")} className="hover:text-foreground transition-colors">For Consumers</button>
            <a href="/directory" className="hover:text-foreground transition-colors">Find Businesses</a>
            <a href="/privacy" className="hover:text-foreground transition-colors">Privacy</a>
            <a href="/terms" className="hover:text-foreground transition-colors">Terms</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
