export const projectPalette = [
  { name: "moss", light: "#4F7666", dark: "#8FB9A5" },
  { name: "clay", light: "#A75F49", dark: "#D28A70" },
  { name: "ochre", light: "#9A762D", dark: "#C5A454" },
  { name: "blue", light: "#4E7086", dark: "#83A9C0" },
  { name: "plum", light: "#80617B", dark: "#B495AE" },
  { name: "sage", light: "#6F7D48", dark: "#A4B17A" },
  { name: "rust", light: "#9A594D", dark: "#C78070" },
  { name: "slate", light: "#65717C", dark: "#99A4AE" },
  { name: "teal", light: "#417C79", dark: "#7DB3AF" },
  { name: "rose", light: "#9B6570", dark: "#C9919B" },
] as const;

export function projectColor(index: number): string {
  return projectPalette[index % projectPalette.length].light;
}
