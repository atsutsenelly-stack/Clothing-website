import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";

import { useBag } from "@/context/bag";
import { colors, fonts } from "@/lib/theme";

export default function TabLayout() {
  const { count } = useBag();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.terracotta,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.stone },
        headerStyle: { backgroundColor: colors.ivory },
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 22 },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "NellyShop", tabBarLabel: "Home",
        tabBarIcon: ({ focused, size }) => <TabIcon name="home-outline" focused={focused} size={size} /> }} />
      <Tabs.Screen name="shop" options={{ title: "Shop",
        tabBarIcon: ({ focused, size }) => <TabIcon name="search-outline" focused={focused} size={size} /> }} />
      <Tabs.Screen name="bag" options={{ title: "Bag", tabBarBadge: count > 0 ? count : undefined,
        tabBarBadgeStyle: { backgroundColor: colors.terracotta },
        tabBarIcon: ({ focused, size }) => <TabIcon name="bag-outline" focused={focused} size={size} /> }} />
      <Tabs.Screen name="account" options={{ title: "Account",
        tabBarIcon: ({ focused, size }) => <TabIcon name="person-outline" focused={focused} size={size} /> }} />
    </Tabs>
  );
}

function TabIcon({ name, focused, size }: { name: React.ComponentProps<typeof Ionicons>["name"]; focused: boolean; size: number }) {
  return <Ionicons name={name} size={size} color={focused ? colors.terracotta : colors.muted} />;
}
