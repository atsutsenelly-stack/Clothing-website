import type { Metadata } from "next";

import { StaticPage } from "@/components/content/StaticPage";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", description: "How NellyShop collects, uses and protects your personal information." };

export default function PrivacyPage() {
  return (
    <StaticPage eyebrow="Policies" title="Privacy policy" updated="December 2026" intro="We respect your privacy and handle your personal data in line with Ghana's Data Protection Act, 2012 (Act 843).">
      <h2>Information we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your name, email address, phone number and password (stored only as a secure one-way hash).</li>
        <li><strong>Delivery details:</strong> addresses you save or enter at checkout.</li>
        <li><strong>Orders:</strong> what you bought, amounts and order status.</li>
        <li><strong>Payments:</strong> payment references and status from Paystack. We never receive or store your full card details or mobile money PIN.</li>
        <li><strong>Technical data:</strong> limited security logs (such as IP address and sign-in events) used to protect accounts against fraud and abuse.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To process, deliver and support your orders.</li>
        <li>To manage your account and keep it secure.</li>
        <li>To send order and account emails (for example confirmations and password resets).</li>
        <li>To send marketing emails, only if you opt in. You can unsubscribe at any time.</li>
      </ul>
      <h2>Cookies and local storage</h2>
      <p>We use essential cookies to keep you signed in securely and to protect forms against misuse. Your bag, wishlist and recently viewed items are stored in your browser. We do not use advertising cookies.</p>
      <h2>Sharing</h2>
      <p>We share data only with providers that help us run the shop, such as Paystack (payments), our hosting and email providers, and delivery partners (name, phone and address for your delivery). We do not sell your personal data.</p>
      <h2>Your rights</h2>
      <p>You can ask to access, correct or delete your personal data, or object to marketing. Email us at {site.email}.</p>
      <h2>Security</h2>
      <p>We use encryption in transit, hashed passwords, access controls and monitoring to protect your information. No online service can be guaranteed 100% secure, but we work to keep your data safe.</p>
    </StaticPage>
  );
}
