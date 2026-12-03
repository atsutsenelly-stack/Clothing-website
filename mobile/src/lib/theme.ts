import { Platform, StyleSheet } from "react-native";

export const colors = {
  ivory: "#FAF7F2", sand: "#F2ECE3", stone: "#E7E1D8", ink: "#1C1917", inkSoft: "#57534E", muted: "#78716C",
  terracotta: "#B4532A", gold: "#C8A165", forest: "#2F5D50", danger: "#B42318", white: "#FFFFFF",
};

export const fonts = {
  display: Platform.select({ ios: "Georgia", android: "serif", default: "Georgia" }),
};

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  h1: { fontFamily: fonts.display, fontSize: 30, color: colors.ink },
  h2: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  body: { fontSize: 15, color: colors.ink, lineHeight: 22 },
  muted: { fontSize: 13, color: colors.muted },
  eyebrow: { fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.terracotta, fontWeight: "600" },
  input: {
    borderWidth: 1, borderColor: colors.stone, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 16, color: colors.ink,
  },
  label: { fontSize: 13, fontWeight: "600", color: colors.ink, marginBottom: 6 },
  error: { fontSize: 13, color: colors.danger },
});
