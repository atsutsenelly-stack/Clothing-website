import * as WebBrowser from "expo-web-browser";
import { Link, router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text } from "react-native";

import { Alert, Button, Field } from "@/components/ui";
import { useAuth } from "@/context/auth";
import { errorText } from "@/lib/api";
import { WEBSITE_URL } from "@/lib/config";
import { colors, ui } from "@/lib/theme";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    setError("");
    try {
      await login(email.trim(), password);
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Text style={ui.h1}>Welcome back</Text>
        <Alert message={error} />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" maxLength={254} />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" maxLength={128} onSubmitEditing={submit} />
        <Button title="Sign in" onPress={submit} loading={busy} />
        <Pressable onPress={() => WebBrowser.openBrowserAsync(`${WEBSITE_URL}/forgot-password`)} accessibilityRole="link">
          <Text style={{ color: colors.ink, textDecorationLine: "underline", textAlign: "center" }}>Forgot your password?</Text>
        </Pressable>
        <Text style={[ui.muted, { textAlign: "center" }]}>
          New to NellyShop? <Link href="/register" replace style={{ color: colors.ink, fontWeight: "600" }}>Create an account</Link>
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
