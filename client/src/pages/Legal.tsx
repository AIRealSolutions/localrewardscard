import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { CONSUMER_TERMS_VERSION } from "@shared/const";
import { Star } from "lucide-react";

// PLACEHOLDER legal pages. The final text must be written/approved by counsel
// before launch (see docs/SEPARATION.md — legal release gate). Bump
// CONSUMER_TERMS_VERSION in shared/const.ts whenever this text changes.

function LegalShell({ title, children }: { title: string; children: React.ReactNode }) {
  useDocumentTitle(`${title} | Local Rewards`);
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-2xl mx-auto">
        <a href="/" className="flex items-center gap-2 mb-10">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Star className="w-4 h-4 text-primary-foreground fill-current" />
          </div>
          <span className="font-serif text-xl font-semibold text-foreground">Local Rewards</span>
        </a>
        <h1 className="font-serif text-3xl font-semibold text-foreground mb-2">{title}</h1>
        <p className="text-xs text-muted-foreground mb-8">Version {CONSUMER_TERMS_VERSION} — draft pending legal review.</p>
        <div className="space-y-4 text-sm text-foreground/90 leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="Terms of Use">
      <p>Local Rewards is a free membership that lets you discover participating local businesses and receive rewards they offer.</p>
      <p>Each reward is provided by the business that offers it, subject to the terms shown with that reward. Local Rewards does not sell products or services itself.</p>
      <p>Businesses that list on Local Rewards are reviewed before they appear publicly and must honor the rewards they publish.</p>
      <p>Full terms will be published here before public launch.</p>
    </LegalShell>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy">
      <p>Your Local Rewards account is yours. We do not sell your information, and we do not give a business your contact details unless you choose to share them with that specific business.</p>
      <p>Permission you give one business does not apply to any other business. You can review and withdraw marketing permissions at any time.</p>
      <p>Local Rewards is operated independently. Your account is not shared with any other product or platform.</p>
      <p>The full privacy policy will be published here before public launch.</p>
    </LegalShell>
  );
}
