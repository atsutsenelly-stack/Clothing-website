import { Link } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { ProductTile } from "@/components/ProductTile";
import { Alert } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { colors, fonts, ui } from "@/lib/theme";
import type { ProductCard, ProductPage } from "@/lib/types";

const DEPARTMENTS = [
  { slug: "women", name: "Women" },
  { slug: "men", name: "Men" },
  { slug: "kids", name: "Kids" },
  { slug: "women-african-prints", name: "African Prints" },
];

async function fetchRows(): Promise<{ title: string; items: ProductCard[] }[]> {
  const [newest, best] = await Promise.all([
    api<ProductPage>("/products?sort=newest&page_size=8"),
    api<ProductPage>("/products?sort=popular&page_size=8"),
  ]);
  return [{ title: "New arrivals", items: newest.items }, { title: "Popular now", items: best.items }];
}

export default function Home() {
  const { width } = useWindowDimensions();
  const [rows, setRows] = useState<{ title: string; items: ProductCard[] }[]>([]);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      fetchRows().then(
        (r) => { setRows(r); setError(""); },
        (e) => setError(errorText(e)),
      ),
    [],
  );

  useEffect(() => {
    let active = true;
    fetchRows().then((r) => active && setRows(r), (e) => active && setError(errorText(e)));
    return () => {
      active = false;
    };
  }, []);

  const tile = Math.min(180, (width - 48) / 2.2);
  return (
    <ScrollView
      style={ui.screen}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <View style={styles.hero}>
        <Text style={[ui.eyebrow, { color: colors.gold }]}>Fashion for everyone</Text>
        <Text style={styles.heroTitle}>Made to be worn with confidence</Text>
        <Text style={styles.heroText}>Women, men, kids and African prints — delivered across Ghana.</Text>
      </View>

      <View style={styles.departments}>
        {DEPARTMENTS.map((d) => (
          <Link key={d.slug} href={{ pathname: "/shop", params: { category: d.slug } }} asChild>
            <Pressable style={styles.dept} accessibilityRole="link">
              <Text style={styles.deptText}>{d.name}</Text>
            </Pressable>
          </Link>
        ))}
      </View>

      <View style={{ paddingHorizontal: 16 }}><Alert message={error} /></View>

      {rows.map((row) => (
        <View key={row.title} style={{ marginTop: 24 }}>
          <View style={styles.rowHead}>
            <Text style={ui.h2}>{row.title}</Text>
            <Link href="/shop" style={styles.viewAll}>View all</Link>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
            {row.items.map((p) => <ProductTile key={p.id} product={p} width={tile} />)}
          </ScrollView>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.ink, padding: 24, paddingVertical: 36, gap: 10 },
  heroTitle: { fontFamily: fonts.display, fontSize: 32, color: colors.ivory, lineHeight: 38 },
  heroText: { color: colors.stone, fontSize: 15, lineHeight: 22 },
  departments: { flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 16 },
  dept: { borderWidth: 1, borderColor: colors.ink, paddingHorizontal: 14, paddingVertical: 10 },
  deptText: { fontSize: 14, fontWeight: "600", color: colors.ink },
  rowHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingHorizontal: 16, marginBottom: 12 },
  viewAll: { fontSize: 14, fontWeight: "600", color: colors.ink, textDecorationLine: "underline" },
});
