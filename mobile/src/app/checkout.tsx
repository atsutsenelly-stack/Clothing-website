import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { SummaryRows } from "@/components/Summary";
import { Alert, Button, Field, Loading } from "@/components/ui";
import { useAuth } from "@/context/auth";
import { api, ApiError, errorText } from "@/lib/api";
import { PAYMENT_RETURN_URL } from "@/lib/config";
import { colors, ui } from "@/lib/theme";
import type { Address, CheckoutOut, CheckoutSummary } from "@/lib/types";
import { GHANA_REGIONS, isPaystackUrl } from "@/lib/validation";

const EMPTY = { full_name: "", phone: "", line1: "", line2: "", city: "", region: "", digital_address: "" };

export default function Checkout() {
  const { user } = useAuth();
  const [quote, setQuote] = useState<CheckoutSummary | null>(null);
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressId, setAddressId] = useState<number | "new">("new");
  const [form, setForm] = useState(EMPTY);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Address[]>("/me/addresses").then((list) => {
      setAddresses(list);
      const def = list.find((a) => a.is_default) ?? list[0];
      if (def) setAddressId(def.id);
    }).catch(() => setAddresses([]));
  }, []);

  useEffect(() => {
    api<CheckoutSummary>(`/checkout/summary${applied ? `?coupon_code=${encodeURIComponent(applied)}` : ""}`)
      .then(setQuote)
      .catch((e) => setError(errorText(e)));
  }, [applied]);

  if (!user) return null;
  if (!quote || addresses === null) return <Loading />;
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm({ ...form, [k]: v });

  async function pay() {
    setBusy(true);
    setError("");
    setErrors({});
    try {
      const address = addressId === "new"
        ? { address: { ...form, line2: form.line2 || null, digital_address: form.digital_address || null, is_default: addresses!.length === 0 }, save_address: true }
        : { address_id: addressId };
      // The server re-prices the bag and creates the order; it never trusts amounts from the app.
      const out = await api<CheckoutOut>("/checkout", {
        method: "POST",
        body: { ...address, coupon_code: quote?.coupon_code ?? null, client: "mobile" },
      });
      if (!isPaystackUrl(out.authorization_url)) throw new Error("Unexpected payment page address.");
      // Paystack's own secure page. Whatever happens there, the next screen asks OUR server to verify.
      await WebBrowser.openAuthSessionAsync(out.authorization_url, PAYMENT_RETURN_URL);
      router.replace({ pathname: "/payment", params: { reference: out.reference } });
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(Object.fromEntries(e.fields.filter((f) => f.field).map((f) => [f.field!.replace(/^address\./, ""), f.message])));
      }
      setError(errorText(e, "We couldn't start the payment. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  // Until the summary says otherwise, assume a confirmed email is needed (the server checks again).
  const needsVerifying = !user.email_verified && (quote?.email_verification_required ?? true);

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {needsVerifying ? <Alert message="Please confirm your email address (see the Account tab) before paying." /> : null}
        <Alert message={error} />

        <Text style={ui.h2}>Delivery address</Text>
        {addresses.map((a) => (
          <Option key={a.id} selected={addressId === a.id} onPress={() => setAddressId(a.id)}
            label={`${a.full_name} · ${a.phone}\n${a.line1}${a.line2 ? `, ${a.line2}` : ""}, ${a.city}, ${a.region}`} />
        ))}
        {addresses.length > 0 ? <Option selected={addressId === "new"} onPress={() => setAddressId("new")} label="Use a new address" /> : null}
        {addressId === "new" ? (
          <View style={{ gap: 12 }}>
            <Field label="Full name" value={form.full_name} onChangeText={set("full_name")} autoComplete="name" maxLength={160} error={errors.full_name} />
            <Field label="Phone" value={form.phone} onChangeText={set("phone")} keyboardType="phone-pad" autoComplete="tel" maxLength={20} error={errors.phone} />
            <Field label="Address" value={form.line1} onChangeText={set("line1")} placeholder="House number and street" maxLength={200} error={errors.line1} />
            <Field label="Landmark / apartment (optional)" value={form.line2} onChangeText={set("line2")} maxLength={200} error={errors.line2} />
            <Field label="Town / city" value={form.city} onChangeText={set("city")} maxLength={100} error={errors.city} />
            <Text style={ui.label}>Region</Text>
            <View style={styles.regions} accessibilityRole="radiogroup">
              {GHANA_REGIONS.map((r) => (
                <Pressable key={r} onPress={() => set("region")(r)} accessibilityRole="radio" accessibilityState={{ checked: form.region === r }}
                  style={[styles.region, form.region === r && styles.regionActive]}>
                  <Text style={{ fontSize: 13, color: form.region === r ? colors.ivory : colors.ink }}>{r}</Text>
                </Pressable>
              ))}
            </View>
            {errors.region ? <Text style={ui.error}>{errors.region}</Text> : null}
            <Field label="GhanaPost GPS (optional)" value={form.digital_address} onChangeText={set("digital_address")} autoCapitalize="characters" placeholder="GA-123-4567" maxLength={20} error={errors.digital_address} />
          </View>
        ) : null}

        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Field label="Discount code" value={coupon} onChangeText={setCoupon} autoCapitalize="characters" maxLength={40} error={quote.coupon_error ?? undefined} />
          </View>
          <View style={{ marginBottom: quote.coupon_error ? 22 : 0 }}><Button title="Apply" variant="outline" onPress={() => setApplied(coupon.trim())} /></View>
        </View>

        <View style={{ backgroundColor: colors.white, padding: 16, gap: 12 }}>
          {quote.lines.map((l) => (
            <Text key={l.variant_id} style={ui.body}>{l.name} · {l.size} × {l.quantity}{l.problem ? ` — ${l.problem}` : ""}</Text>
          ))}
          <SummaryRows quote={quote} />
        </View>
        <Button title="Pay with Paystack" onPress={pay} loading={busy} disabled={!quote.ok || needsVerifying}
          accessibilityHint="Opens Paystack's secure payment page" />
        <Text style={[ui.muted, { textAlign: "center" }]}>Mobile Money or card on Paystack&apos;s secure page. We never see your card details.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Option({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }}
      style={[styles.option, selected && { borderColor: colors.ink, backgroundColor: colors.white }]}>
      <View style={[styles.dot, selected && { backgroundColor: colors.terracotta, borderColor: colors.terracotta }]} />
      <Text style={[ui.body, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: "row", gap: 12, borderWidth: 1, borderColor: colors.stone, padding: 14, alignItems: "center" },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.muted },
  regions: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  region: { borderWidth: 1, borderColor: colors.stone, backgroundColor: colors.white, paddingHorizontal: 10, paddingVertical: 8 },
  regionActive: { backgroundColor: colors.ink, borderColor: colors.ink },
});
