import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";

import { SummaryRows } from "@/components/Summary";
import { Alert, Button, Empty } from "@/components/ui";
import { useAuth } from "@/context/auth";
import { useBag } from "@/context/bag";
import { errorText } from "@/lib/api";
import { formatCedis } from "@/lib/format";
import { colors, ui } from "@/lib/theme";
import type { QuoteLine } from "@/lib/types";

export default function Bag() {
  const { user } = useAuth();
  const { quote, loading, reload, setQuantity, remove } = useBag();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  // Prices and stock can change while the app is open: re-price whenever the tab is shown.
  useFocusEffect(useCallback(() => {
    if (user) reload().catch((e) => setError(errorText(e)));
  }, [user, reload]));

  if (!user) {
    return (
      <View style={ui.screen}>
        <Empty title="Your bag" message="Sign in to add items and check out. Your bag is shared with the NellyShop website."
          action={<View style={{ alignSelf: "stretch", gap: 8 }}><Button title="Sign in" onPress={() => router.push("/login")} /><Button title="Create account" variant="outline" onPress={() => router.push("/register")} /></View>} />
      </View>
    );
  }

  async function change(line: QuoteLine, fn: () => Promise<void>) {
    setBusy(line.variant_id);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const lines = quote?.lines ?? [];
  return (
    <View style={ui.screen}>
      <FlatList
        data={lines}
        keyExtractor={(l) => String(l.variant_id)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => reload().catch(() => {})} />}
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        ListHeaderComponent={<Alert message={error || (quote?.problems ?? []).join(" ")} />}
        ListEmptyComponent={quote ? <Empty title="Your bag is empty" message="Find something you love." action={<Button title="Start shopping" onPress={() => router.push("/shop")} />} /> : undefined}
        renderItem={({ item }) => (
          <View style={[styles.line, busy === item.variant_id && { opacity: 0.5 }]}>
            <View style={styles.thumb}>{item.image ? <Image source={item.image} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={ui.body} numberOfLines={2}>{item.name}</Text>
              <Text style={ui.muted}>Size {item.size} · {formatCedis(item.unit_price_pesewas)}</Text>
              {item.problem ? <Text style={ui.error}>{item.problem}</Text> : null}
              <View style={styles.qtyRow}>
                <QtyButton label="−" a11y={`Decrease quantity of ${item.name}`} disabled={item.quantity <= 1 || busy !== null}
                  onPress={() => change(item, () => setQuantity(item.variant_id, item.quantity - 1))} />
                <Text style={styles.qty} accessibilityLabel={`Quantity ${item.quantity}`}>{item.quantity}</Text>
                <QtyButton label="+" a11y={`Increase quantity of ${item.name}`} disabled={item.quantity >= 20 || busy !== null}
                  onPress={() => change(item, () => setQuantity(item.variant_id, item.quantity + 1))} />
                <Pressable onPress={() => change(item, () => remove(item.variant_id))} accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.name}`} style={{ marginLeft: "auto", padding: 8 }}>
                  <Text style={{ color: colors.muted, textDecorationLine: "underline" }}>Remove</Text>
                </Pressable>
              </View>
            </View>
            <Text style={{ fontWeight: "600" }}>{formatCedis(item.line_total_pesewas)}</Text>
          </View>
        )}
        ListFooterComponent={quote && lines.length ? (
          <View style={{ backgroundColor: colors.white, padding: 16, gap: 14, marginTop: 8 }}>
            <SummaryRows quote={quote} />
            <Button title="Checkout" onPress={() => router.push("/checkout")} disabled={!quote.ok} />
            {!quote.ok ? <Text style={[ui.error, { textAlign: "center" }]}>Please fix the highlighted items first.</Text> : null}
          </View>
        ) : undefined}
      />
    </View>
  );
}

function QtyButton({ label, onPress, disabled, a11y }: { label: string; onPress: () => void; disabled: boolean; a11y: string }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={a11y}
      style={[styles.qtyBtn, disabled && { opacity: 0.35 }]}>
      <Text style={{ fontSize: 18 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", gap: 12, backgroundColor: colors.white, padding: 12 },
  thumb: { width: 72, aspectRatio: 3 / 4, backgroundColor: colors.sand },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  qtyBtn: { width: 40, height: 40, borderWidth: 1, borderColor: colors.stone, alignItems: "center", justifyContent: "center" },
  qty: { width: 32, textAlign: "center", fontSize: 15 },
});
