import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Alert, Button, Empty, Loading } from "@/components/ui";
import { useAuth } from "@/context/auth";
import { useBag } from "@/context/bag";
import { api, ApiError, errorText } from "@/lib/api";
import { formatCedis } from "@/lib/format";
import { colors, ui } from "@/lib/theme";
import type { ProductDetail } from "@/lib/types";

export default function ProductScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { add } = useBag();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [variantId, setVariantId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ProductDetail>(`/products/${encodeURIComponent(slug)}`)
      .then(setProduct)
      .catch((e) => (e instanceof ApiError && e.status === 404 ? setNotFound(true) : setMessage({ text: errorText(e), tone: "error" })));
  }, [slug]);

  if (notFound) return <Empty title="Product not found" message="It may have sold out or been removed." />;
  if (!product) return message ? <View style={{ padding: 16 }}><Alert message={message.text} /></View> : <Loading />;

  const images = product.images.length ? product.images : product.image ? [{ url: product.image, alt: product.name }] : [];
  const selected = product.variants.find((v) => v.variant_id === variantId);

  async function addToBag() {
    if (!user) {
      router.push("/login");
      return;
    }
    if (!selected) {
      setMessage({ text: "Please choose a size.", tone: "error" });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await add(selected.variant_id, 1);
      setMessage({ text: `${product!.name} (${selected.size_label}) added to your bag.`, tone: "success" });
    } catch (e) {
      setMessage({ text: errorText(e), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={ui.screen} contentContainerStyle={{ paddingBottom: 40 }}>
      <Stack.Screen options={{ title: product.category.name }} />
      <FlatList
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(i) => i.url}
        renderItem={({ item }) => (
          <Image source={item.url} style={{ width, aspectRatio: 3 / 4, backgroundColor: colors.sand }} contentFit="cover"
            accessibilityLabel={item.alt || product.name} accessible />
        )}
      />
      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ gap: 4 }}>
          <Text style={ui.h1}>{product.name}</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "baseline" }}>
            <Text style={styles.price}>{formatCedis(product.price_pesewas)}</Text>
            {product.compare_at_pesewas ? <Text style={styles.was}>{formatCedis(product.compare_at_pesewas)}</Text> : null}
          </View>
        </View>

        {product.in_stock && product.variants.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={ui.label}>Size{selected ? `: ${selected.size_label}` : ""}</Text>
            <View style={styles.sizes} accessibilityRole="radiogroup">
              {product.variants.map((v) => {
                const active = v.variant_id === variantId;
                return (
                  <Pressable
                    key={v.variant_id}
                    disabled={!v.available}
                    onPress={() => { setVariantId(v.variant_id); setMessage(null); }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active, disabled: !v.available }}
                    accessibilityLabel={`Size ${v.size_label}${v.available ? "" : ", sold out"}`}
                    style={[styles.size, active && styles.sizeActive, !v.available && { opacity: 0.35 }]}
                  >
                    <Text style={[styles.sizeText, active && { color: colors.ivory }, !v.available && { textDecorationLine: "line-through" }]}>{v.size_label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {selected?.low_stock ? <Text style={{ color: colors.terracotta, fontWeight: "600" }}>Only a few left in this size.</Text> : null}
          </View>
        ) : (
          <Text style={{ color: colors.danger, fontWeight: "600" }}>Currently sold out</Text>
        )}

        {message ? <Alert message={message.text} tone={message.tone} /> : null}
        {product.in_stock ? (
          <Button title={user ? "Add to bag" : "Sign in to add to bag"} onPress={addToBag} loading={busy} />
        ) : null}
        {message?.tone === "success" ? <Button title="View bag" variant="outline" onPress={() => router.push("/bag")} /> : null}

        {product.description ? <Text style={[ui.body, { color: colors.inkSoft }]}>{product.description}</Text> : null}
        <Text style={ui.muted}>Pay securely with Mobile Money or card via Paystack. Delivery across Ghana.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  price: { fontSize: 20, fontWeight: "700", color: colors.ink },
  was: { fontSize: 15, color: colors.muted, textDecorationLine: "line-through" },
  sizes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  size: { minWidth: 56, minHeight: 48, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.stone, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  sizeActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  sizeText: { fontSize: 15, color: colors.ink, fontWeight: "500" },
});
