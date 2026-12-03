import { Link, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { Alert, Button, Empty, Loading } from "@/components/ui";
import { useAuth } from "@/context/auth";
import { api, errorText } from "@/lib/api";
import { formatCedis, formatDate } from "@/lib/format";
import { colors, ui } from "@/lib/theme";
import { ORDER_STATUS_LABELS, type OrderSummary } from "@/lib/types";

export default function Account() {
  const { user, loading, logout, refreshUser } = useAuth();
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [message, setMessage] = useState("");

  useFocusEffect(useCallback(() => {
    if (!user) return;
    api<{ items: OrderSummary[] }>("/orders").then((d) => setOrders(d.items)).catch((e) => setMessage(errorText(e)));
  }, [user]));

  if (loading) return <Loading />;
  if (!user) {
    return (
      <View style={ui.screen}>
        <Empty title="Your account" message="Sign in to see your orders and check out faster."
          action={<View style={{ alignSelf: "stretch", gap: 8 }}><Button title="Sign in" onPress={() => router.push("/login")} /><Button title="Create account" variant="outline" onPress={() => router.push("/register")} /></View>} />
      </View>
    );
  }

  return (
    <FlatList
      style={ui.screen}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      data={orders ?? []}
      keyExtractor={(o) => o.number}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 8 }}>
          <Text style={ui.h1}>Hello, {user.first_name}</Text>
          <Text style={ui.muted}>{user.email}</Text>
          {!user.email_verified ? (
            <View style={styles.verify}>
              <Text style={ui.body}>Please confirm your email address before checking out. We sent you a link.</Text>
              <View style={{ flexDirection: "row", gap: 16 }}>
                <Pressable accessibilityRole="button" onPress={async () => {
                  try {
                    setMessage((await api<{ message: string }>("/auth/resend-verification", { method: "POST" })).message);
                  } catch (e) { setMessage(errorText(e)); }
                }}><Text style={styles.link}>Resend link</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={() => refreshUser().catch(() => {})}><Text style={styles.link}>I&apos;ve confirmed it</Text></Pressable>
              </View>
            </View>
          ) : null}
          <Alert message={message} tone="success" />
          <Text style={[ui.h2, { marginTop: 8 }]}>Orders</Text>
          {orders?.length === 0 ? <Text style={ui.muted}>You haven&apos;t placed any orders yet.</Text> : null}
        </View>
      }
      renderItem={({ item }) => (
        <Link href={{ pathname: "/order/[number]", params: { number: item.number } }} asChild>
          <Pressable style={styles.order} accessibilityRole="link">
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "600" }}>{item.number}</Text>
              <Text style={ui.muted}>{formatDate(item.created_at)} · {ORDER_STATUS_LABELS[item.status]}</Text>
            </View>
            <Text style={{ fontWeight: "600" }}>{formatCedis(item.total_pesewas)}</Text>
          </Pressable>
        </Link>
      )}
      ListFooterComponent={<View style={{ marginTop: 24 }}><Button title="Sign out" variant="outline" onPress={() => logout()} /></View>}
    />
  );
}

const styles = StyleSheet.create({
  verify: { borderWidth: 1, borderColor: colors.gold, backgroundColor: "#F8F1E5", padding: 12, gap: 8 },
  link: { color: colors.ink, fontWeight: "600", textDecorationLine: "underline" },
  order: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.white, padding: 14 },
});
