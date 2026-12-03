import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";

import { colors, ui } from "@/lib/theme";

export function Button({ title, onPress, variant = "primary", disabled, loading, accessibilityHint }: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "outline";
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
}) {
  const primary = variant === "primary";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.outline,
        (disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {loading ? <ActivityIndicator color={primary ? colors.ivory : colors.ink} /> : (
        <Text style={[styles.buttonText, { color: primary ? colors.ivory : colors.ink }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        style={[ui.input, error ? { borderColor: colors.danger } : null]}
        {...props}
      />
      {error ? <Text style={ui.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
}

export function Alert({ message, tone = "error" }: { message: string; tone?: "error" | "success" }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={[styles.alert, tone === "error" ? styles.alertError : styles.alertOk]}>
      <Text style={{ color: tone === "error" ? colors.danger : colors.forest, fontSize: 14 }}>{message}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={[ui.screen, { alignItems: "center", justifyContent: "center" }]}>
      <ActivityIndicator color={colors.terracotta} size="large" accessibilityLabel="Loading" />
    </View>
  );
}

export function Empty({ title, message, action }: { title: string; message?: string; action?: React.ReactNode }) {
  return (
    <View style={{ alignItems: "center", padding: 32, gap: 10 }}>
      <Text style={[ui.h2, { textAlign: "center" }]}>{title}</Text>
      {message ? <Text style={[ui.body, { color: colors.inkSoft, textAlign: "center" }]}>{message}</Text> : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 50, paddingHorizontal: 20, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: colors.ink },
  outline: { borderWidth: 1, borderColor: colors.ink, backgroundColor: "transparent" },
  buttonText: { fontSize: 15, fontWeight: "600" },
  alert: { borderWidth: 1, padding: 12 },
  alertError: { borderColor: "#F2C4BF", backgroundColor: "#FDF1F0" },
  alertOk: { borderColor: "#BFD5CC", backgroundColor: "#EEF6F2" },
});
