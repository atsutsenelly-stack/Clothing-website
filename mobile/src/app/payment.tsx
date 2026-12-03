import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "@/components/ui";
import { useAuth } from "@/context/auth";
import { useBag } from "@/context/bag";
import { api, errorText } from "@/lib/api";
import { colors, ui } from "@/lib/theme";
import type { PaymentStatus } from "@/lib/types";
import { isValidReference } from "@/lib/validation";

const MAX_POLLS = 8;

/**
 * Reached after Paystack (or via nellyshop://payment?reference=… from the website).
 * Coming back here proves nothing: the server verifies the transaction with Paystack itself.
 */
export default function Payment() {
  const { reference } = useLocalSearchParams<{ reference?: string }>();
  const { user } = useAuth();
  const { reload } = useBag();
  const valid = isValidReference(reference);
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [error, setError] = useState(valid ? "" : "This payment link is not valid.");
  const [polls, setPolls] = useState(0);

  useEffect(() => {
    if (!valid || !user) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    api<PaymentStatus>(`/payments/verify/${encodeURIComponent(reference!)}`)
      .then((s) => {
        if (!active) return;
        setStatus(s);
        if (s.payment === "success") reload().catch(() => {});
        if (s.payment === "pending" && polls < MAX_POLLS) timer = setTimeout(() => setPolls((n) => n + 1), 3000);
      })
      .catch((e) => active && setError(errorText(e)));
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [valid, user, reference, polls, reload]);

  const done = (
    <View style={{ alignSelf: "stretch", gap: 8, marginTop: 16 }}>
      {status ? <Button title="View order" onPress={() => router.replace({ pathname: "/order/[number]", params: { number: status.order_number } })} /> : null}
      <Button title="Continue shopping" variant="outline" onPress={() => router.replace("/")} />
    </View>
  );

  let title = "Confirming your payment…";
  let body = "Please wait a moment.";
  if (error) [title, body] = ["We couldn't confirm this payment", error];
  else if (status?.payment === "success") [title, body] = ["Thank you for your order!", `${status.message} Order ${status.order_number}.`];
  else if (status?.payment === "pending") [title, body] = ["Payment pending", polls >= MAX_POLLS ? "This is taking longer than usual. Your order will update as soon as Paystack confirms." : status.message];
  else if (status) [title, body] = ["Payment not completed", status.message];

  return (
    <View style={[ui.screen, { padding: 24, alignItems: "center", justifyContent: "center", gap: 12 }]} accessibilityLiveRegion="polite">
      {!status && !error ? <ActivityIndicator size="large" color={colors.terracotta} /> : null}
      <Text style={[ui.h1, { textAlign: "center" }]} accessibilityRole="header">{title}</Text>
      <Text style={[ui.body, { textAlign: "center", color: colors.inkSoft }]}>{body}</Text>
      {status || error ? done : null}
    </View>
  );
}
