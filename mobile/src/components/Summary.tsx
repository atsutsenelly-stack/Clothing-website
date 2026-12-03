import { StyleSheet, Text, View } from "react-native";

import { formatCedis } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { Quote } from "@/lib/types";

/** Totals exactly as the server calculated them. */
export function SummaryRows({ quote }: { quote: Quote }) {
  return (
    <View style={{ gap: 8 }}>
      <Row label="Subtotal" value={formatCedis(quote.subtotal_pesewas)} />
      {quote.discount_pesewas > 0 ? <Row label={`Discount${quote.coupon_code ? ` (${quote.coupon_code})` : ""}`} value={`−${formatCedis(quote.discount_pesewas)}`} /> : null}
      <Row label="Delivery" value={quote.delivery_fee_pesewas ? formatCedis(quote.delivery_fee_pesewas) : "Free"} />
      <View style={styles.total}><Row label="Total" value={formatCedis(quote.total_pesewas)} bold /></View>
    </View>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.text, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.text, bold && styles.bold]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 15, color: colors.ink },
  bold: { fontWeight: "700", fontSize: 17 },
  total: { borderTopWidth: 1, borderTopColor: colors.stone, paddingTop: 10 },
});
