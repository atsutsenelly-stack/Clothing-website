import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";

import { Alert, Button, Field } from "@/components/ui";
import { useAuth } from "@/context/auth";
import { ApiError, errorText } from "@/lib/api";
import { WEBSITE_URL } from "@/lib/config";
import { passwordProblem } from "@/lib/validation";
import { colors, ui } from "@/lib/theme";

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm({ ...form, [k]: v });

  async function submit() {
    const pw = passwordProblem(form.password);
    if (pw) return setErrors({ password: pw });
    setBusy(true);
    setError("");
    setErrors({});
    try {
      await register({ ...form, email: form.email.trim(), first_name: form.first_name.trim(), last_name: form.last_name.trim() });
      router.back();
    } catch (e) {
      if (e instanceof ApiError && e.fields.length) {
        setErrors(Object.fromEntries(e.fields.filter((f) => f.field).map((f) => [f.field!, f.message])));
      }
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Text style={ui.h1}>Create your account</Text>
        <Alert message={error} />
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="First name" value={form.first_name} onChangeText={set("first_name")} autoComplete="given-name" maxLength={80} error={errors.first_name} /></View>
          <View style={{ flex: 1 }}><Field label="Last name" value={form.last_name} onChangeText={set("last_name")} autoComplete="family-name" maxLength={80} error={errors.last_name} /></View>
        </View>
        <Field label="Email" value={form.email} onChangeText={set("email")} autoCapitalize="none" autoComplete="email" keyboardType="email-address" maxLength={254} error={errors.email} />
        <Field label="Password" value={form.password} onChangeText={set("password")} secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={128} error={errors.password} />
        <Text style={ui.muted}>At least 10 characters, with letters and numbers or symbols.</Text>
        <Button title="Create account" onPress={submit} loading={busy} />
        <Text style={ui.muted}>
          By creating an account you agree to our{" "}
          <Text style={{ color: colors.ink, textDecorationLine: "underline" }} onPress={() => WebBrowser.openBrowserAsync(`${WEBSITE_URL}/terms`)}>terms</Text> and{" "}
          <Text style={{ color: colors.ink, textDecorationLine: "underline" }} onPress={() => WebBrowser.openBrowserAsync(`${WEBSITE_URL}/privacy`)}>privacy policy</Text>.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
