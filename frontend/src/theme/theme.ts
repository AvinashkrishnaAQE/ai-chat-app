import { createTheme, ThemeOptions } from "@mui/material/styles";

const shared: Partial<ThemeOptions> = {
  typography: {
    fontFamily: 'var(--font-onest), "Onest", ui-sans-serif, system-ui, sans-serif',
    button: { textTransform: "none", fontWeight: 600 },
  },
  shape: { borderRadius: 10 },
};

export const lightTheme = createTheme({
  ...shared,
  palette: {
    mode: "light",
    background: { default: "#f8f7f3", paper: "#ffffff" },
    text: { primary: "#171717", secondary: "#63605b" },
    primary: { main: "#ff7a2f" },
    divider: "#d9d6d0",
  },
});

export const darkTheme = createTheme({
  ...shared,
  palette: {
    mode: "dark",
    background: { default: "#131210", paper: "#1c1a17" },
    text: { primary: "#f3f1ec", secondary: "#a09a90" },
    primary: { main: "#ff7a2f" },
    divider: "#2e2a24",
  },
});
