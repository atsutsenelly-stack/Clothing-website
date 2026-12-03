import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";

import { ProductTile } from "@/components/ProductTile";
import { Alert, Empty } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { colors, ui } from "@/lib/theme";
import type { ProductCard, ProductPage } from "@/lib/types";

const FILTERS = [
  { slug: "", name: "All" }, { slug: "women", name: "Women" }, { slug: "men", name: "Men" },
  { slug: "kids", name: "Kids" }, { slug: "women-african-prints", name: "African Prints" },
];
const SORTS = [["newest", "Newest"], ["price_asc", "Price ↑"], ["price_desc", "Price ↓"], ["popular", "Popular"]] as const;

export default function Shop() {
  const params = useLocalSearchParams<{ category?: string }>();
  const { width } = useWindowDimensions();
  const [category, setCategory] = useState(params.category ?? "");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<string>("newest");
  const [items, setItems] = useState<ProductCard[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [loadedKey, setLoadedKey] = useState("");
  const request = useRef(0);
  const searchKey = `${category}|${q}|${sort}`;
  const loading = loadingMore || loadedKey !== searchKey; // derived: page 1 of the current search not back yet

  // Follow department links from the Home tab.
  const [lastParam, setLastParam] = useState(params.category);
  if (params.category !== lastParam) {
    setLastParam(params.category);
    setCategory(params.category ?? "");
  }

  const fetchPage = useCallback((pageNo: number) => {
    const qs = new URLSearchParams({ page: String(pageNo), page_size: "20", sort });
    if (category) qs.set("category", category);
    if (q) qs.set("q", q);
    return api<ProductPage>(`/products?${qs}`);
  }, [category, q, sort]);

  // First page whenever the search changes. Older responses are ignored.
  useEffect(() => {
    const id = ++request.current;
    fetchPage(1).then(
      (data) => {
        if (id !== request.current) return;
        setItems(data.items);
        setPage(1);
        setPages(data.pages);
        setError("");
        setLoadedKey(searchKey);
      },
      (e) => {
        if (id !== request.current) return;
        setError(errorText(e));
        setLoadedKey(searchKey);
      },
    );
  }, [fetchPage, searchKey]);

  async function loadMore() {
    if (loading || page >= pages) return;
    const id = request.current;
    setLoadingMore(true);
    try {
      const data = await fetchPage(page + 1);
      if (id !== request.current) return;
      setItems((prev) => [...prev, ...data.items]);
      setPage(data.page);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoadingMore(false);
    }
  }

  const columns = width > 600 ? 3 : 2;
  const tile = (width - 16 * 2 - 12 * (columns - 1)) / columns;

  return (
    <View style={ui.screen}>
      <View style={{ padding: 16, gap: 12 }}>
        <TextInput
          style={ui.input}
          placeholder="Search products"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          accessibilityLabel="Search products"
          onSubmitEditing={(e) => setQ(e.nativeEvent.text.trim())}
          maxLength={100}
          clearButtonMode="while-editing"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map((f) => (
            <Chip key={f.slug} label={f.name} active={category === f.slug} onPress={() => setCategory(f.slug)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {SORTS.map(([v, l]) => <Chip key={v} label={l} active={sort === v} onPress={() => setSort(v)} small />)}
        </ScrollView>
        <Alert message={error} />
      </View>
      <FlatList
        data={items}
        key={columns}
        numColumns={columns}
        keyExtractor={(p) => String(p.id)}
        columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
        contentContainerStyle={{ gap: 20, paddingBottom: 32 }}
        renderItem={({ item }) => <ProductTile product={item} width={tile} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={!loading && !error ? <Empty title="Nothing found" message="Try another search or category." /> : undefined}
        ListFooterComponent={loading ? <ActivityIndicator color={colors.terracotta} style={{ margin: 16 }} /> : undefined}
      />
    </View>
  );
}

function Chip({ label, active, onPress, small }: { label: string; active: boolean; onPress: () => void; small?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, small && styles.chipSmall, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && { color: colors.ivory }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { borderWidth: 1, borderColor: colors.stone, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 8 },
  chipSmall: { paddingVertical: 6 },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 13, color: colors.ink, fontWeight: "500" },
});
