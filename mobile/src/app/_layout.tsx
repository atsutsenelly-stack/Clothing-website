import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider } from "@/context/auth";
import { BagProvider } from "@/context/bag";
import { colors, fonts } from "@/lib/theme";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <BagProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.ivory },
              headerTintColor: colors.ink,
              headerTitleStyle: { fontFamily: fonts.display },
              headerShadowVisible: false,
              headerBackButtonDisplayMode: "minimal",
              contentStyle: { backgroundColor: colors.ivory },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="product/[slug]" options={{ title: "" }} />
            <Stack.Screen name="login" options={{ title: "Sign in", presentation: "modal" }} />
            <Stack.Screen name="register" options={{ title: "Create account", presentation: "modal" }} />
            <Stack.Screen name="checkout" options={{ title: "Checkout" }} />
            <Stack.Screen name="payment" options={{ title: "Payment", headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="order/[number]" options={{ title: "Order" }} />
          </Stack>
        </BagProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
