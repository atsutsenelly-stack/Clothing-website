import * as WebBrowser from "expo-web-browser";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert as NativeAlert, ScrollView, StyleSheet, Text, View } from "react-native";

import { Alert, Button, Loading } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { PAYMENT_RETURN_URL } from "@/lib/config";
import { formatCedis, formatDate } from "@/lib/format";
import { colors, ui } from "@/lib/theme";
import { ORDER_STATUS_LABELS, type CheckoutOut, type Order } from "@/lib/types";
import { isPaystackUrl } from "@/lib/validation";

export default function OrderScreen() {
  const { number } = useLocalSearchParams<{ number: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<Order>(`/orders/${encodeURIComponent(number)}`).then(setOrder).catch((e) => setError(errorText(e))), [number]);
  useEffect(() => {
    load();
  }, [load]);

  if (!order) return error ? <View style={{ padding: 16 }}><Alert message={error} /></View> : <Loading />;

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const out = await api<CheckoutOut>(`/orders/${encodeURIComponent(number)}/pay`, { method: "POST" });
      if (!isPaystackUrl(out.authorization_url)) throw new Error("Unexpected payment page address.");
      await WebBrowser.openAuthSessionAsync(out.authorization_url, PAYMENT_RETURN_URL);
      router.replace({ pathname: "/payment", params: { reference: out.reference } });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    NativeAlert.alert("Cancel order?", "This order hasn't been paid yet.", [
      { text: "Keep it", style: "cancel" },
      { text: "Cancel order", style: "destructive", onPress: async () => {
        try {
          setOrder(await api<Order>(`/orders/${encodeURIComponent(number)}/cancel`, { method: "POST" }));
        } catch (e) {
          setError(errorText(e));
        }
      } },
    ]);
  }

  return (
    <ScrollView style={ui.screen} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: order.number }} />
      <View style={{ gap: 4 }}>
        <Text style={ui.h2}>{ORDER_STATUS_LABELS[order.status]}</Text>
        <Text style={ui.muted}>Placed {formatDate(order.created_at)}{order.tracking_number ? ` · Tracking ${order.tracking_number}` : ""}</Text>
      </View>
      <Alert message={error} />
      {order.status === "pending_payment" ? (
        <View style={{ gap: 8 }}>
          <Button title={`Pay ${formatCedis(order.total_pesewas)}`} onPress={pay} loading={busy} />
          <Button title="Cancel order" variant="outline" onPress={cancel} />
        </View>
      ) : null}

      <View style={styles.card}>
        {order.items.map((it, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={styles.thumb}>{it.image_url ? <Image source={it.image_url} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
            <View style={{ flex: 1 }}>
              <Text style={ui.body}>{it.product_name}</Text>
              <Text style={ui.muted}>Size {it.size_label} · Qty {it.quantity}</Text>
            </View>
            <Text style={{ fontWeight: "600" }}>{formatCedis(it.line_total_pesewas)}</Text>
          </View>
        ))}
        <View style={{ borderTopWidth: 1, borderTopColor: colors.stone, paddingTop: 10, gap: 4 }}>
          <Text style={ui.body}>Subtotal {formatCedis(order.subtotal_pesewas)}</Text>
          {order.discount_pesewas ? <Text style={ui.body}>Discount −{formatCedis(order.discount_pesewas)}</Text> : null}
          <Text style={ui.body}>Delivery {order.delivery_fee_pesewas ? formatCedis(order.delivery_fee_pesewas) : "Free"}</Text>
          <Text style={[ui.body, { fontWeight: "700" }]}>Total {formatCedis(order.total_pesewas)}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={ui.label}>Delivery to</Text>
        <Text style={ui.body}>{order.ship_full_name} · {order.ship_phone}{"\n"}{order.ship_line1}, {order.ship_city}, {order.ship_region}</Text>
      </View>

      <View style={styles.card}>
        <Text style={ui.label}>Progress</Text>
        {order.history.map((h, i) => (
          <View key={i}>
            <Text style={ui.body}>{ORDER_STATUS_LABELS[h.status]} · <Text style={ui.muted}>{formatDate(h.created_at)}</Text></Text>
            {h.note ? <Text style={ui.muted}>{h.note}</Text> : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, padding: 16, gap: 12 },
  thumb: { width: 56, aspectRatio: 3 / 4, backgroundColor: colors.sand },
});
