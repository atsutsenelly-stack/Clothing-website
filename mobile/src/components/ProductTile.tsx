import { Image } from "expo-image";
import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { formatCedis } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { ProductCard } from "@/lib/types";

export function ProductTile({ product, width }: { product: ProductCard; width: number }) {
  return (
    <Link href={{ pathname: "/product/[slug]", params: { slug: product.slug } }} asChild>
      <Pressable
        style={{ width }}
        accessibilityRole="link"
        accessibilityLabel={`${product.name}, ${formatCedis(product.price_pesewas)}${product.in_stock ? "" : ", sold out"}`}
      >
        <View style={styles.imageWrap}>
          {product.thumbnail ? (
            <Image source={product.thumbnail} style={styles.image} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />
          ) : null}
          {!product.in_stock && <Text style={styles.badge}>Sold out</Text>}
        </View>
        <Text style={styles.category} numberOfLines={1}>{product.category.name}</Text>
        <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
        <Text style={styles.price}>{formatCedis(product.price_pesewas)}</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  imageWrap: { aspectRatio: 3 / 4, backgroundColor: colors.sand },
  image: { flex: 1 },
  badge: { position: "absolute", left: 8, top: 8, backgroundColor: colors.ink, color: colors.ivory, fontSize: 11, paddingHorizontal: 6, paddingVertical: 2 },
  category: { marginTop: 8, fontSize: 11, color: colors.muted, textTransform: "uppercase", letterSpacing: 1 },
  name: { fontSize: 14, color: colors.ink, marginTop: 2 },
  price: { fontSize: 14, fontWeight: "600", color: colors.ink, marginTop: 2 },
});
